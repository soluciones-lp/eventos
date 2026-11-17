"""Pool de conexiones a tickets_db.

Uso:
    with pool.connection() as conn:
        with conn.transaction():
            row = conn.execute("SELECT ...", (param,)).fetchone()
"""
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import DB_CONNINFO

# open=False: se abre en el arranque (main.py). Si la base está caída, el servicio arranca
# igual y /health responde 503, en lugar de que el servicio no levante.
# dict_row: cada fila llega como diccionario -> row["name"] en lugar de row[1].
pool = ConnectionPool(DB_CONNINFO, min_size=1, max_size=10, open=False, timeout=3,
                      kwargs={"row_factory": dict_row})
