import json

from sentinelle.ais_sud import parse_event


def line(sog: float = 0.2, **changes: str) -> bytes:
    event = {
        "type": "event", "time": "2026-12-25T16:53:22.718751230Z", "license": "CC0-1.0",
        "mmsi": 229630000, "msg_type": "PositionReport",
        "message": {"Latitude": 54.44, "Longitude": 18.81, "Sog": sog, "Cog": 310.5},
    }
    return b"data: " + json.dumps(event | changes).encode()


def test_position_has_the_same_format_as_in_the_north() -> None:
    assert parse_event(line()) == {
        "mmsi": 229630000, "time": 1798217602,
        "lat": 54.44, "lon": 18.81, "sog": 0.2, "cog": 310.5,
    }


def test_sources_that_forbid_sharing_are_dropped() -> None:
    assert parse_event(line(license="AISHub")) is None


def test_buoys_and_antennas_are_dropped() -> None:
    assert parse_event(line(msg_type="AidsToNavigationReport")) is None
    assert parse_event(line(msg_type="BaseStationReport")) is None


def test_unknown_speed_is_dropped() -> None:
    assert parse_event(line(sog=102.3)) is None


def test_other_lines_are_dropped() -> None:
    assert parse_event(b"\n") is None
    assert parse_event(b'data: {"type":"welcome"}') is None
    assert parse_event(b"data: pas du json") is None
