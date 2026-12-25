"""Reçoit les positions des navires en direct (AIS) depuis Digitraffic.

Source : Fintraffic / digitraffic.fi, licence CC 4.0 BY.
Usage : python -m sentinelle.ais --seconds 30
Chaque position valide est écrite en JSON, une par ligne.
"""
import argparse
import json
import logging
import time
import uuid
from collections.abc import Callable

import paho.mqtt.client as mqtt

HOST = "meri.digitraffic.fi"
TOPIC = "vessels-v2/+/location"
APP_NAME = "SentinelleBaltique/0.1"
# On jette tôt ce qui est hors zone.
# Au nord de 62 degrés, aucun câble connu : inutile d'y suivre les navires.
LAT_MIN, LAT_MAX, LON_MIN, LON_MAX = 53.0, 62.0, 9.0, 31.0
# En AIS, 102.3 nœuds veut dire « vitesse inconnue ».
SOG_UNKNOWN = 102.3

log = logging.getLogger(__name__)


def make_position(mmsi: int, seen_at: int, lat: float, lon: float,
                  sog: float, cog: float) -> dict | None:
    """Position au format commun, ou None si elle est hors zone ou sans vitesse."""
    if not (LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX):
        return None
    if sog >= SOG_UNKNOWN:
        return None
    return {"mmsi": mmsi, "time": seen_at, "lat": lat, "lon": lon, "sog": sog, "cog": cog}


def parse_location(topic: str, payload: bytes) -> dict | None:
    """Transforme un message MQTT en position, ou None s'il est inutilisable."""
    try:
        mmsi = int(topic.split("/")[1])
        data = json.loads(payload)
        return make_position(mmsi, int(data["time"]), float(data["lat"]), float(data["lon"]),
                             float(data["sog"]), float(data.get("cog", 360.0)))
    except (IndexError, ValueError, KeyError, TypeError):
        return None


def listen(handle: Callable[[dict], None], seconds: float | None) -> None:
    def on_connect(client, userdata, flags, reason_code, properties) -> None:
        if reason_code == 0:
            log.info("Connecté à %s", HOST)
            client.subscribe(TOPIC)
        else:
            log.error("Connexion refusée : %s", reason_code)

    def on_message(client, userdata, msg) -> None:
        position = parse_location(msg.topic, msg.payload)
        if position:
            handle(position)

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        transport="websockets",
        client_id=f"{APP_NAME}; {uuid.uuid4()}",
    )
    client.on_connect = on_connect
    client.on_message = on_message
    client.tls_set()
    client.connect(HOST, 443)
    client.loop_start()
    try:
        if seconds is None:
            while True:
                time.sleep(1)
        else:
            time.sleep(seconds)
    except KeyboardInterrupt:
        pass
    finally:
        # Digitraffic demande de fermer la connexion quand on ne lit plus.
        client.loop_stop()
        client.disconnect()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seconds", type=float, help="durée d'écoute (par défaut : sans fin)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    listen(lambda p: print(json.dumps(p), flush=True), args.seconds)


if __name__ == "__main__":
    main()
