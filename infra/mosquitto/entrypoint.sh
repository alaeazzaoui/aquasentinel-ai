#!/bin/sh
# Génère le fichier de mots de passe (haché) à partir des variables d'environnement,
# pour ne jamais stocker de mot de passe en clair dans le dépôt.
set -e
: "${MQTT_USER:?MQTT_USER manquant}"
: "${MQTT_PASSWORD:?MQTT_PASSWORD manquant}"
cp /config-src/mosquitto.conf /config-src/acl /mosquitto/config/
mosquitto_passwd -c -b /mosquitto/config/passwd "$MQTT_USER" "$MQTT_PASSWORD"
chmod 0700 /mosquitto/config/passwd /mosquitto/config/acl
chown mosquitto:mosquitto /mosquitto/config/passwd /mosquitto/config/acl
exec mosquitto -c /mosquitto/config/mosquitto.conf
