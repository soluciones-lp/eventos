"""Validación del JWT emitido por auth y del token interno (acuerdos globales, secciones 3 y 4).

Uso en una ruta:
    def mi_ruta(user: dict = Depends(require_role("organizador"))):
        user["sub"]   # id del usuario
"""
import jwt
from fastapi import Depends, Header

from .config import INTERNAL_API_KEY, JWT_SECRET
from .errors import ApiError


def current_user(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise ApiError(401, "UNAUTHORIZED", "Debes iniciar sesión")
    try:
        return jwt.decode(authorization[7:], JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise ApiError(401, "UNAUTHORIZED", "Sesión inválida o vencida")


def optional_user(authorization: str | None = Header(default=None)) -> dict | None:
    """Para rutas públicas que muestran más información si hay sesión (por ejemplo, los borradores al dueño)."""
    if not authorization:
        return None
    return current_user(authorization)


def require_role(*roles: str):
    def dependency(user: dict = Depends(current_user)) -> dict:
        if roles and user.get("role") not in roles:
            raise ApiError(403, "FORBIDDEN", "No tienes permiso para esta acción")
        return user

    return dependency


def require_internal(x_internal_token: str | None = Header(default=None)) -> None:
    if x_internal_token != INTERNAL_API_KEY:
        raise ApiError(401, "UNAUTHORIZED", "Llamada interna no autorizada")
