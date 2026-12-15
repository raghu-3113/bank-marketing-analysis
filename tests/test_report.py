"""Check source semantics, independent arithmetic and complete dashboard coverage."""

import json

import numpy as np
import pandas as pd
import pytest

from campaigns.data import load_source, prepare, validate
from campaigns.report import OUTPUT, build, compare_channels


@pytest.fixture(scope="module")
def raw():
    return load_source()


def test_source_and_sentinel(raw):
    original = raw.copy()
    df = prepare(raw)
    pd.testing.assert_frame_equal(raw, original)
    assert len(raw) == 41188
    assert len(df) == 41176
    assert df.subscribed.sum() == 4639
    assert df.pdays.isna().sum() == 39661
    assert df.pdays.max() < 999
    assert df["default"].eq("unknown").sum() == 8596


def test_changed_source_is_rejected(tmp_path):
    path = tmp_path / "Dataset.csv"
    path.write_text("y\nyes\n")
    with pytest.raises(ValueError, match="checksum"):
        load_source(path)


@pytest.mark.parametrize(
    "field,value",
    [
        ("y", "maybe"),
        ("campaign", 0),
        ("previous", -1),
        ("pdays", np.inf),
        ("duration", 0.5),
        ("contact", None),
        ("month", "bad"),
    ],
)
def test_invalid_source(raw, field, value):
    bad = raw.head().copy().astype({"duration": float, "pdays": float})
    bad.loc[0, field] = value
    with pytest.raises(ValueError):
        validate(bad)


def test_missing_column(raw):
    with pytest.raises(ValueError, match="columns"):
        validate(raw.drop(columns=["y"]))


def test_bins_preserve_boundaries(raw):
    sample = raw.head(6).copy()
    sample["age"] = [24, 25, 35, 45, 55, 65]
    sample["campaign"] = [1, 2, 3, 4, 5, 56]
    frame = prepare(sample)
    assert frame.attempts.tolist() == ["1", "2", "3–4", "3–4", "5+", "5+"]
    assert frame.age_band.tolist() == ["Under 25", "25–34", "35–44", "45–54", "55–64", "65+"]


def test_standardization_excludes_unshared_months():
    sample = pd.DataFrame(
        {
            "month": ["Mar"] * 4 + ["Apr"] * 2 + ["May"],
            "channel": ["Cellular"] * 3 + ["Telephone", "Cellular", "Telephone", "Telephone"],
            "subscribed": [1, 1, 1, 0, 0, 1, 1],
        }
    )
    result = compare_channels(sample)
    assert result["sharedMonths"] == 2
    assert result["sharedRecords"] == 6
    assert result["observed"]["Cellular"] == 0.75
    assert result["standardized"] == pytest.approx({"Cellular": 2 / 3, "Telephone": 1 / 3})
    assert compare_channels(sample.iloc[[0, -1]])["standardized"] == {}
    assert compare_channels(sample.iloc[:2])["standardized"] == {}


def test_export_matches_all_source_groups(raw):
    data = json.loads(OUTPUT.read_text())
    assert build() == data
    assert len(data["blocks"]) == 24
    assert len(data["comparisons"]) == 20
    assert data["quality"]["unknownRows"] == 10698
    frame = prepare(raw)
    assigned = set()
    for block in data["blocks"]:
        subset = frame
        for name, label in block["filters"].items():
            subset = subset.loc[subset[name] == label]
        assert assigned.isdisjoint(subset.index)
        assigned.update(subset.index)
        assert block["records"] == len(subset)
        assert block["subscriptions"] == subset.subscribed.sum()
        assert block["contacts"] == sum(block["monthlyContacts"]) == subset.campaign.sum()
        for field, labels in data["dimensions"].items():
            assert len(block["groups"][field]) == len(labels)
            for label, pair in zip(labels, block["groups"][field], strict=True):
                outcomes = subset.loc[subset[field] == label, "subscribed"]
                assert pair == [len(outcomes), outcomes.sum()]
    assert len(assigned) == len(frame)
    overall = data["comparisons"][0]
    assert overall["standardized"] == pytest.approx(
        {"Cellular": 0.17141393, "Telephone": 0.09055397}
    )
