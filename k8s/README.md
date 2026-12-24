# Kubernetes (Docker Desktop)

Manifests de déploiement d'AquaSentinel sur le cluster local de Docker Desktop
(Settings → Kubernetes → Enable). Namespace `aquasentinel`.

| Fichier | Contenu |
|---|---|
| `namespace.yaml`, `configmap.yaml` | namespace, configuration non sensible (hôtes, `MODEL_SOURCE=bundle`) |
| `secret.example.yaml` | modèle du secret ; le vrai est créé depuis `.env` par `deploy.ps1` |
| `postgres.yaml`, `kafka.yaml` | StatefulSets avec volume persistant (1 Gi) |
| `mosquitto.yaml` | broker MQTT, config générée depuis `infra/mosquitto/` |
| `api.yaml` | API FastAPI, **2 réplicas**, sondes `/health`, NodePort **30800** |
| `bridge.yaml`, `consumer.yaml`, `simulator.yaml` | pipeline IoT → Kafka → PostgreSQL (initContainer d'attente des dépendances) |
| `web.yaml` | dashboard React (nginx), NodePort **30080** |
| `hpa-api.yaml` | optionnel : autoscaling CPU (nécessite metrics-server) |

## Déployer

```powershell
dvc repro export                                          # paquet du modèle models/serving
powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1   # build des images + déploiement
kubectl -n aquasentinel get pods
```

- API : http://localhost:30800/docs
- Dashboard : http://localhost:30080

Les images sont locales (`imagePullPolicy: IfNotPresent`) : Docker Desktop partage son
magasin d'images avec le cluster, aucun registre n'est nécessaire.

## Démonstration de mise à l'échelle

```powershell
kubectl -n aquasentinel scale deployment consumer --replicas=3   # 3 partitions Kafka -> 3 consommateurs
kubectl -n aquasentinel scale deployment api --replicas=4
kubectl -n aquasentinel get pods -w
kubectl -n aquasentinel rollout restart deployment api            # mise à jour sans coupure
```

## Supprimer

```powershell
powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1 -Delete
```
