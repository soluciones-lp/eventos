"""Formato de error común: {"error", "message", "details"} (acuerdos globales, sección 2).

FastAPI, por defecto, responde los errores con {"detail": ...} y valida con código 422.
Estos handlers lo reemplazan por el formato del contrato.
"""
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger(__name__)


class ApiError(Exception):
    def __init__(self, status: int, error: str, message: str, details: dict | None = None):
        self.status = status
        self.error = error
        self.message = message
        self.details = details


def error_body(error: str, message: str, details: dict | None = None) -> dict:
    body = {"error": error, "message": message}
    if details is not None:
        body["details"] = details
    return body


def register(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError):
        return JSONResponse(error_body(exc.error, exc.message, exc.details), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        fields = [".".join(str(p) for p in e["loc"] if p != "body") for e in exc.errors()]
        return JSONResponse(
            error_body("VALIDATION_ERROR", "Datos inválidos", {"fields": fields}), status_code=400
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException):
        code = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(exc.status_code, "HTTP_ERROR")
        return JSONResponse(error_body(code, str(exc.detail)), status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def unexpected(request: Request, exc: Exception):
        log.exception("[%s] error no controlado", getattr(request.state, "request_id", "-"))
        return JSONResponse(error_body("INTERNAL_ERROR", "Error interno"), status_code=500)


def not_implemented(route: str):
    raise ApiError(501, "NOT_IMPLEMENTED", f"Falta implementar {route}")
