"""Envoie les positions AIS en direct dans Kafka.

Usage : python -m sentinelle.producer --source sud --seconds 60
"""
import argparse
import json
import logging
import os

from confluent_kafka import Producer

from sentinelle import ais, ais_sud

TOPIC = "ais-positions"
SOURCES = {"nord": ais.listen, "sud": ais_sud.listen}

log = logging.getLogger(__name__)


def to_message(position: dict) -> tuple[bytes, bytes]:
    # Clé = numéro du navire : Kafka range tous ses messages au même endroit,
    # donc ils restent dans l'ordre, ce qui compte pour suivre une trajectoire.
    return str(position["mmsi"]).encode(), json.dumps(position).encode()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", choices=SOURCES, default="nord")
    parser.add_argument("--seconds", type=float, help="durée d'écoute (par défaut : sans fin)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    producer = Producer({"bootstrap.servers": os.getenv("KAFKA_BOOTSTRAP", "localhost:9092")})
    sent = 0

    def send(position: dict) -> None:
        nonlocal sent
        key, value = to_message(position)
        producer.produce(TOPIC, key=key, value=value)
        producer.poll(0)  # traite les accusés de réception en attente
        sent += 1

    SOURCES[args.source](send, args.seconds)
    producer.flush(10)
    log.info("%d positions envoyées dans le topic %s", sent, TOPIC)


if __name__ == "__main__":
    main()
