# AquaSentinel AI

Plateforme de surveillance de l'eau (qualité, fuites, niveaux) basée sur un réseau IoT simulé,
du Machine Learning et une chaîne MLOps complète.

> ⚠️ Projet académique. Les données des stations sont simulées et les prédictions ne constituent
> en aucun cas un diagnostic officiel de potabilité ou de contamination.

![Dashboard AquaSentinel](docs/images/web_overview.png)

## Documentation

| Document | Contenu |
|---|---|
| [docs/rapport.md](docs/rapport.md) | rapport complet du projet |
| [docs/demo.md](docs/demo.md) | script de démonstration et questions probables |
| [docs/dataset.md](docs/dataset.md) · [docs/orange.md](docs/orange.md) | données et exploration Orange |
| [docs/automl.md](docs/automl.md) | entraînement, AutoML, registre MLflow |
| [k8s/README.md](k8s/README.md) · [wokwi/README.md](wokwi/README.md) · [web/README.md](web/README.md) · [mobile/README.md](mobile/README.md) | déploiement et composants |

## Résultats (jeu de test, 656 échantillons)

| Approche | ROC AUC | F1 | Rappel | Accuracy |
|---|---|---|---|---|
| Orange — Gradient Boosting (CV, référence) | 0,647 | 0,361 | 0,256 | 0,647 |
| Baseline Random Forest | 0,675 | **0,514** | **0,473** | 0,651 |
| H2O AutoML | 0,677 | 0,425 | 0,309 | **0,674** |
| **FLAML AutoML — en production (v2)** | **0,693** | 0,318 | 0,199 | 0,666 |
| FLAML v2 avec seuil réglé (0,35) | 0,693 | **0,598** | **0,785** | 0,588 |

Le seuil de décision n'est pas fixé à 0,5 : il maximise le F1 sur des prédictions
out-of-fold du jeu d'entraînement (jamais le test) et voyage avec le modèle jusqu'à l'API.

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
                              ▲
     surveillance de dérive ──┴── réentraînement (DVC) + règle de promotion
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
k8s/         manifests Kubernetes (Docker Desktop) + deploy.ps1
docker/      image Python commune (API, ingestion, simulateur)
requirements/ dépendances d'exécution (serving.txt) et de CI (dev.txt)
.github/     intégration continue GitHub Actions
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

## Pipeline ML (DVC + MLflow)

```bash
dvc repro            # prepare → train (baseline, FLAML, H2O) → evaluate → register → export
mlflow ui --backend-store-uri sqlite:///mlflow.db --port 5000
```

L'étape `export` produit `models/serving/` (modèle `@production`, ses métadonnées et le profil
des données d'entraînement) : c'est ce paquet que servent les conteneurs (`MODEL_SOURCE=bundle`).

## Surveillance de la dérive et réentraînement

```bash
python -m ml.drift               # mesures récentes du réseau vs entraînement -> reports/drift.json + MLflow
python -m ml.retrain             # réentraîne seulement en cas de dérive
python -m ml.retrain --force     # démonstration : réentraînement + comparaison + décision de promotion
```

Une variable dérive si sa moyenne s'écarte de plus de 0,5 écart-type de l'entraînement ou si plus
de 10 % des valeurs sortent de l'intervalle [p1, p99] (seuils dans `params.yaml`, section `drift`).
L'API expose le calcul en direct (`GET /api/v1/mlops/drift`), affiché dans la page MLOps.
Démonstration : `python -m simulator.command ST-001 set_scenario gradual_drift` (dérive détectée en ≈ 6 min).

## Docker

```bash
docker compose up -d                                  # MQTT, Kafka, Kafka UI, PostgreSQL
docker compose --profile app up -d --build            # + API :8000, bridge, consommateur, web :8088
docker compose --profile app --profile sim up -d      # + simulateur
```

## Kubernetes (Docker Desktop)

```powershell
powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1          # images + déploiement
kubectl -n aquasentinel scale deployment consumer --replicas=3   # mise à l'échelle
powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1 -Delete
```

Détails : [k8s/README.md](k8s/README.md). API : http://localhost:30800/docs ·
dashboard : http://localhost:30080.

## Intégration continue

`.github/workflows/ci.yml` : ruff + pytest, lint et build du dashboard, lint de l'app mobile,
build des images Docker (sans push) et rendu des manifests Kubernetes.

## Limites

- Les mesures des stations sont synthétiques et ne reflètent pas toute la complexité d'un réseau réel.
- Les seuils des scénarios sont des hypothèses de simulation, pas des normes réglementaires.
- Une anomalie détectée signale un comportement inhabituel, pas une pollution avérée.
- Les mesures du réseau n'ont pas d'étiquette de potabilité : la dérive déclenche un
  réentraînement sur la dernière version étiquetée du dataset, pas sur les mesures elles-mêmes.
