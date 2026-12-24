# Passerelle ESP32 simulée (Wokwi) — zone « est »

L'ESP32 joue la passerelle **GW-E** avec 3 stations branchées sur des composants simulés :

| Station | Type | Composant Wokwi | Mesure |
|---|---|---|---|
| ST-010 | quality | potentiomètre 1 / potentiomètre 2 | pH (0–14) / turbidité (0–10 NTU) |
| ST-011 | level | capteur ultrason HC-SR04 | niveau du réservoir (hauteur 200 cm) |
| ST-012 | leak | potentiomètre 3 / bouton « Fuite » | pression (0–6 bar) / humidité |

- LED verte : tout va bien. LED rouge : alerte locale (pH hors 6,5–8,5, turbidité > 5,
  niveau > 95 % ou < 10 %, pression < 2,5 bar, ou bouton fuite appuyé).
- Messages JSON au même format que le simulateur Python, toutes les 5 s, plus un heartbeat
  toutes les 15 s et un **Last Will** (`status` = `offline` si l'ESP32 disparaît).

## Lancer la simulation — VS Code (recommandé)

Prérequis (une fois) : extension **Wokwi Simulator** (`wokwi.wokwi-vscode`), `arduino-cli` avec le
core `esp32:esp32` et les bibliothèques `PubSubClient` et `ArduinoJson`, licence Wokwi gratuite
(F1 → `Wokwi: Request a New License`).

1. Compiler : `.\wokwi\build.ps1`
2. Ouvrir `wokwi/diagram.json`, puis F1 → **Wokwi: Start Simulator**
   (si demandé : F1 → `Wokwi: Select Config File` → `wokwi/wokwi.toml`).
3. Le moniteur série affiche `WiFi connecté`, `MQTT connecté`, puis les publications.
4. Tourner les potentiomètres, cliquer le capteur ultrason pour régler la distance, appuyer sur le bouton.

## Variante — site wokwi.com

New Project → ESP32, coller `sketch/sketch.ino` et `diagram.json`, ajouter un fichier
`libraries.txt` (contenu de celui de ce dossier), puis ▶.

## Vérifier la réception

```powershell
python wokwi/listen.py
```

## Pourquoi un broker public ?

Le simulateur Wokwi en ligne accède à Internet (Wi-Fi `Wokwi-GUEST`) mais pas à `localhost`.
L'ESP32 publie donc sur `broker.hivemq.com` sous un préfixe aléatoire (`aqs-k7m2q9/`).
À l'étape 6c, un **bridge Mosquitto** relaie ces topics vers le broker local :
`aqs-k7m2q9/aquasentinel/est/...` → `aquasentinel/est/...`

⚠️ Broker public = démonstration uniquement (pas d'authentification, données visibles).
