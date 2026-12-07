# Backend image: Flask API served by gunicorn.
FROM python:3.12-slim

# Prevent Python from writing .pyc files and buffer logs.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install dependencies first for better Docker layer caching.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code.
COPY . .

# Run as non-root user.
RUN useradd -m appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 5000

# Gunicorn is the production WSGI server (Flask dev server is not for production).
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "run:app"]
