import logging
import re
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import uvicorn
from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse

from . import config, errors, pdf
from .db import pool
from .errors import ApiError
from .logging_setup import setup
from .models import BatchIn
from .security import require_internal, require_role

setup(config.SERVICE_NAME, config.LOG_LEVEL)
log = logging.getLogger(config.SERVICE_NAME)

# Bolivia no tiene horario de verano: siempre UTC-4. Se usa solo para lo que lee una persona (el PDF).
BOLIVIA = timezone(timedelta(hours=-4))
CODE_RE = re.compile(r"^EY-[A-Z0-9]{8}$")
TICKET_COLS = "id, code, order_id, user_id, event_id, event_name, event_date, venue, sector_name, status, created_at"


@asynccontextmanager
async def lifespan(_: FastAPI):
    config.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    pool.open(wait=False)
    log.info("tickets escuchando en el puerto %s; PDF en %s", config.PORT, config.STORAGE_DIR)
    yield
    pool.close()


app = FastAPI(title="tickets", lifespan=lifespan)
errors.register(app)


@app.middleware("http")
async def request_id(request: Request, call_next):
    rid = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    request.state.request_id = rid
    start = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Request-Id"] = rid
    log.info("[%s] %s %s %s %dms", rid, request.method, request.url.path,
             response.status_code, (time.perf_counter() - start) * 1000)
    return response


@app.get("/health")
def health():
    checks = {"db": "ok", "storage": "ok"}
    try:
        with pool.connection(timeout=3) as conn:
            conn.execute("SELECT 1")
    except Exception as exc:  # noqa: BLE001
        log.error("health: sin conexión a la base: %s", exc)
        checks["db"] = "fail"
    if not (config.STORAGE_DIR.is_dir() and _writable(config.STORAGE_DIR)):
        log.error("health: no se puede escribir en %s", config.STORAGE_DIR)
        checks["storage"] = "fail"
    ok = all(v == "ok" for v in checks.values())
    return JSONResponse({"status": "ok" if ok else "fail", "checks": checks}, status_code=200 if ok else 503)


def _writable(path) -> bool:
    probe = path / ".health"
    try:
        probe.write_text("ok")
        probe.unlink()
        return True
    except OSError:
        return False


# ---------------- Utilidades ----------------

def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def ticket_json(r: dict) -> dict:
    return {
        "ticketId": str(r["id"]),
        "code": r["code"],
        "orderId": str(r["order_id"]),
        "userId": str(r["user_id"]),
        "eventId": str(r["event_id"]),
        "eventName": r["event_name"],
        "eventDate": iso(r["event_date"]),
        "venue": r["venue"],
        "sectorName": r["sector_name"],
        "status": r["status"],
        "downloadUrl": f"/api/tickets/{r['id']}/pdf",
        "createdAt": iso(r["created_at"]),
    }


def pdf_path(ticket_id) -> Path:
    # Contrato, regla 4: {TICKETS_STORAGE_DIR}/{ticketId}.pdf
    return config.STORAGE_DIR / f"{ticket_id}.pdf"


def write_pdf(r: dict) -> None:
    local = r["event_date"].astimezone(BOLIVIA)
    pdf.generate_ticket_pdf(
        pdf_path(r["id"]),
        code=r["code"],
        event_name=r["event_name"],
        event_date=local.strftime("%d/%m/%Y %H:%M") + " (hora de Bolivia)",
        venue=r["venue"],
        sector_name=r["sector_name"],
    )


def tickets_of_order(conn, order_id) -> list:
    return conn.execute(
        f"SELECT {TICKET_COLS} FROM tickets WHERE order_id = %s ORDER BY created_at, code", (order_id,)
    ).fetchall()


# ---------------- Ruta interna (solo orders): ../../contratos/tickets.md ----------------

