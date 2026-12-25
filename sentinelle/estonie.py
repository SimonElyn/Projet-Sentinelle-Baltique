"""Ajoute les câbles en mer des registres officiels estoniens.

Données : ministère du Climat, TTJA et Maa- ja Ruumiamet (Estonie), CC BY 4.0.
Usage : python -m sentinelle.estonie (après python -m sentinelle.cables)
"""
import json
import logging
import urllib.parse
import urllib.request
from collections.abc import Iterator

from sentinelle.cables import Row, load
from sentinelle.db import connect
from sentinelle.osm import length_km

WFS_URL = "https://gsavalik.envir.ee/geoserver/wfs"
LAYERS = {
    "kponahtused:kpo_avalik_elekter_349": "power",  # câbles électriques en mer et en lac
    "ttja:ttja_hoonestusload_kiudopt": "telecom",  # permis accordés pour la fibre optique
}
# Écarte les traversées de rivière et les petits bouts dans les ports.
MIN_KM = 2

log = logging.getLogger(__name__)


def fetch_layer(layer: str) -> list[dict]:
    params = {
        "SERVICE": "WFS",
        "VERSION": "2.0.0",
        "REQUEST": "GetFeature",
        "TYPENAMES": layer,
        "OUTPUTFORMAT": "application/json",
        "SRSNAME": "EPSG:4326",  # sinon les positions arrivent en mètres
    }
    with urllib.request.urlopen(f"{WFS_URL}?{urllib.parse.urlencode(params)}", timeout=60) as response:
        return json.load(response)["features"]


def to_rows(features: list[dict], kind: str) -> Iterator[Row]:
    for feature in features:
        geometry, props = feature["geometry"], feature["properties"]
        # Un parc éolien est décrit par une surface, pas par le tracé de son câble.
        if geometry["type"] not in ("LineString", "MultiLineString"):
            continue
        lines = geometry["coordinates"] if geometry["type"] == "MultiLineString" else [geometry["coordinates"]]
        points = [[{"lon": p[0], "lat": p[1]} for p in line] for line in lines]
        if sum(map(length_km, points)) >= MIN_KM:
            name = props.get("nimetus") or props.get("taotluse_n")
            # "vid" est le numéro officiel ; l'autre identifiant change avec l'ordre des lignes.
            yield f"estonie/{props.get('vid') or feature['id']}", kind, name, json.dumps(geometry)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    rows = [row for layer, kind in LAYERS.items() for row in to_rows(fetch_layer(layer), kind)]
    with connect() as conn:
        load(conn, rows)
    log.info("%d câbles estoniens chargés", len(rows))


if __name__ == "__main__":
    main()
