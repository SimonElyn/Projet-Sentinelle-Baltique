import pytest

from sentinelle.osm import length_km, to_rows


def way(end_lat: float, **tags: str) -> dict:
    points = [{"lat": 59.0, "lon": 20.0}, {"lat": end_lat, "lon": 20.0}]
    return {"id": 7, "tags": tags, "geometry": points}


def test_length_of_one_degree_of_latitude() -> None:
    assert length_km(way(60.0)["geometry"]) == pytest.approx(111)


def test_short_cables_without_name_are_ignored() -> None:
    ways = [way(59.01), way(59.01, name="Estlink 1"), way(59.5)]
    assert [row[2] for row in to_rows(ways, "power")] == ["Estlink 1", None]


def test_osm_cables_have_their_own_identifier() -> None:
    row = next(to_rows([way(60.0, name="NordBalt")], "power"))
    assert row[:3] == ("osm/way/7", "power", "NordBalt")
