"""Logs en consola con fecha (UTC), nivel y mensaje (acuerdos globales, sección 10)."""
import logging
import time


def setup(service_name: str, level: str) -> None:
    formatter = logging.Formatter(
        f"%(asctime)s %(levelname)s [{service_name}] %(message)s",
        "%Y-%m-%dT%H:%M:%SZ",
    )
    formatter.converter = time.gmtime
    handler = logging.StreamHandler()
    handler.setFormatter(formatter)
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)
