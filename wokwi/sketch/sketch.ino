/*
 * AquaSentinel AI — Passerelle ESP32 simulée (Wokwi), zone "est"
 *
 * L'ESP32 joue le rôle d'une passerelle GW-E avec 3 stations branchées sur de vrais
 * composants simulés :
 *   ST-010 (quality) : potentiomètre 1 -> pH, potentiomètre 2 -> turbidité
 *   ST-011 (level)   : capteur ultrason HC-SR04 -> niveau du réservoir
 *   ST-012 (leak)    : potentiomètre 3 -> pression, bouton -> détecteur d'humidité (fuite)
 *
 * Messages JSON au même format que le simulateur Python, publiés en MQTT (QoS 0) sur un
 * broker public, puis relayés vers le Mosquitto local par un bridge (étape 6c).
 * LED verte = tout va bien ; LED rouge = alerte locale (edge).
 * Valeurs et seuils = hypothèses de simulation, pas des normes réglementaires.
 */
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <time.h>

// ---------------------------------------------------------------- configuration
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
const char* MQTT_HOST = "broker.hivemq.com";
const int   MQTT_PORT = 1883;
// Préfixe aléatoire pour isoler nos topics sur le broker public (le bridge le retire)
const char* TOPIC_ROOT = "aqs-k7m2q9/aquasentinel/est/GW-E";

const char* ZONE = "est";
const char* GATEWAY = "GW-E";
const char* FIRMWARE = "esp32-1.0.0";
const unsigned long PUBLISH_MS = 5000;
const unsigned long HEARTBEAT_MS = 15000;
const float TANK_HEIGHT_CM = 200.0;      // capteur ultrason placé en haut du réservoir
const float TANK_CAPACITY_M3 = 500.0;

// Broches
const int PIN_POT_PH = 34;
const int PIN_POT_TURB = 35;
const int PIN_POT_PRESSURE = 32;
const int PIN_TRIG = 5;
const int PIN_ECHO = 18;
const int PIN_BUTTON = 4;
const int PIN_LED_OK = 2;
const int PIN_LED_ALERT = 15;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
unsigned long lastPublish = 0, lastHeartbeat = 0;
unsigned long seq10 = 0, seq11 = 0, seq12 = 0, published = 0;

// ---------------------------------------------------------------- utilitaires
String isoNow() {
  struct tm t;
  if (!getLocalTime(&t, 100)) return "1970-01-01T00:00:00Z";
  char buf[32];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &t);
  return String(buf);
}

float jitter(float base, float amplitude) {
  return base + amplitude * ((float)random(-1000, 1000) / 1000.0);
}

float readPot(int pin, float minV, float maxV) {
  return minV + (maxV - minV) * analogRead(pin) / 4095.0;
}

float readDistanceCm() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  long us = pulseIn(PIN_ECHO, HIGH, 30000);
  return us == 0 ? -1 : us / 58.0;
}

String topic(const char* station, const char* kind) {
  return String(TOPIC_ROOT) + "/" + station + "/" + kind;
}

void fillCommon(JsonDocument& doc, const char* id, const char* type, unsigned long seq) {
  doc["station_id"] = id;
  doc["station_type"] = type;
  doc["zone"] = ZONE;
  doc["gateway_id"] = GATEWAY;
  doc["timestamp"] = isoNow();
  doc["seq"] = seq;
  JsonObject dev = doc["device"].to<JsonObject>();
  dev["battery_pct"] = 100;                 // alimenté sur secteur
  dev["rssi_dbm"] = WiFi.RSSI();
  dev["firmware"] = FIRMWARE;
  doc["scenario"] = "manual";               // piloté à la main dans Wokwi
  doc["is_anomaly"] = nullptr;              // pas de vérité terrain
  doc["source"] = "wokwi-esp32";
}

bool publishJson(const String& t, JsonDocument& doc, bool retained = false) {
  char buf[1024];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  bool ok = mqtt.publish(t.c_str(), (const uint8_t*)buf, n, retained);
  if (ok) published++;
  Serial.printf("%s %s\n", ok ? "->" : "!!", t.c_str());
  return ok;
}

// ---------------------------------------------------------------- connexions
void connectWifi() {
  WiFi.begin(WIFI_SSID, WIFI_PASS, 6);
  Serial.print("WiFi");
  while (WiFi.status() != WL_CONNECTED) { delay(250); Serial.print("."); }
  Serial.println(" connecté");
  configTime(0, 0, "pool.ntp.org");
}

