# AquaSentinel AI

Plateforme de surveillance de l'eau (qualité, fuites, niveaux) basée sur un réseau IoT simulé,
du Machine Learning et une chaîne MLOps complète.

> ⚠️ Projet académique. Les données des stations sont simulées et les prédictions ne constituent
> en aucun cas un diagnostic officiel de potabilité ou de contamination.

## Architecture

```
Stations Python (qualité / fuite / niveau) ─┐
ESP32 simulé (Wokwi) ───────────────────────┤
                                            ▼
              Passerelles par zone → MQTT (Mosquitto) → Bridge → Kafka
                                                                   ▼
                                Consommateur (validation, prédiction, alertes)
                                                                   ▼
                                                              PostgreSQL
                                                                   ▼
                       MLflow (registre) ──► FastAPI ──► React (web) + React Native/Expo (mobile)
```

## Stack

| Domaine | Outils |
|---|---|
| Versionnement | Git, DVC |
| Exploration | Orange |
| ML / AutoML | scikit-learn, FLAML, H2O AutoML |
| Suivi des modèles | MLflow (tracking + registre) |
| IoT / streaming | Python, Wokwi (ESP32), MQTT/Mosquitto, Kafka |
| Stockage | PostgreSQL |
| API | FastAPI (REST) |
| Frontends | React + Tailwind, React Native (Expo) |
| Déploiement | Docker, Docker Compose, Kubernetes (Docker Desktop) |
| CI | GitHub Actions |

## Structure du dépôt

```
simulator/   stations IoT virtuelles et passerelles (Python)
wokwi/       station ESP32 simulée (Wokwi)
ingestion/   bridge MQTT→Kafka et consommateur Kafka→PostgreSQL
ml/          préparation des données, entraînement, AutoML, évaluation
api/         API REST FastAPI
web/         tableau de bord React + Tailwind
mobile/      application mobile React Native (Expo)
orange/      flux Orange (.ows) et captures
data/        jeux de données (suivis par DVC)
models/      modèles exportés (suivis par DVC)
k8s/         manifests Kubernetes
tests/       tests pytest
docs/        rapport et schémas
```

## Dataset

[Water Potability (Kaggle)](https://www.kaggle.com/datasets/adityakadiwal/water-potability) :
3 276 échantillons, 9 paramètres physico-chimiques, cible `Potability` (0/1).

## Installation (développement)

Prérequis : Conda, Java 17 (pour H2O), Node 20, Docker Desktop (Kubernetes activé), Git.

```bash
conda env create -f environment.yml
conda activate aquasentinel
cp .env.example .env   # puis adapter les valeurs
```

## Limites

- Les mesures des stations sont synthétiques et ne reflètent pas toute la complexité d'un réseau réel.
- Les seuils des scénarios sont des hypothèses de simulation, pas des normes réglementaires.
- Une anomalie détectée signale un comportement inhabituel, pas une pollution avérée.
