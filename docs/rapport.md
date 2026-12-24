# AquaSentinel AI — Rapport de projet MLOps (5IIR)

Plateforme de surveillance d'un réseau d'eau (qualité, fuites, niveaux) : réseau IoT simulé,
streaming MQTT/Kafka, prédiction de potabilité par AutoML et chaîne MLOps complète, de la donnée
versionnée jusqu'au déploiement Kubernetes et au réentraînement sur dérive.

> Projet académique. Les mesures des stations sont simulées ; les prédictions sont des signaux de
> surveillance, jamais un diagnostic officiel de potabilité ou de contamination.

---

## 1. Objectifs

| Objectif | Réalisation |
|---|---|
| Prédiction sur un vrai dataset | Water Potability (Kaggle), 3 276 échantillons, 9 paramètres |
| Outils du cours | Git, DVC, MLflow, AutoML (FLAML **et** H2O), Orange, API REST, React, Kubernetes |
| Réseau IoT | 3 passerelles Python (9 stations) + 1 ESP32 simulé sur Wokwi (3 stations) |
| Streaming | MQTT (Mosquitto) → Kafka (KRaft) → consommateur → PostgreSQL |
| Interfaces | Dashboard web React, application mobile React Native (Expo) |
| Industrialisation | Docker, Docker Compose, Kubernetes (Docker Desktop), CI GitHub Actions |
| Cycle de vie du modèle | Registre MLflow, règle de promotion, détection de dérive, réentraînement |

L'application mobile en React Native (Expo) remplace Flutter, prévu au départ : elle partage
le langage (JavaScript/React) avec le dashboard web, et Expo Go permet de la tester sur un
téléphone sans rien compiler.

## 2. Architecture

```
 Stations Python (qualité / fuite / niveau) ──┐                      ┌─ commandes (scénarios)
 ESP32 Wokwi ── broker public ── bridge ──────┤                      │
                                              ▼                      │
                 Passerelles (zones) ──► MQTT Mosquitto ◄────────────┘
                                              │  auth + ACL, QoS 1, Last Will
                                              ▼
                                   Bridge MQTT → Kafka
                                              │  6 topics (raw, validated, alerts, status,
                                              ▼             heartbeat, dlq)
                     Consommateur : validation · nettoyage · prédiction · anomalies · alertes
                                              │
                                              ▼
                                         PostgreSQL ◄──── FastAPI (REST) ────► React · Expo
                                                              ▲
     DVC : prepare → train → evaluate → register → export     │ modèle @production
     MLflow : suivi des runs + registre ──────────────────────┘
     Surveillance de dérive ──► réentraînement ──► promotion contrôlée
```

Choix structurants :

- **MQTT côté terrain, Kafka côté plateforme.** MQTT est léger et adapté aux capteurs (QoS, Last
  Will) ; Kafka apporte la persistance, le rejeu et la mise à l'échelle par partitions.
- **Idempotence.** Chaque mesure garde sa position Kafka (partition, offset), avec une contrainte
  d'unicité en base : un rejeu ne crée pas de doublon.
- **Messages invalides isolés** dans un topic DLQ plutôt que perdus.
- **Un seul modèle servi** : l'alias `@production` du registre MLflow, ou, en conteneur, le
  paquet exporté par DVC (voir §6).

## 3. Réseau IoT simulé

- `simulator/` : 3 zones (nord, centre, sud), une passerelle par zone, 3 stations par passerelle
  (qualité, fuite, niveau). Mesures toutes les 5 s, heartbeat des passerelles toutes les 15 s.
- Les stations **qualité** émettent les 9 paramètres du dataset Kaggle, autour de profils tirés
  des statistiques du dataset : le modèle s'applique directement au flux.
- **Scénarios** pilotables à distance (API, dashboard, mobile ou CLI) : `normal`, `spike`,
  `gradual_drift`, `noisy`, `missing_values`, `sensor_failure`, plus `leak`, `overflow` et `dry`
  selon le type de station.
- **ESP32 sur Wokwi** (passerelle GW-E, zone est) : potentiomètres (pH, turbidité, pression),
  capteur ultrason HC-SR04 (niveau), bouton « fuite », LED d'alerte locale. Il publie sur un
  broker public, relié au Mosquitto local par un bridge MQTT.

## 4. Données et exploration (Orange)

Dataset : 61 % non potable / 39 % potable ; valeurs manquantes sur ph (15 %), Sulfate (24 %),
Trihalomethanes (5 %). Données versionnées avec **DVC** (remote local), jamais avec Git.

Exploration sans code dans **Orange** (`orange/water_potability.ows`, détails dans
[orange.md](orange.md)) :

