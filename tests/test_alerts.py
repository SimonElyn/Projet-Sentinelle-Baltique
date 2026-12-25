"""Teste la règle complète avec PostGIS, un faux câble et de faux navires.

Tout se passe dans un schéma temporaire, annulé à la fin de chaque test :
les vraies tables ne sont jamais touchées.
"""
from collections.abc import Iterator

import psycopg
import pytest

from sentinelle import alerts, cables
from sentinelle.db import connect
from sentinelle.export import QUERIES

# Faux câble horizontal de 57 km, à la latitude 59. Sa longueur est voulue : sans
# le redécoupage fait au chargement, la distance serait fausse d'environ 107 m.
CABLE = '{"type": "MultiLineString", "coordinates": [[[20.0, 59.0], [21.0, 59.0]]]}'


@pytest.fixture
def conn() -> Iterator[psycopg.Connection]:
    connection = connect()
    connection.execute("CREATE SCHEMA test_alerts")
    connection.execute("SET LOCAL search_path TO test_alerts, public")
    cables.load(connection, [("test.1", "telecom", "Câble test", CABLE)])
    connection.execute(alerts.SCHEMA)
    yield connection
    connection.rollback()
    connection.close()


def ship(**changes: float) -> dict:
    # 0.002 degré au nord du câble, soit environ 220 m.
    position = {"mmsi": 1, "time": 1_700_000_000, "lat": 59.002, "lon": 20.5, "sog": 0.5, "cog": 0.0}
    return position | changes


def test_slow_ship_near_cable_raises_alert(conn: psycopg.Connection) -> None:
    alert = alerts.check(conn, ship())
    assert alert is not None
    assert alert["distance_m"] == pytest.approx(223, abs=5)


def test_fast_ship_over_cable_is_ignored(conn: psycopg.Connection) -> None:
    assert alerts.check(conn, ship(sog=12.0)) is None


def test_slow_ship_far_from_cable_is_ignored(conn: psycopg.Connection) -> None:
    assert alerts.check(conn, ship(lat=59.1)) is None


def test_same_ship_is_not_reported_twice_within_an_hour(conn: psycopg.Connection) -> None:
    assert alerts.check(conn, ship()) is not None
    assert alerts.check(conn, ship(time=1_700_000_000 + 600)) is None
    assert alerts.check(conn, ship(time=1_700_000_000 + 3601)) is not None


def test_reloading_cables_keeps_alerts(conn: psycopg.Connection) -> None:
    alerts.check(conn, ship())
    cables.load(conn, [("test.1", "telecom", "Nouveau nom", CABLE)])
    row = conn.execute("SELECT c.name FROM alerts a JOIN cables c ON c.id = a.cable_id").fetchone()
    assert row == ("Nouveau nom",)


def test_globe_shows_only_the_last_alert_of_a_ship(conn: psycopg.Connection) -> None:
    alerts.check(conn, ship())
    two_hours_later = alerts.check(conn, ship(time=1_700_007_200))
    alerts.check(conn, ship(mmsi=2))
    shown = {row[1]: row[0] for row in conn.execute(QUERIES["alerts"])}
    assert set(shown) == {1, 2}
    assert shown[1] == two_hours_later["id"]
