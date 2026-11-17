import os
from pathlib import Path

from dotenv import load_dotenv
from psycopg.conninfo import make_conninfo

load_dotenv()


def required(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Falta la variable de entorno {name}")
    return value


SERVICE_NAME = "tickets"
PORT = int(os.getenv("PORT", "3005"))
LOG_LEVEL = os.getenv("LOG_LEVEL", "info").upper()

DB_CONNINFO = make_conninfo(
    host=required("DB_HOST"),
    port=os.getenv("DB_PORT", "5432"),
    dbname=required("DB_NAME"),
    user=required("DB_USER"),
    password=required("DB_PASSWORD"),
    connect_timeout=3,
)

STORAGE_DIR = Path(required("TICKETS_STORAGE_DIR")).resolve()

JWT_SECRET = required("JWT_SECRET")
if len(JWT_SECRET) < 32:
    raise RuntimeError("JWT_SECRET debe tener al menos 32 caracteres")

INTERNAL_API_KEY = required("INTERNAL_API_KEY")
