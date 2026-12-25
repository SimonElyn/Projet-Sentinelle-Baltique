from sentinelle.cables import to_rows

LINE = {"type": "MultiLineString", "coordinates": [[[11.0, 54.0], [11.1, 54.1]]]}


def feature(**props: str | float | None) -> dict:
    return {"id": "couche.1", "properties": props, "geometry": LINE}


def test_pipelines_keep_only_gas_and_oil() -> None:
    features = [feature(medium="Gas"), feature(medium="Water"), feature(medium="Sewage")]
    assert len(list(to_rows(features, "pipeline"))) == 1


def test_long_pipeline_with_unknown_content_is_kept() -> None:
    features = [feature(medium=None, length_m=98_000), feature(medium=None, length_m=900)]
    assert len(list(to_rows(features, "pipeline"))) == 1


def test_cables_are_all_kept_with_their_name() -> None:
    rows = list(to_rows([feature(name_="Baltic Cable")], "power"))
    assert rows[0][:3] == ("couche.1", "power", "Baltic Cable")
