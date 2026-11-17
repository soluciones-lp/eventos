"""Generación del código y del PDF con QR. Esta parte ya funciona; úsala desde POST /tickets/batch."""
import io
import secrets
from pathlib import Path

import qrcode
from reportlab.lib.pagesizes import A6
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

# Sin caracteres que se confunden al leerlos (0/O, 1/I).
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def new_code() -> str:
    """Código con el formato del contrato: 'EY-' + 8 caracteres. La unicidad la garantiza la BD (UNIQUE)."""
    return "EY-" + "".join(secrets.choice(_ALPHABET) for _ in range(8))


def generate_ticket_pdf(path: Path, *, code: str, event_name: str, event_date: str,
                        venue: str, sector_name: str) -> None:
    """Crea un PDF tamaño A6 con los datos del evento y un QR que contiene SOLO el código."""
    qr_png = io.BytesIO()
    qrcode.make(code).save(qr_png, format="PNG")
    qr_png.seek(0)

    width, height = A6
    c = canvas.Canvas(str(path), pagesize=A6)
    c.setTitle(f"Entrada {code}")

    c.setFont("Helvetica-Bold", 14)
    c.drawString(10 * mm, height - 15 * mm, event_name[:40])
    c.setFont("Helvetica", 10)
    c.drawString(10 * mm, height - 22 * mm, event_date)
    c.drawString(10 * mm, height - 28 * mm, venue[:50])
    c.drawString(10 * mm, height - 34 * mm, f"Sector: {sector_name}")

    qr_size = 60 * mm
    c.drawImage(ImageReader(qr_png), (width - qr_size) / 2, 20 * mm, qr_size, qr_size)

    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(width / 2, 12 * mm, code)
    c.showPage()
    c.save()