- variables quasi indépendantes (|r| ≤ 0,15) et classes qui se recouvrent fortement ;
- aucune variable discriminante seule (gain ratio ≤ 0,002) ;
- meilleur modèle en validation croisée : Gradient Boosting, **AUC 0,647**, qui sert de
  référence à battre.

![Test & Score Orange](../orange/screenshots/08_test_and_score.png)

## 5. Entraînement et AutoML

Pipeline DVC (`dvc.yaml`) : `prepare → train → evaluate → register → export`. Paramètres
centralisés dans `params.yaml`. Chaque approche correspond à un run MLflow (paramètres,
métriques, modèle, tag `data_version` = hash DVC du dataset).

| Approche | Outil | ROC AUC | PR AUC | F1 | Rappel | Accuracy | Durée |
|---|---|---|---|---|---|---|---|
| Référence Orange | Gradient Boosting (CV) | 0,647 | — | 0,361 | 0,256 | 0,647 | — |
| baseline | scikit-learn Random Forest | 0,675 | 0,612 | **0,514** | **0,473** | 0,651 | 8 s |
| AutoML | H2O AutoML 3.46 | 0,677 | 0,616 | 0,425 | 0,309 | **0,674** | 53 s |
| AutoML | **FLAML** (lgbm, xgboost, rf…) | **0,693** | **0,625** | 0,318 | 0,199 | 0,666 | 129 s |

Jeu de test : 656 échantillons (split stratifié 80/20). Lecture :

- l'AutoML gagne environ 0,02 d'AUC sur la baseline et 0,05 sur Orange ; le dataset est
  intrinsèquement difficile ;
- FLAML a le meilleur classement (AUC) mais un rappel faible au seuil 0,5 : il ne déclare
  « potable » que 10 % des échantillons ;
- H2O sert de comparaison (son service demande une JVM) ; FLAML et la baseline sont déployables
  en Python pur.

### Seuil de décision

Le seuil n'est pas fixé à 0,5. Pour chaque modèle déployable, on retient le seuil qui
maximise le F1 sur des prédictions *out-of-fold* (validation croisée à 5 plis) du jeu
d'entraînement ; le jeu de test n'intervient jamais. Le seuil est attaché au modèle et suit
tout le cycle : run MLflow (paramètre `decision_threshold`), tag de la version du registre,
paquet de service, puis API (`threshold` dans la réponse de `/predict`). Si le modèle en
production n'en porte pas encore, l'étape `export` le calibre de la même façon.

| FLAML v2, jeu de test | Seuil | F1 | Rappel | Précision | Accuracy |
|---|---|---|---|---|---|
| seuil par défaut | 0,50 | 0,318 | 0,199 | 0,785 | 0,666 |
| **seuil réglé** | **0,35** | **0,598** | **0,785** | 0,483 | 0,588 |

On accepte davantage de fausses alertes « potable » pour retrouver la majorité des eaux
potables ; le compromis se règle selon le coût métier de chaque erreur.

## 6. Registre, promotion et service

- **Registre MLflow** : modèle `water-potability`, alias `@candidate` et `@production`.
- **Règle de promotion** (`ml/register.py`) : un candidat devient `@production` seulement si
  ROC AUC ≥ 0,65 **et** ROC AUC ≥ celle de la production. Sinon, il est marqué `rejected` avec
  la raison. Historique réel : v1 baseline (0,675), puis v2 FLAML (0,693) promue par le
  réentraînement, puis v3 FLAML (0,683) **rejetée** : la recherche FLAML, limitée dans le temps,
  n'est pas déterministe, et la règle a empêché la régression.
- **Étape `export`** : le registre local stocke des chemins Windows absolus, illisibles depuis un
  conteneur Linux. L'étape DVC `export` produit donc un paquet autonome `models/serving/`
  (modèle, métadonnées, profil de référence pour la dérive), chargé par les conteneurs
  (`MODEL_SOURCE=bundle`).

## 7. API REST (FastAPI)

Documentation OpenAPI : `http://localhost:8000/docs`.

| Domaine | Endpoints |
|---|---|
| Santé | `GET /health` (base + modèle) |
| Tableau de bord | `GET /api/v1/dashboard/summary` |
| Stations IoT | `GET /stations`, `GET /stations/{id}`, `GET /stations/{id}/measurements`, `POST /stations/{id}/commands`, `GET /gateways`, `GET /scenarios` |
| Alertes | `GET /alerts`, `GET /alerts/{id}`, `PATCH /alerts/{id}` (statut, commentaire) |
| Prédictions IA | `POST /predict`, `GET /predictions/latest` |
| MLOps | `GET /mlops/status`, `GET /mlops/drift` |

