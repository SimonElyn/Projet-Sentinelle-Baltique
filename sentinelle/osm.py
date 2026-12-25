"""Complète les câbles d'EMODnet avec ceux d'OpenStreetMap.

Données : © les contributeurs d'OpenStreetMap, licence ODbL 1.0.
Usage : python -m sentinelle.osm (après python -m sentinelle.cables)
"""
import json
import logging
import urllib.parse
import urllib.request
from collections.abc import Iterator
from itertools import pairwise
from math import cos, hypot, radians

import psycopg

from sentinelle.cables import Row, load
from sentinelle.db import connect

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# Contour grossier de la Baltique (latitude longitude) : un simple rectangle
# prendrait aussi les lacs finlandais et les fjords norvégiens.
BALTIC = (
    "54.2 10.0 54.8 9.3 56.0 9.4 57.6 10.0 58.0 10.5 57.9 11.9 57.2 12.7 56.7 13.1 "
    "56.4 14.0 56.6 16.0 57.8 16.4 58.7 16.6 59.5 17.9 60.8 16.9 62.5 17.0 63.8 20.0 "
    "65.9 21.8 66.0 25.5 65.0 25.6 64.0 24.0 63.0 21.9 61.6 21.9 60.65 22.3 60.4 24.5 "
    "60.75 27.0 60.9 28.9 60.1 30.3 59.3 28.0 59.2 24.7 58.6 24.7 56.8 24.3 55.5 21.5 "
    "54.6 20.8 54.2 19.6 54.1 17.0 53.7 14.5 53.7 11.0"
)
FILTERS = {
    "power": '["power"="cable"]["location"~"^(underwater|submarine)$"]',
    "telecom": '["communication"="line"]["submarine"="yes"]',
}
# Les petits bouts sans nom relient des îlots ou traversent des ports : ils
# créeraient surtout de fausses alertes.
MIN_UNNAMED_KM = 5

# EMODnet est une source officielle : on écarte un câble d'OpenStreetMap si
# 90 % de sa longueur est à moins de 500 m d'un câble EMODnet du même type.
DUPLICATE = """
SELECT ST_Length(ST_Intersection(osm.geom, near.geom)) > 0.9 * ST_Length(osm.geom)
FROM (SELECT ST_GeomFromGeoJSON(%(geom)s) AS geom) AS osm,
LATERAL (
    SELECT ST_Union(ST_Buffer(c.geom::geography, 500)::geometry) AS geom
    FROM cables c
    WHERE c.kind = %(kind)s AND c.source_id NOT LIKE 'osm/%%'
      AND ST_DWithin(c.geom::geography, osm.geom::geography, 500)
) AS near
"""

log = logging.getLogger(__name__)


def fetch(tags: str) -> list[dict]:
    query = f'[out:json][timeout:60];way{tags}(poly:"{BALTIC}");out tags geom;'
    request = urllib.request.Request(
        OVERPASS_URL,
        data=urllib.parse.urlencode({"data": query}).encode(),
        headers={"User-Agent": "cable-loader/1.0"},  # exigé par le serveur
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        result = json.load(response)
    # En cas de surcharge, Overpass répond « 200 OK » avec des données partielles.
    if "remark" in result:
        raise RuntimeError(f"Réponse incomplète d'Overpass : {result['remark']}")
    return result["elements"]


def length_km(points: list[dict]) -> float:
    """Longueur approchée : un degré de latitude fait environ 111 km."""
    return 111 * sum(
        hypot((b["lon"] - a["lon"]) * cos(radians(a["lat"])), b["lat"] - a["lat"])
        for a, b in pairwise(points)
    )


def to_rows(ways: list[dict], kind: str) -> Iterator[Row]:
    for way in ways:
        name, points = way["tags"].get("name"), way["geometry"]
        if name is None and length_km(points) < MIN_UNNAMED_KM:
            continue
        line = {"type": "LineString", "coordinates": [[p["lon"], p["lat"]] for p in points]}
        yield f"osm/way/{way['id']}", kind, name, json.dumps(line)


def is_duplicate(conn: psycopg.Connection, row: Row) -> bool:
    _, kind, _, geom = row
    # NULL (donc None) quand aucun câble EMODnet n'est proche.
    return bool(conn.execute(DUPLICATE, {"kind": kind, "geom": geom}).fetchone()[0])


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    with connect() as conn:
        for kind, tags in FILTERS.items():
            found = list(to_rows(fetch(tags), kind))
            rows = [row for row in found if not is_duplicate(conn, row)]
            load(conn, rows)
            log.info("%s : %d câbles ajoutés, %d déjà dans EMODnet",
                     kind, len(rows), len(found) - len(rows))


if __name__ == "__main__":
    main()
