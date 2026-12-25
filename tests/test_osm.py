import pytest

from sentinelle.osm import kind_of, length_km, to_rows


def way(end_lat: float, nodes: tuple[int, int] = (1, 2), **tags: str) -> dict:
    points = [{"lat": 59.0, "lon": 20.0}, {"lat": end_lat, "lon": 20.0}]
    return {"id": 7, "nodes": list(nodes), "tags": {"power": "cable"} | tags, "geometry": points}


def test_length_of_one_degree_of_latitude() -> None:
    assert length_km(way(60.0)["geometry"]) == pytest.approx(111)


def test_short_cables_are_kept_only_if_named_or_connected() -> None:
    long, connected, isolated = way(59.5), way(59.01, (2, 3)), way(59.01, (8, 9))
    named = way(59.01, (5, 6), name="Estlink 1")
    assert len(list(to_rows([long, connected, isolated, named]))) == 3


def test_unknown_cables_must_be_longer() -> None:
    ten_km = way(59.1)
    unknown = ten_km | {"tags": {"seamark:type": "cable_submarine"}}
    assert len(list(to_rows([ten_km]))) == 1
    assert list(to_rows([unknown])) == []


def test_kind_comes_from_the_tags() -> None:
    assert kind_of({"power": "cable"}) == "power"
    assert kind_of({"communication": "line"}) == "telecom"
    assert kind_of({"seamark:type": "cable_submarine"}) == "unknown"


def test_cables_out_of_service_are_ignored() -> None:
    assert kind_of({"disused:communication": "line"}) is None
    assert kind_of({"seamark:cable_submarine:condition": "ruined"}) is None


def test_damaged_cable_with_a_name_is_still_watched() -> None:
    tags = {"communication": "line", "name": "BCS", "seamark:cable_submarine:condition": "ruined"}
    assert kind_of(tags) == "telecom"


def test_osm_cables_have_their_own_identifier() -> None:
    row = next(to_rows([way(60.0, name="NordBalt")]))
    assert row[:3] == ("osm/way/7", "power", "NordBalt")
