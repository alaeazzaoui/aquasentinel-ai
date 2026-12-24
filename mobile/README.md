# AquaSentinel AI — application mobile (React Native + Expo)

Application de supervision qui utilise la même API FastAPI que le dashboard web.
Expo SDK 58, Expo Router, compatible **Expo Go** (aucune compilation native).

## Lancer

1. Lancer l'API en écoutant le réseau local (le téléphone doit pouvoir la joindre) :
   ```powershell
   uvicorn api.main:app --host 0.0.0.0 --port 8000
   ```
2. Démarrer Expo :
   ```powershell
   cd mobile
   npm install
   npx expo start
   ```
3. Scanner le QR code avec **Expo Go** (Android / iOS). Le téléphone et le PC doivent être sur le même Wi-Fi.

L'adresse de l'API est déduite de l'IP du PC qui lance Expo (port 8000). Elle peut être changée dans
l'onglet **Réglages** ou fixée dans `.env` (`EXPO_PUBLIC_API_URL`, voir `.env.example`).
Si le téléphone ne joint pas l'API, autoriser le port 8000 dans le pare-feu Windows.

## Écrans

| Onglet | Contenu | Endpoints |
|---|---|---|
| Accueil | disponibilité du réseau, indicateurs, réservoirs animés, dernières alertes | `/dashboard/summary`, `/stations`, `/alerts` |
| Réseau | stations avec état, mini-courbe, batterie, signal | `/stations`, `/stations/{id}/measurements` |
| Station (détail) | jauge / réservoir, commande MQTT (scénarios), courbes tactiles | `/stations/{id}`, `POST /stations/{id}/commands` |
| Alertes | filtres, prise en compte, résolution | `GET/PATCH /alerts` |
| IA | prédiction de potabilité avec jauge | `POST /predict` |
| Réglages | URL de l'API, test de connexion, modèle en production | `/health`, `/mlops/status` |

Vérifications : `npx expo lint` et `npx expo export --platform android`.