void connectMqtt() {
  String willTopic = String(TOPIC_ROOT) + "/status";
  const char* will = "{\"gateway_id\":\"GW-E\",\"status\":\"offline\",\"reason\":\"connexion perdue\"}";
  while (!mqtt.connected()) {
    String clientId = "aqs-esp32-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    Serial.print("MQTT...");
    // Last Will : le broker annonce "offline" si l'ESP32 disparaît
    if (mqtt.connect(clientId.c_str(), willTopic.c_str(), 1, true, will)) {
      Serial.println(" connecté");
      mqtt.publish(willTopic.c_str(),
                   "{\"gateway_id\":\"GW-E\",\"status\":\"online\",\"reason\":\"démarrage\"}", true);
    } else {
      Serial.printf(" échec (rc=%d), nouvel essai\n", mqtt.state());
      delay(2000);
    }
  }
}

// ---------------------------------------------------------------- mesures
void publishMeasurements() {
  bool alert = false;

  // ST-010 : qualité (9 paramètres du dataset ; pH et turbidité réglés à la main)
  {
    JsonDocument doc;
    fillCommon(doc, "ST-010", "quality", ++seq10);
    JsonObject m = doc["measurements"].to<JsonObject>();
    float ph = readPot(PIN_POT_PH, 0, 14);
    float turb = readPot(PIN_POT_TURB, 0, 10);
    m["ph"] = ph;
    m["Hardness"] = jitter(196.4, 3);
    m["Solids"] = jitter(22014, 400);
    m["Chloramines"] = jitter(7.1, 0.1);
    m["Sulfate"] = jitter(333.8, 3);
    m["Conductivity"] = jitter(426.2, 5);
    m["Organic_carbon"] = jitter(14.3, 0.3);
    m["Trihalomethanes"] = jitter(66.4, 1);
    m["Turbidity"] = turb;
    doc["quality_flags"].to<JsonArray>();
    alert |= (ph < 6.5 || ph > 8.5 || turb > 5);
    publishJson(topic("ST-010", "measurements"), doc);
  }

  // ST-011 : niveau du réservoir (ultrason)
  {
    JsonDocument doc;
    fillCommon(doc, "ST-011", "level", ++seq11);
    JsonObject m = doc["measurements"].to<JsonObject>();
    JsonArray flags = doc["quality_flags"].to<JsonArray>();
    float d = readDistanceCm();
    if (d < 0) {
      m["level_pct"] = nullptr;
      m["volume_m3"] = nullptr;
      flags.add("missing:level_pct");
    } else {
      float level = constrain((TANK_HEIGHT_CM - d) / TANK_HEIGHT_CM * 100.0, 0, 100);
      m["level_pct"] = level;
      m["volume_m3"] = level / 100.0 * TANK_CAPACITY_M3;
      alert |= (level > 95 || level < 10);
    }
    m["inflow_m3_h"] = jitter(18, 1);
    m["outflow_m3_h"] = jitter(18, 1);
    publishJson(topic("ST-011", "measurements"), doc);
  }

  // ST-012 : conduite (pression réglable + bouton = détecteur d'humidité)
  {
    JsonDocument doc;
    fillCommon(doc, "ST-012", "leak", ++seq12);
    JsonObject m = doc["measurements"].to<JsonObject>();
    bool wet = digitalRead(PIN_BUTTON) == LOW;
    float pressure = readPot(PIN_POT_PRESSURE, 0, 6);
    m["pressure_bar"] = pressure;
    m["flow_l_min"] = wet ? jitter(165, 5) : jitter(120, 2.5);
    m["moisture_detected"] = wet ? 1 : 0;
    doc["quality_flags"].to<JsonArray>();
    alert |= (wet || pressure < 2.5);
    publishJson(topic("ST-012", "measurements"), doc);
  }

  digitalWrite(PIN_LED_ALERT, alert ? HIGH : LOW);
  digitalWrite(PIN_LED_OK, alert ? LOW : HIGH);
}

void publishHeartbeat() {
  JsonDocument doc;
  doc["gateway_id"] = GATEWAY;
  doc["zone"] = ZONE;
  doc["timestamp"] = isoNow();
  doc["stations_online"] = 3;
  doc["stations_total"] = 3;
  doc["published"] = published;
  doc["uptime_s"] = millis() / 1000;
  doc["source"] = "wokwi-esp32";
  publishJson(String(TOPIC_ROOT) + "/heartbeat", doc);
}

// ---------------------------------------------------------------- Arduino
void setup() {
  Serial.begin(115200);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_BUTTON, INPUT_PULLUP);
  pinMode(PIN_LED_OK, OUTPUT);
  pinMode(PIN_LED_ALERT, OUTPUT);
  randomSeed(esp_random());

  connectWifi();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(1024);                 // messages JSON > 256 octets par défaut
  connectMqtt();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWifi();
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  unsigned long now = millis();
  if (now - lastPublish >= PUBLISH_MS) {
    lastPublish = now;
    publishMeasurements();
  }
  if (now - lastHeartbeat >= HEARTBEAT_MS) {
    lastHeartbeat = now;
    publishHeartbeat();
  }
}
