# Patti Pehchaan ML service (FastAPI). Stateless; scale to zero on Cloud Run.
#   docker build -f infra/docker/ml.Dockerfile -t pp-ml .
#   docker run -p 8000:8000 --env-file services/ml/.env pp-ml
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000
WORKDIR /srv
COPY packages/shared/config/identifier.json packages/shared/config/identifier.json
COPY services/ml services/ml
RUN pip install --no-cache-dir ./services/ml
WORKDIR /srv/services/ml
USER nobody
EXPOSE 8000
CMD ["sh", "-c", "uvicorn --factory pp_ml.app:create_app --host 0.0.0.0 --port ${PORT}"]
