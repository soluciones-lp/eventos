# Imagen del servicio events (Python + FastAPI)
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY sql ./sql
RUN useradd --create-home appuser
USER appuser
EXPOSE 3002
CMD ["python", "-m", "app.main"]
