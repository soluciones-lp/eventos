"""Cuerpos de las peticiones según contratos/events.md.

Pydantic valida tipos y rangos; si algo falla, errors.py responde 400 VALIDATION_ERROR.
El dinero se maneja con Decimal, nunca con float.
"""
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field


class SectorIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    capacity: int = Field(ge=1)


class EventCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str = ""
    date: datetime
    venue: str = Field(min_length=1, max_length=150)
    imageUrl: str | None = None
    sectors: list[SectorIn] = Field(min_length=1)


class EventUpdate(BaseModel):
    """Todos los campos son opcionales. `sectors` solo se acepta si el evento está en draft."""
    name: str | None = None
    description: str | None = None
    date: datetime | None = None
    venue: str | None = None
    imageUrl: str | None = None
    sectors: list[SectorIn] | None = None


class ReserveIn(BaseModel):
    orderId: UUID
    quantity: int = Field(ge=1, le=6)


class ReleaseIn(BaseModel):
    orderId: UUID
