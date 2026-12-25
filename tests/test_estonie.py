"""Teste le tri des câbles estoniens, sans réseau."""
from sentinelle.estonie import to_rows


def cable(geometry_type: str, coordinates: list) -> dict:
    return {
        "id": "test.1",
        "geometry": {"type": geometry_type, "coordinates": coordinates},
        "properties": {"vid": "L35", "nimetus": "Virtsu - Võiküla"},
    }


def test_sea_cable_is_kept() -> None:
    [(source_id, kind, name, _)] = to_rows([cable("LineString", [[23.5, 58.56], [23.4, 58.56]])], "power")
    assert (source_id, kind, name) == ("estonie/L35", "power", "Virtsu - Võiküla")


def test_river_crossing_and_area_are_dropped() -> None:
    river = cable("LineString", [[26.7, 58.4], [26.701, 58.4]])
    wind_farm = cable("Polygon", [[[23, 58], [24, 58], [24, 59], [23, 58]]])
    assert not list(to_rows([river, wind_farm], "power"))
