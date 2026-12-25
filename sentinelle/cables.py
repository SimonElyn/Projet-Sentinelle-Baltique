"""Charge les câbles et gazoducs de la Baltique (EMODnet) dans PostGIS.

Données : EMODnet Human Activities, licence CC BY 4.0, producteur Cogea Srl.
Usage : python -m sentinelle.cables
"""
import json
import logging
import os
import urllib.parse
import urllib.request
from collections.abc import Iterator

import psycopg
from dotenv import load_dotenv

WFS_URL = "https://ows.emodnet-humanactivities.eu/wfs"
# Ordre latitude, longitude : c'est l'ordre officiel d'EPSG:4326 en WFS 2.0.
BALTIC_BBOX = "53,9,66,31,urn:ogc:def:crs:EPSG::4326"
LAYERS = {
    "bshcontiscables": "telecom",
    "pcablesbshcontis": "power",
    "pipelines": "pipeline",
}
# Les tuyaux d'eau et d'égout longent les côtes : ils créeraient de fausses
# alertes dans chaque port. On ne garde que les gros conduits d'énergie.
KEPT_PIPELINE_MEDIUMS = {"Gas", "Oil"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS cables (
    id   serial PRIMARY KEY,
    kind text NOT NULL,
    name text,
    geom geometry(MultiLineString, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS cables_geom_idx ON cables USING gist (geom);
"""

log = logging.getLogger(__name__)


def connect() -> psycopg.Connection:
    load_dotenv()
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        dbname=os.environ["POSTGRES_DB"],
        user=os.environ["POSTGRES_USER"],
        password=os.environ["POSTGRES_PASSWORD"],
    )


def fetch_layer(layer: str) -> list[dict]:
    params = {
        "SERVICE": "WFS",
        "VERSION": "2.0.0",
        "REQUEST": "GetFeature",
        "TYPENAMES": f"emodnet:{layer}",
        "OUTPUTFORMAT": "application/json",
        "BBOX": BALTIC_BBOX,
    }
    url = f"{WFS_URL}?{urllib.parse.urlencode(params)}"
    with urllib.request.urlopen(url, timeout=120) as response:
        return json.load(response)["features"]


def to_rows(features: list[dict], kind: str) -> Iterator[tuple[str, str | None, str]]:
    for feature in features:
        props = feature["properties"]
        if kind == "pipeline" and props.get("medium") not in KEPT_PIPELINE_MEDIUMS:
            continue
        name = props.get("name_") or props.get("name")
        yield kind, name, json.dumps(feature["geometry"])


def load(conn: psycopg.Connection, rows: list[tuple[str, str | None, str]]) -> None:
    with conn.transaction():
        conn.execute(SCHEMA)
        conn.execute("TRUNCATE cables RESTART IDENTITY")
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO cables (kind, name, geom) "
                "VALUES (%s, %s, ST_Multi(ST_GeomFromGeoJSON(%s)))",
                rows,
            )


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    rows = []
    for layer, kind in LAYERS.items():
        layer_rows = list(to_rows(fetch_layer(layer), kind))
        log.info("%s : %d lignes gardées", layer, len(layer_rows))
        rows += layer_rows
    with connect() as conn:
        load(conn, rows)
    log.info("%d câbles et gazoducs chargés dans PostGIS", len(rows))


if __name__ == "__main__":
    main()
