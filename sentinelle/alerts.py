"""Lit les positions dans Kafka et crée une alerte quand un navire lent
passe près d'un câble.

Usage : python -m sentinelle.alerts
"""
import argparse
import json
import logging
import os
import time

import psycopg
from confluent_kafka import Consumer

from sentinelle.db import connect
from sentinelle.producer import TOPIC
from sentinelle.rules import NEAR_METERS, is_slow, risk_score

SCHEMA = """
CREATE TABLE IF NOT EXISTS alerts (
    id         serial PRIMARY KEY,
    mmsi       bigint NOT NULL,
    seen_at    timestamptz NOT NULL,
    lat        double precision NOT NULL,
    lon        double precision NOT NULL,
    sog        real NOT NULL,
    cable_id   integer NOT NULL REFERENCES cables (id),
    distance_m real NOT NULL,
    score      real NOT NULL
);
"""

# geography : PostGIS calcule alors les distances en mètres sur la Terre ronde.
NEAREST_CABLE = """
SELECT id, ST_Distance(geom::geography, p.pt) AS distance_m
FROM cables, (SELECT ST_MakePoint(%(lon)s, %(lat)s)::geography AS pt) AS p
WHERE ST_DWithin(geom::geography, p.pt, %(near)s)
ORDER BY distance_m
LIMIT 1
"""

# Un navire arrêté envoie une position toutes les quelques minutes :
# sans ce filtre, il produirait des dizaines d'alertes identiques.
ALREADY_ALERTED = """
SELECT 1 FROM alerts
WHERE mmsi = %s AND cable_id = %s AND seen_at > to_timestamp(%s) - interval '1 hour'
"""

INSERT_ALERT = """
INSERT INTO alerts (mmsi, seen_at, lat, lon, sog, cable_id, distance_m, score)
VALUES (%(mmsi)s, to_timestamp(%(time)s), %(lat)s, %(lon)s, %(sog)s,
        %(cable_id)s, %(distance_m)s, %(score)s)
RETURNING id
"""

log = logging.getLogger(__name__)


def check(conn: psycopg.Connection, position: dict) -> dict | None:
    """Renvoie l'alerte créée pour cette position, ou None."""
    if not is_slow(position["sog"]):
        return None
    row = conn.execute(NEAREST_CABLE, position | {"near": NEAR_METERS}).fetchone()
    if row is None:
        return None
    cable_id, distance_m = row
    if conn.execute(ALREADY_ALERTED, (position["mmsi"], cable_id, position["time"])).fetchone():
        return None
    alert = position | {
        "cable_id": cable_id,
        "distance_m": round(distance_m),
        "score": risk_score(position["sog"], distance_m),
    }
    alert["id"] = conn.execute(INSERT_ALERT, alert).fetchone()[0]
    return alert


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seconds", type=float, help="durée (par défaut : sans fin)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    consumer = Consumer({
        "bootstrap.servers": os.getenv("KAFKA_BOOTSTRAP", "localhost:9092"),
        "group.id": "alertes",
        "auto.offset.reset": "earliest",
    })
    consumer.subscribe([TOPIC])
    deadline = time.time() + args.seconds if args.seconds else None
    read = created = 0
    with connect() as conn:
        conn.autocommit = True  # chaque alerte est enregistrée tout de suite
        conn.execute(SCHEMA)
        try:
            while deadline is None or time.time() < deadline:
                msg = consumer.poll(1.0)
                if msg is None or msg.error():
                    continue
                read += 1
                alert = check(conn, json.loads(msg.value()))
                if alert:
                    created += 1
                    log.warning("ALERTE %(id)s : navire %(mmsi)s à %(sog)s nœuds, "
                                "%(distance_m)s m du câble %(cable_id)s, score %(score)s", alert)
        except KeyboardInterrupt:
            pass
        finally:
            consumer.close()
    log.info("%d positions lues, %d alertes créées", read, created)


if __name__ == "__main__":
    main()
