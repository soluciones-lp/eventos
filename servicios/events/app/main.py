import logging
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

import uvicorn
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse

from . import config, errors
from .db import pool
from .errors import ApiError
from .logging_setup import setup
from .models import EventCreate, EventUpdate, ReleaseIn, ReserveIn
from .security import optional_user, require_internal, require_role

setup(config.SERVICE_NAME, config.LOG_LEVEL)
log = logging.getLogger(config.SERVICE_NAME)
CURRENCY = "BOB"


@asynccontextmanager
async def lifespan(_: FastAPI):
    pool.open(wait=False)
    log.info("events escuchando en el puerto %s", config.PORT)
    yield
    pool.close()


app = FastAPI(title="events", lifespan=lifespan)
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
    try:
        with pool.connection(timeout=3) as conn:
            conn.execute("SELECT 1")
        return {"status": "ok", "checks": {"db": "ok"}}
    except Exception as exc:  # noqa: BLE001
        log.error("health: sin conexión a la base: %s", exc)
        return JSONResponse({"status": "fail", "checks": {"db": "fail"}}, status_code=503)


# ---------------- Conversión base de datos → JSON del contrato ----------------

EVENT_COLS = "id, organizer_id, name, description, date, venue, image_url, status, created_at"


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def money(value: Decimal) -> float:
    # El contrato pide un número con 2 decimales; en la base se guarda NUMERIC(10,2).
    return float(value.quantize(Decimal("0.01")))


def sector_json(row: dict) -> dict:
    return {
        "sectorId": str(row["id"]),
        "name": row["name"],
        "price": money(row["price"]),
        "capacity": row["capacity"],
        "available": row["available"],
    }


def load_sectors(conn, event_ids: list) -> dict:
    """Trae los sectores de varios eventos en UNA consulta → {event_id: [sector, ...]}."""
    by_event = {eid: [] for eid in event_ids}
    if event_ids:
        rows = conn.execute(
            "SELECT id, event_id, name, price, capacity, available FROM sectors "
            "WHERE event_id = ANY(%s) ORDER BY price DESC, name",
            (event_ids,),
        ).fetchall()
        for r in rows:
            by_event[r["event_id"]].append(sector_json(r))
    return by_event


def events_json(conn, rows: list) -> list:
    sectors = load_sectors(conn, [r["id"] for r in rows])
    return [
        {
            "eventId": str(r["id"]),
            "organizerId": str(r["organizer_id"]),
            "name": r["name"],
            "description": r["description"],
            "date": iso(r["date"]),
            "venue": r["venue"],
            "imageUrl": r["image_url"],
            "status": r["status"],
            "sectors": sectors[r["id"]],
            "currency": CURRENCY,
            "createdAt": iso(r["created_at"]),
        }
        for r in rows
    ]


def event_json(conn, row: dict) -> dict:
    return events_json(conn, [row])[0]


def as_utc(dt: datetime) -> datetime:
    # Una fecha sin zona horaria se interpreta como UTC (acuerdos globales: fechas ISO 8601 en UTC).
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def check_future(dt: datetime) -> None:
    if as_utc(dt) <= datetime.now(timezone.utc):
        raise ApiError(400, "VALIDATION_ERROR", "La fecha del evento debe ser futura", {"fields": ["date"]})


def bad_field(field: str, message: str = "Datos inválidos"):
    raise ApiError(400, "VALIDATION_ERROR", message, {"fields": [field]})


def insert_sectors(conn, event_id, sectors) -> None:
    for s in sectors:
        if not s.name.strip():
            bad_field("sectors.name", "El nombre del sector es obligatorio")
        conn.execute(
            "INSERT INTO sectors (event_id, name, price, capacity, available) VALUES (%s, %s, %s, %s, %s)",
            (event_id, s.name.strip(), s.price, s.capacity, s.capacity),
        )


def owned_event(conn, event_id: UUID, user: dict, lock: bool = False) -> dict:
    """Devuelve el evento si existe y es del usuario. 404 si no existe, 403 si es de otro."""
    sql = f"SELECT {EVENT_COLS} FROM events WHERE id = %s" + (" FOR UPDATE" if lock else "")
    row = conn.execute(sql, (event_id,)).fetchone()
    if not row:
        raise ApiError(404, "EVENT_NOT_FOUND", "El evento no existe")
    if str(row["organizer_id"]) != user["sub"]:
        raise ApiError(403, "FORBIDDEN", "El evento pertenece a otro organizador")
    return row


# ---------------- Rutas públicas: ../../contratos/events.md ----------------

@app.get("/events")
def list_events():
    with pool.connection() as conn:
        rows = conn.execute(
            f"SELECT {EVENT_COLS} FROM events WHERE status = 'published' ORDER BY date"
        ).fetchall()
        return {"items": events_json(conn, rows)}


