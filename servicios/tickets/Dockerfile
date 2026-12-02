# Imagen del servicio tickets (Python + FastAPI)
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY sql ./sql

# Carpeta de los PDF: montar un volumen aquí para no perderlos al recrear el contenedor
ENV TICKETS_STORAGE_DIR=/data/tickets
RUN useradd --create-home appuser && mkdir -p /data/tickets && chown -R appuser /data
USER appuser
EXPOSE 3005
CMD ["python", "-m", "app.main"]
