"""Écrit les câbles et les alertes en GeoJSON pour le globe 3D.

Usage : python -m sentinelle.export
"""
import json
import logging
from pathlib import Path

from sentinelle.db import connect

OUT_DIR = Path(__file__).parent.parent / "web" / "public" / "data"

# Un navire arrêté crée une alerte par heure : le globe montre seulement la dernière.
QUERIES = {
    "cables": "SELECT id, kind, name, geom FROM cables",
    "alerts": """
        SELECT * FROM (
            SELECT DISTINCT ON (a.mmsi) a.id, a.mmsi, a.seen_at, a.sog, a.distance_m, a.score,
                   c.kind AS cable_kind, c.name AS cable_name,
                   ST_SetSRID(ST_MakePoint(a.lon, a.lat), 4326) AS geom
            FROM alerts a JOIN cables c ON c.id = a.cable_id
            ORDER BY a.mmsi, a.seen_at DESC
        ) AS latest_per_ship
        ORDER BY score DESC
    """,
}

log = logging.getLogger(__name__)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        for name, query in QUERIES.items():
            rows = conn.execute(f"SELECT ST_AsGeoJSON(q.*) FROM ({query}) AS q").fetchall()
            collection = {"type": "FeatureCollection", "features": [json.loads(r[0]) for r in rows]}
            (OUT_DIR / f"{name}.geojson").write_text(
                json.dumps(collection, ensure_ascii=False), encoding="utf-8")
            log.info("%s : %d objets exportés", name, len(rows))


if __name__ == "__main__":
    main()
