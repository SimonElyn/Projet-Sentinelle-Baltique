from sentinelle.rules import is_slow, risk_score


def test_slow_means_under_three_knots() -> None:
    assert is_slow(2.9)
    assert not is_slow(3.0)


def test_stopped_on_top_of_cable_is_maximum_risk() -> None:
    assert risk_score(sog=0.0, distance_m=0.0) == 1.0


def test_score_drops_with_speed_and_distance() -> None:
    assert risk_score(0.5, 100) > risk_score(2.5, 100)
    assert risk_score(0.5, 100) > risk_score(0.5, 900)


def test_score_stays_between_zero_and_one() -> None:
    assert risk_score(sog=20.0, distance_m=5000.0) == 0.0
