import json

from sentinelle.ais import parse_location

TOPIC = "vessels-v2/230123456/location"


def payload(**changes: float) -> bytes:
    data = {"time": 1668075025, "sog": 10.7, "cog": 326.6, "lon": 20.34, "lat": 60.03}
    return json.dumps(data | changes).encode()


def test_valid_position_is_kept() -> None:
    position = parse_location(TOPIC, payload())
    assert position == {
        "mmsi": 230123456, "time": 1668075025,
        "lat": 60.03, "lon": 20.34, "sog": 10.7, "cog": 326.6,
    }


def test_position_outside_baltic_is_dropped() -> None:
    assert parse_location(TOPIC, payload(lat=40.0)) is None
    assert parse_location(TOPIC, payload(lat=63.0)) is None  # aucun câble connu si haut


def test_unknown_speed_is_dropped() -> None:
    assert parse_location(TOPIC, payload(sog=102.3)) is None


def test_broken_message_is_dropped() -> None:
    assert parse_location(TOPIC, b"pas du json") is None
    assert parse_location("vessels-v2/abc/location", payload()) is None
