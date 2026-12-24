# Image commune des services Python d'AquaSentinel (une image, plusieurs commandes) :
#   API      : uvicorn api.main:app --host 0.0.0.0 --port 8000   (commande par défaut)
#   bridge   : python -m ingestion.mqtt_kafka_bridge
#   consumer : python -m ingestion.consumer
#   simu     : python -m simulator.run --sink mqtt
FROM python:3.11-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# libgomp : OpenMP requis par LightGBM / XGBoost
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements/serving.txt requirements/serving.txt
RUN pip install -r requirements/serving.txt

# Code applicatif
COPY api ./api
COPY ingestion ./ingestion
COPY simulator ./simulator
# Rapports MLOps affichés par /api/v1/mlops/status et paquet du modèle (étape DVC export)
COPY reports/*.json ./reports/
COPY models/serving ./models/serving

RUN useradd --create-home --uid 10001 aqs && chown -R aqs /app
USER aqs

ENV MODEL_SOURCE=bundle
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)" || exit 1
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]
