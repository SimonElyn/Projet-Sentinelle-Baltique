"""Reçoit les positions des navires du sud de la Baltique, en direct.

Digitraffic ne couvre que le nord. Ici, des bénévoles captent les signaux et les
partagent avec Open Waters (licence CC0). Usage non commercial, sans compte.
Usage : python -m sentinelle.producer --source sud
"""
import json
import logging
import os
import time
import urllib.request
from collections.abc import Callable
from datetime import datetime

from dotenv import load_dotenv

from sentinelle.ais import make_position

# Du Danemark à la Lettonie : sud, ouest, nord, est. Au-dessus, Digitraffic suffit.
STREAM_URL = "https://ais.openwaters.io/v1/stream?bbox=53.5,9.5,58.5,24.5"
# Le flux mélange plusieurs réseaux, dont certains interdisent le partage.
OPEN_LICENSE = "CC0-1.0"
# Les autres messages viennent de bouées, d'antennes ou décrivent le navire.
POSITION_TYPES = {
    "PositionReport", "StandardClassBPositionReport", "ExtendedClassBPositionReport",
}
RETRY_SECONDS = 10

log = logging.getLogger(__name__)


def parse_event(line: bytes) -> dict | None:
    """Transforme une ligne du flux en position, ou None si elle est inutilisable."""
    if not line.startswith(b"data: "):
        return None
    try:
        event = json.loads(line.removeprefix(b"data: "))
        if event.get("license") != OPEN_LICENSE or event.get("msg_type") not in POSITION_TYPES:
            return None
        message = event["message"]
        seen_at = int(datetime.fromisoformat(event["time"]).timestamp())
        return make_position(event["mmsi"], seen_at, message["Latitude"],
                             message["Longitude"], message["Sog"], message["Cog"])
    except (ValueError, KeyError, TypeError):
        return None


def user_agent() -> str:
    """Open Waters demande un moyen de contacter l'auteur du programme."""
    load_dotenv()
    contact = os.getenv("AIS_CONTACT")
    if not contact:
        log.warning("AIS_CONTACT est vide dans .env : Open Waters le demande, "
                    "et refusera les programmes sans contact dès le 1er février 2027")
    return f"baltic-ais-client/0.1 ({contact})" if contact else "baltic-ais-client/0.1"


def listen(handle: Callable[[dict], None], seconds: float | None) -> None:
    deadline = time.time() + seconds if seconds else float("inf")
    request = urllib.request.Request(STREAM_URL, headers={"User-Agent": user_agent()})
    try:
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(request, timeout=30) as stream:
                    log.info("Connecté à Open Waters")
                    for line in stream:
                        position = parse_event(line)
                        if position:
                            handle(position)
                        if time.time() >= deadline:
                            return
            except OSError as error:  # coupure réseau, silence ou refus du serveur
                log.warning("Flux interrompu : %s", error)
            time.sleep(RETRY_SECONDS)
    except KeyboardInterrupt:
        pass
