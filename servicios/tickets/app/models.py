"""Cuerpos de las peticiones según contratos/tickets.md."""
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class BatchIn(BaseModel):
    orderId: UUID
    userId: UUID
    eventId: UUID
    eventName: str
    eventDate: datetime
    venue: str
    sectorName: str
    quantity: int = Field(ge=1, le=6)