# ⚠️ Debe ir ANTES que /events/{event_id}; si no, "mine" se interpreta como un id.
@app.get("/events/mine")
def my_events(user: dict = Depends(require_role("organizador"))):
    with pool.connection() as conn:
        rows = conn.execute(
            f"SELECT {EVENT_COLS} FROM events WHERE organizer_id = %s ORDER BY date",
            (user["sub"],),
        ).fetchall()
        return {"items": events_json(conn, rows)}


@app.get("/events/{event_id}")
def get_event(event_id: UUID, user: dict | None = Depends(optional_user)):
    with pool.connection() as conn:
        row = conn.execute(f"SELECT {EVENT_COLS} FROM events WHERE id = %s", (event_id,)).fetchone()
        # Un borrador solo lo ve su organizador. Para el resto, "no existe".
        if not row or (row["status"] == "draft" and (user is None or user["sub"] != str(row["organizer_id"]))):
            raise ApiError(404, "EVENT_NOT_FOUND", "El evento no existe")
        return event_json(conn, row)


@app.post("/events", status_code=201)
def create_event(body: EventCreate, request: Request, user: dict = Depends(require_role("organizador"))):
    if not body.name.strip():
        bad_field("name")
    if not body.venue.strip():
        bad_field("venue")
    check_future(body.date)
    with pool.connection() as conn, conn.transaction():
        row = conn.execute(
            f"INSERT INTO events (organizer_id, name, description, date, venue, image_url) "
            f"VALUES (%s, %s, %s, %s, %s, %s) RETURNING {EVENT_COLS}",
            (user["sub"], body.name.strip(), body.description, as_utc(body.date),
             body.venue.strip(), body.imageUrl or None),
        ).fetchone()
        insert_sectors(conn, row["id"], body.sectors)
        log.info("[%s] evento creado %s por %s", request.state.request_id, row["id"], user["sub"])
        return event_json(conn, row)


# Campos que se pueden cambiar con el evento publicado (contrato: PATCH).
EDITABLE_AFTER_PUBLISH = {"description", "imageUrl", "venue", "date"}
COLUMN = {"name": "name", "description": "description", "date": "date", "venue": "venue", "imageUrl": "image_url"}


@app.patch("/events/{event_id}")
def update_event(event_id: UUID, body: EventUpdate, user: dict = Depends(require_role("organizador"))):
    changes = body.model_dump(exclude_unset=True)
    with pool.connection() as conn, conn.transaction():
        row = owned_event(conn, event_id, user, lock=True)

        if row["status"] == "cancelled" and changes:
            raise ApiError(409, "EVENT_NOT_EDITABLE", "Un evento cancelado no se puede editar")
        if row["status"] == "published":
            blocked = set(changes) - EDITABLE_AFTER_PUBLISH
            if blocked:
                raise ApiError(409, "EVENT_NOT_EDITABLE",
                               "Con el evento publicado solo se puede cambiar descripción, imagen, lugar y fecha",
                               {"fields": sorted(blocked)})

        for field in ("name", "venue", "date", "sectors"):
            if field in changes and changes[field] is None:
                bad_field(field)
        if "name" in changes and not changes["name"].strip():
            bad_field("name")
        if "venue" in changes and not changes["venue"].strip():
            bad_field("venue")
        if "date" in changes:
            check_future(body.date)
        if "sectors" in changes and not body.sectors:
            bad_field("sectors", "Debe haber al menos un sector")

        sets, params = [], []
        for field, column in COLUMN.items():
            if field not in changes:
                continue
            value = changes[field]
            if field == "date":
                value = as_utc(value)
            elif field in ("name", "venue"):
                value = value.strip()
            elif field == "imageUrl":
                value = value or None
            elif field == "description":
                value = value or ""
            sets.append(f"{column} = %s")
            params.append(value)
        if sets:
            row = conn.execute(
                f"UPDATE events SET {', '.join(sets)} WHERE id = %s RETURNING {EVENT_COLS}",
                (*params, event_id),
            ).fetchone()

        if "sectors" in changes:
            # Solo se llega aquí en draft: todavía no hay reservas, así que se pueden reemplazar.
            conn.execute("DELETE FROM sectors WHERE event_id = %s", (event_id,))
            insert_sectors(conn, event_id, body.sectors)

        return event_json(conn, row)


def change_status(event_id: UUID, user: dict, allowed_from: tuple, new_status: str, message: str) -> dict:
    with pool.connection() as conn, conn.transaction():
        row = owned_event(conn, event_id, user, lock=True)
        if row["status"] not in allowed_from:
            raise ApiError(409, "INVALID_STATUS", message, {"status": row["status"]})
        row = conn.execute(
            f"UPDATE events SET status = %s WHERE id = %s RETURNING {EVENT_COLS}", (new_status, event_id)
        ).fetchone()
        log.info("evento %s -> %s", event_id, new_status)
        return event_json(conn, row)


