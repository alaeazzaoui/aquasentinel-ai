-- Schéma PostgreSQL AquaSentinel AI (exécuté automatiquement au premier démarrage du conteneur)

CREATE TABLE IF NOT EXISTS gateways (
    gateway_id      TEXT PRIMARY KEY,
    zone            TEXT NOT NULL,
    name            TEXT,
    source          TEXT NOT NULL DEFAULT 'python',       -- python | wokwi-esp32
    last_heartbeat  TIMESTAMPTZ,
    stations_online INT,
    stations_total  INT
);

CREATE TABLE IF NOT EXISTS stations (
    station_id      TEXT PRIMARY KEY,
    station_name    TEXT NOT NULL,
    station_type    TEXT NOT NULL CHECK (station_type IN ('quality', 'leak', 'level')),
    zone            TEXT NOT NULL,
    gateway_id      TEXT NOT NULL REFERENCES gateways (gateway_id),
    lat             DOUBLE PRECISION,
    lon             DOUBLE PRECISION,
    source          TEXT NOT NULL DEFAULT 'python',
    status          TEXT NOT NULL DEFAULT 'unknown',       -- online | offline | unknown
    status_reason   TEXT,
    scenario        TEXT,
    last_seen       TIMESTAMPTZ,
    battery_pct     REAL,
    rssi_dbm        REAL,
    firmware        TEXT
);

-- Mesures validées (le message brut complet est conservé dans raw pour l'audit et le rejeu)
CREATE TABLE IF NOT EXISTS measurements (
    id              BIGSERIAL PRIMARY KEY,
    station_id      TEXT NOT NULL REFERENCES stations (station_id),
    ts              TIMESTAMPTZ NOT NULL,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    seq             BIGINT,
    scenario        TEXT,
    is_anomaly      BOOLEAN,                               -- étiquette de simulation (vérité terrain)
    values          JSONB NOT NULL,                        -- mesures nettoyées
    quality_flags   TEXT[] NOT NULL DEFAULT '{}',
    raw             JSONB NOT NULL,
    kafka_partition INT NOT NULL,
    kafka_offset    BIGINT NOT NULL,
    UNIQUE (kafka_partition, kafka_offset)                 -- idempotence (rejeu Kafka sans doublon)
);
CREATE INDEX IF NOT EXISTS idx_measurements_station_ts ON measurements (station_id, ts DESC);

CREATE TABLE IF NOT EXISTS predictions (
    id                BIGSERIAL PRIMARY KEY,
    measurement_id    BIGINT NOT NULL REFERENCES measurements (id) ON DELETE CASCADE,
    station_id        TEXT NOT NULL REFERENCES stations (station_id),
    ts                TIMESTAMPTZ NOT NULL,
    potability_proba  REAL,                                -- modèle ML (stations qualité)
    potable           BOOLEAN,
    model_name        TEXT,
    model_version     TEXT,
    anomaly_score     REAL,                                -- détecteur statistique (toutes stations)
    is_anomaly        BOOLEAN NOT NULL,
    top_features      JSONB,                               -- paramètres qui contribuent le plus
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_predictions_station_ts ON predictions (station_id, ts DESC);

CREATE TABLE IF NOT EXISTS alerts (
    id              BIGSERIAL PRIMARY KEY,
    station_id      TEXT NOT NULL REFERENCES stations (station_id),
    category        TEXT NOT NULL CHECK (category IN ('quality', 'leak', 'level', 'technical')),
    severity        TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
    title           TEXT NOT NULL,
    message         TEXT NOT NULL,
    parameters      JSONB,
    score           REAL,
    model_name      TEXT,
    model_version   TEXT,
    measurement_id  BIGINT REFERENCES measurements (id) ON DELETE SET NULL,
    first_seen      TIMESTAMPTZ NOT NULL,
    last_seen       TIMESTAMPTZ NOT NULL,
    occurrences     INT NOT NULL DEFAULT 1,
    status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
    comment         TEXT,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts (status, last_seen DESC);

CREATE TABLE IF NOT EXISTS station_status_events (
    id          BIGSERIAL PRIMARY KEY,
    station_id  TEXT NOT NULL REFERENCES stations (station_id),
    ts          TIMESTAMPTZ NOT NULL,
    status      TEXT NOT NULL,
    reason      TEXT
);
