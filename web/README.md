# AquaSentinel AI — dashboard web (React + Vite + Tailwind)

```powershell
cd web
copy .env.example .env      # VITE_API_URL=http://localhost:8000
npm install
npm run dev                  # http://localhost:5173
```

Prérequis : API (`uvicorn api.main:app --port 8000`), plus pour des données vivantes :
`docker compose up -d`, `python -m ingestion.mqtt_kafka_bridge`, `python -m ingestion.consumer`,
`python -m simulator.run --sink mqtt`.

| Page | Route | Endpoints |
|---|---|---|
| Vue d'ensemble | `/` | `/dashboard/summary`, `/stations`, `/alerts` |
| Monitoring temps réel | `/live` | `/stations/{id}/measurements` (filtres station, paramètre, période) |
| Stations IoT | `/stations` | carte Leaflet + liste |
| Détail station | `/stations/:id` | historique, alertes, commande MQTT `POST /stations/{id}/commands` |
| Prédictions IA | `/predictions` | `/predictions/latest`, `POST /predict` |
| Centre d'alertes | `/alerts` | `GET/PATCH /alerts` (prise en compte, résolution, commentaire) |
| MLOps | `/mlops` | `/mlops/status` (registre MLflow, comparaison baseline/FLAML/H2O) |
| Système | `/system` | `/health`, `/gateways`, liens Swagger / MLflow / Kafka UI |

Rafraîchissement par interrogation périodique (5 s). `npm run lint` et `npm run build` pour vérifier.