@app.post("/events/{event_id}/publish")
def publish_event(event_id: UUID, user: dict = Depends(require_role("organizador"))):
    return change_status(event_id, user, ("draft",), "published", "Solo se puede publicar un evento en borrador")


@app.post("/events/{event_id}/cancel")
def cancel_event(event_id: UUID, user: dict = Depends(require_role("organizador"))):
    return change_status(event_id, user, ("draft", "published"), "cancelled", "El evento ya está cancelado")


# ---------------- Rutas internas (solo orders) ----------------

RESERVATION_SQL = """
    SELECT r.order_id, r.quantity, s.id AS sector_id, s.name AS sector_name, s.price, s.available,
           e.id AS event_id, e.name AS event_name, e.date, e.venue
    FROM reservations r
    JOIN sectors s ON s.id = r.sector_id
    JOIN events  e ON e.id = s.event_id
    WHERE r.order_id = %s
"""


def reservation_json(r: dict) -> dict:
    return {
        "orderId": str(r["order_id"]),
        "eventId": str(r["event_id"]),
        "sectorId": str(r["sector_id"]),
        "quantity": r["quantity"],
        "unitPrice": money(r["price"]),
        "currency": CURRENCY,
        "eventName": r["event_name"],
        "sectorName": r["sector_name"],
        "eventDate": iso(r["date"]),
        "venue": r["venue"],
        "remaining": r["available"],
    }


@app.post("/events/{event_id}/sectors/{sector_id}/reserve", dependencies=[Depends(require_internal)])
def reserve(event_id: UUID, sector_id: UUID, body: ReserveIn, request: Request):
    rid = request.state.request_id
    with pool.connection() as conn, conn.transaction():
        # FOR SHARE: nadie puede cancelar el evento mientras se reserva.
        ev = conn.execute("SELECT status FROM events WHERE id = %s FOR SHARE", (event_id,)).fetchone()
        if not ev:
            raise ApiError(404, "EVENT_NOT_FOUND", "El evento no existe")
        sec = conn.execute(
            "SELECT id FROM sectors WHERE id = %s AND event_id = %s", (sector_id, event_id)
        ).fetchone()
        if not sec:
            raise ApiError(404, "SECTOR_NOT_FOUND", "El sector no existe en este evento")

        # Idempotencia (regla crítica 2): primero se registra la reserva. Si el orderId ya existía,
        # no se descuenta otra vez. Si llegan dos pedidos con el mismo orderId a la vez,
        # el segundo espera aquí a que termine el primero.
        inserted = conn.execute(
            "INSERT INTO reservations (order_id, sector_id, quantity) VALUES (%s, %s, %s) "
            "ON CONFLICT (order_id) DO NOTHING RETURNING order_id",
            (body.orderId, sector_id, body.quantity),
        ).fetchone()
        if inserted:
            if ev["status"] != "published":
                raise ApiError(422, "EVENT_NOT_AVAILABLE", "El evento no está a la venta", {"status": ev["status"]})
            # Reserva ATÓMICA (regla crítica 1): nunca "leer y después restar".
            updated = conn.execute(
                "UPDATE sectors SET available = available - %s WHERE id = %s AND available >= %s "
                "RETURNING available",
                (body.quantity, sector_id, body.quantity),
            ).fetchone()
            if not updated:
                left = conn.execute("SELECT available FROM sectors WHERE id = %s", (sector_id,)).fetchone()
                # Al lanzar el error la transacción se deshace y la fila de reservations desaparece.
                raise ApiError(409, "SOLD_OUT", "Agotado", {"available": left["available"]})
            log.info("[%s] reserva %s: %s entradas en sector %s", rid, body.orderId, body.quantity, sector_id)
        else:
            log.info("[%s] reserva %s repetida: se devuelve la existente", rid, body.orderId)

        return reservation_json(conn.execute(RESERVATION_SQL, (body.orderId,)).fetchone())


@app.post("/events/{event_id}/sectors/{sector_id}/release", dependencies=[Depends(require_internal)])
def release(event_id: UUID, sector_id: UUID, body: ReleaseIn, request: Request):
    with pool.connection() as conn, conn.transaction():
        # Marcar como liberada y devolver los cupos en la misma transacción.
        # Si ya estaba liberada o no existe, no se actualiza nada → released: 0 (regla crítica 3).
        r = conn.execute(
            "UPDATE reservations SET released = true, released_at = now() "
            "WHERE order_id = %s AND NOT released RETURNING sector_id, quantity",
            (body.orderId,),
        ).fetchone()
        if not r:
            return {"orderId": str(body.orderId), "released": 0}
        conn.execute("UPDATE sectors SET available = available + %s WHERE id = %s", (r["quantity"], r["sector_id"]))
        log.info("[%s] reserva %s liberada: %s entradas", request.state.request_id, body.orderId, r["quantity"])
        return {"orderId": str(body.orderId), "released": r["quantity"]}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=config.PORT, log_config=None, access_log=False)
