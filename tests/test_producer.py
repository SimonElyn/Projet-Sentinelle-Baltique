import json

from sentinelle.producer import to_message


def test_message_key_is_the_vessel_number() -> None:
    position = {"mmsi": 230123456, "sog": 1.5}
    key, value = to_message(position)
    assert key == b"230123456"
    assert json.loads(value) == position
