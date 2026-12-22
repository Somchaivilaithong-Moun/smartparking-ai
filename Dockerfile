FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py export_xlsx.py schema.sql ./
COPY web ./web
USER 10001
ENV PYTHONDONTWRITEBYTECODE=1
EXPOSE 8000
CMD ["sh","-c","exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
