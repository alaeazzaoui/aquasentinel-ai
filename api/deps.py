"""Ressources partagées de l'API : connexion base, modèle, configuration."""
from __future__ import annotations

import os
from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.engine import Connection, Engine

from ingestion import config


@lru_cache
def get_engine() -> Engine:
    return create_engine(config.DATABASE_URL, pool_pre_ping=True, pool_size=5, future=True)


def get_conn() -> Iterator[Connection]:
    with get_engine().connect() as conn:
        yield conn


@lru_cache
def get_model():
    from ingestion.inference import PotabilityModel

    return PotabilityModel()


def cors_origins() -> list[str]:
    raw = os.getenv("API_CORS_ORIGINS", "http://localhost:5173")
    return [o.strip() for o in raw.split(",") if o.strip()]


def cors_origin_regex() -> str | None:
    """Origines locales autorisées quel que soit le port (Vite, Expo web…). Vide = désactivé."""
    raw = os.getenv("API_CORS_ORIGIN_REGEX", r"https?://(localhost|127\.0\.0\.1)(:\d+)?")
    return raw or None
