"""Règles de risque : un navire lent tout près d'un câble est suspect.

Pourquoi : une ancre qui traîne au fond oblige le navire à avancer très
lentement. Les câbles de la Baltique abîmés ces dernières années l'ont été
par des navires qui se traînaient au-dessus d'eux.
"""

SLOW_KNOTS = 3.0       # en dessous, le navire « se traîne »
NEAR_METERS = 1000.0   # au-delà, le câble est trop loin pour une ancre


def is_slow(sog: float) -> bool:
    return sog < SLOW_KNOTS


def risk_score(sog: float, distance_m: float) -> float:
    """Score entre 0 et 1 : plus lent et plus proche = plus risqué."""
    slowness = 1 - min(sog, SLOW_KNOTS) / SLOW_KNOTS
    proximity = 1 - min(distance_m, NEAR_METERS) / NEAR_METERS
    return round((slowness + proximity) / 2, 2)