@app.post("/tickets/batch", status_code=201, dependencies=[Depends(require_internal)])
def create_batch(body: BatchIn, request: Request):
    rid = request.state.request_id
    for field in ("eventName", "venue", "sectorName"):
        if not getattr(body, field).strip():
            raise ApiError(400, "VALIDATION_ERROR", "Datos inválidos", {"fields": [field]})
    event_date = body.eventDate if body.eventDate.tzinfo else body.eventDate.replace(tzinfo=timezone.utc)

    written = []
    try:
        with pool.connection() as conn, conn.transaction():
            # Si orders repite la llamada al mismo tiempo, la segunda espera aquí a que termine la primera.
            conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (str(body.orderId),))

            # Idempotencia (regla crítica 1): si la orden ya tiene entradas, se devuelven las mismas.
            existing = tickets_of_order(conn, body.orderId)
            if existing:
                log.info("[%s] orden %s ya tenía %s entradas: se devuelven las mismas",
                         rid, body.orderId, len(existing))
                return {"orderId": str(body.orderId), "tickets": [ticket_json(r) for r in existing]}

            rows = []
            for _ in range(body.quantity):
                ticket_id = uuid.uuid4()
                # El código es aleatorio; si por casualidad ya existe (UNIQUE), se genera otro.
                for _attempt in range(5):
                    row = conn.execute(
                        f"INSERT INTO tickets (id, code, order_id, user_id, event_id, event_name, event_date, "
                        f"venue, sector_name, pdf_path) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) "
                        f"ON CONFLICT (code) DO NOTHING RETURNING {TICKET_COLS}",
                        (ticket_id, pdf.new_code(), body.orderId, body.userId, body.eventId,
                         body.eventName.strip(), event_date, body.venue.strip(), body.sectorName.strip(),
                         f"{ticket_id}.pdf"),
                    ).fetchone()
                    if row:
                        break
                else:
                    raise RuntimeError("no se pudo generar un código único")
                write_pdf(row)
                written.append(pdf_path(ticket_id))
                rows.append(row)

            log.info("[%s] orden %s: %s entradas emitidas", rid, body.orderId, len(rows))
            return {"orderId": str(body.orderId), "tickets": [ticket_json(r) for r in rows]}
    except Exception:
        # Si algo falló, la transacción se deshizo: se borran los PDF que alcanzaron a escribirse.
        for path in written:
            path.unlink(missing_ok=True)
        raise


# ---------------- Ruta interna (solo checkin) ----------------
# ⚠️ Debe ir ANTES que /tickets/{ticket_id}/... ; si no, "validate" se interpreta como un id.

@app.get("/tickets/validate", dependencies=[Depends(require_internal)])
def validate(code: str):
    code = code.strip().upper()
    row = None
    if CODE_RE.match(code):
        with pool.connection() as conn:
            row = conn.execute(
                "SELECT id, code, event_id, sector_name, status FROM tickets WHERE code = %s", (code,)
            ).fetchone()
    if not row:
        raise ApiError(404, "TICKET_NOT_FOUND", "La entrada no existe")
    return {
        "ticketId": str(row["id"]),
        "code": row["code"],
        "eventId": str(row["event_id"]),
        "sectorName": row["sector_name"],
        "status": row["status"],
    }


# ---------------- Rutas públicas (cliente) ----------------

@app.get("/tickets/me")
def my_tickets(orderId: UUID | None = None, user: dict = Depends(require_role("cliente"))):
    sql = f"SELECT {TICKET_COLS} FROM tickets WHERE user_id = %s"
    params = [user["sub"]]
    if orderId:
        sql += " AND order_id = %s"
        params.append(orderId)
    sql += " ORDER BY event_date, created_at, code"
    with pool.connection() as conn:
        return {"items": [ticket_json(r) for r in conn.execute(sql, params).fetchall()]}


@app.get("/tickets/{ticket_id}/pdf")
def download_pdf(ticket_id: UUID, request: Request, user: dict = Depends(require_role("cliente"))):
    with pool.connection() as conn:
        row = conn.execute(f"SELECT {TICKET_COLS} FROM tickets WHERE id = %s", (ticket_id,)).fetchone()
    # Regla crítica 2: la entrada de otro usuario responde igual que una inexistente.
    if not row or str(row["user_id"]) != user["sub"]:
        raise ApiError(404, "TICKET_NOT_FOUND", "La entrada no existe")
    path = pdf_path(row["id"])
    if not path.is_file():
        # Si el archivo se perdió (por ejemplo, se limpió la carpeta), se vuelve a generar con los datos de la base.
        log.warning("[%s] PDF de %s no encontrado: se regenera", request.state.request_id, row["id"])
        write_pdf(row)
    return FileResponse(path, media_type="application/pdf", filename=f"{row['code']}.pdf")


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=config.PORT, log_config=None, access_log=False)
