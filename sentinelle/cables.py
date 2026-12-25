"""Charge les câbles et gazoducs de la Baltique (EMODnet) dans PostGIS.

Données : EMODnet Human Activities, licence CC BY 4.0, producteur Cogea Srl.
Usage : python -m sentinelle.cables
"""
import json
import logging
import urllib.parse
import urllib.request
from collections.abc import Iterator

import psycopg

from sentinelle.db import connect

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
# Contenu parfois non renseigné, même pour le Balticconnector (gaz, 98 km) :
# dans ce cas, on garde les conduites trop longues pour être un simple égout.
LONG_PIPELINE_METERS = 20_000

SCHEMA = """
CREATE TABLE IF NOT EXISTS cables (
    id        serial PRIMARY KEY,
    source_id text NOT NULL UNIQUE,
    kind      text NOT NULL,
    name      text,
    geom      geometry(MultiLineString, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS cables_geog_idx ON cables USING gist ((geom::geography));
"""

# Les tracés bruts ont 900 000 points, trop lourds à comparer à chaque position.
# 0.0001 degré (environ 10 m) en garde moins de 4 000 : négligeable face au seuil
# d'alerte. ST_Segmentize recoupe ensuite les longs segments : entre deux points
# éloignés, PostGIS suit la courbure de la Terre et s'écarterait du vrai tracé
# (jusqu'à 985 m sur Nord Stream 2).
# ON CONFLICT : recharger ne casse pas les alertes liées à un câble.
UPSERT = """
INSERT INTO cables (source_id, kind, name, geom)
VALUES (%s, %s, %s, ST_Multi(ST_Segmentize(
    ST_SimplifyPreserveTopology(ST_GeomFromGeoJSON(%s), 0.0001), 0.05)))
ON CONFLICT (source_id) DO UPDATE
SET kind = EXCLUDED.kind, name = EXCLUDED.name, geom = EXCLUDED.geom
"""

Row = tuple[str, str, str | None, str]

log = logging.getLogger(__name__)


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


def is_energy_pipeline(props: dict) -> bool:
    medium = props.get("medium")
    if medium is None:
        return (props.get("length_m") or 0) >= LONG_PIPELINE_METERS
    return medium in KEPT_PIPELINE_MEDIUMS


def to_rows(features: list[dict], kind: str) -> Iterator[Row]:
    for feature in features:
        props = feature["properties"]
        if kind == "pipeline" and not is_energy_pipeline(props):
            continue
        name = props.get("name_") or props.get("name")
        yield feature["id"], kind, name, json.dumps(feature["geometry"])


def load(conn: psycopg.Connection, rows: list[Row]) -> None:
    with conn.transaction():
        conn.execute(SCHEMA)
        with conn.cursor() as cur:
            cur.executemany(UPSERT, rows)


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