Chaque prédiction renvoie la version du modèle et un avertissement (« signal à vérifier »). Les
entrées sont validées par Pydantic (plages physiques, au moins la moitié des paramètres).

## 8. Interfaces

**Dashboard web** (React 19, Vite, Tailwind, Recharts, Leaflet) : vue d'ensemble, temps réel,
réseau IoT avec carte, détail station avec envoi de scénario, prédictions interactives, alertes
(prise en compte / résolution), MLOps, système. Les couleurs de statut sont toujours accompagnées
d'une icône et d'un libellé.

![Vue d'ensemble](images/web_overview.png)

![MLOps](images/web_mlops.png)

**Application mobile** (Expo SDK 58, Expo Router) : résumé, stations, détail avec graphiques,
alertes, prédiction par paramètres, réglage de l'adresse de l'API. Compatible Expo Go.

## 9. Déploiement

**Docker** : une image Python unique (API, bridge, consommateur, simulateur ; utilisateur non
root, healthcheck) et une image web (build Vite puis nginx). Docker Compose a deux profils :

```bash
docker compose up -d                              # infrastructure
docker compose --profile app up -d --build        # + API, bridge, consommateur, web
docker compose --profile app --profile sim up -d  # + simulateur
```

**Kubernetes** (Docker Desktop, namespace `aquasentinel`, `k8s/`) :

- PostgreSQL et Kafka en StatefulSet avec volume persistant ; Mosquitto en Deployment ;
- API à **2 réplicas** derrière un Service NodePort (30800), sondes `/health`, rolling update sans
  coupure ; dashboard en NodePort (30080) ;
- secrets créés depuis `.env` (jamais dans le dépôt), configuration via ConfigMap ;
- initContainers qui attendent Kafka, Mosquitto et PostgreSQL avant de démarrer les services ;
- démonstration de mise à l'échelle : `kubectl scale deployment consumer --replicas=3`, soit
  3 consommateurs pour les 3 partitions du topic des mesures ; HPA fourni en option.

## 10. Surveillance de la dérive et réentraînement

Les mesures récentes des stations qualité (200 dernières, environ 5 min) sont comparées, variable par
variable, au profil des données d'entraînement :

- **décalage de moyenne** en écarts-types d'entraînement (seuil 0,5σ) ;
- **part hors domaine** : valeurs hors de l'intervalle [p1, p99] de l'entraînement (seuil 10 %) ;
- **PSI**, à titre indicatif seulement. Quelques stations stables concentrent toujours la
  distribution par rapport aux milliers de points d'eau du dataset, donc le PSI resterait élevé
  même sans vraie dérive. Ce constat, fait sur les données réelles du réseau, a conduit à ne pas
  l'utiliser pour décider.

`python -m ml.drift` écrit `reports/drift.json` et journalise le contrôle dans MLflow
(expérience `aquasentinel-drift`). `python -m ml.retrain` relance tout le pipeline DVC en cas de
dérive (ou avec `--force`) ; la règle de promotion décide, et l'issue est historisée
(`reports/retrain_history.json`). L'API calcule la dérive en direct et la page MLOps l'affiche.

Limite assumée : les mesures du réseau n'ont pas d'étiquette de potabilité. La dérive déclenche
donc un réentraînement sur la dernière version étiquetée du dataset ; la règle de promotion
empêche toute régression.

## 11. Qualité et intégration continue

- **42 tests pytest** : simulateur, validation et nettoyage, bridge, API, dérive. Les tests qui
  demandent PostgreSQL ou le modèle sont ignorés s'ils sont absents.
- **ruff** pour le lint Python ; ESLint pour le web et le mobile.
- **GitHub Actions** (`.github/workflows/ci.yml`) : ruff + pytest, lint et build web, lint mobile,
  build des deux images Docker (sans push), rendu des manifests Kubernetes.
- **Git** : une branche et une pull request par étape, fusion dans `main` après revue.

## 12. Limites et perspectives

- Données des stations synthétiques ; seuils d'alerte = hypothèses de simulation, pas des normes.
- Dataset difficile (AUC ≈ 0,69) : à compléter par des données réelles et par un réglage du
  seuil de décision selon le coût d'une eau non conforme manquée.
- Registre MLflow local (SQLite) : en production, serveur MLflow partagé avec stockage objet,
  ce qui supprimerait l'étape d'export.
- Perspectives : réentraînement planifié (CronJob Kubernetes), Ingress + TLS, supervision
  (Prometheus/Grafana), étiquetage des mesures par analyses de laboratoire pour réentraîner sur
  les données du réseau lui-même.
