"""Build aggregate-only data for the static dashboard with python -m campaigns.report."""

import argparse
import json
import logging
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd

from .data import AGES, ATTEMPTS, MONTHS, OUTCOMES, ROOT, SHA256, WEEKDAYS, load_source, prepare

OUTPUT = ROOT / "docs" / "campaigns.json"
CHANNELS = ("Cellular", "Telephone")
FILTERS = ("channel", "outcome", "attempts")


def rates(df: pd.DataFrame, field: str) -> pd.DataFrame:
    """Use pooled record counts rather than averaging percentages across groups."""
    rows = df.groupby(field, observed=True).subscribed.agg(records="size", subscriptions="sum")
    rows["rate"] = rows.subscriptions / rows.records
    return rows


def compare_channels(df: pd.DataFrame) -> dict:
    """Direct standardization over calendar months observed for both channels.

    Within shared months each channel gets the same pooled month weights. The
    original rates use every record, including months without overlap.
    """
    totals = rates(df, "channel")
    monthly = df.groupby(["month", "channel"], observed=True).subscribed.agg(["size", "sum"])
    counts = monthly["size"].unstack().reindex(columns=CHANNELS, fill_value=0).fillna(0)
    shared = counts[(counts > 0).all(axis=1)]
    coverage = int(shared.to_numpy().sum())
    adjusted = {}
    if coverage:
        weights = shared.sum(axis=1) / coverage
        successes = monthly["sum"].unstack().loc[shared.index, list(CHANNELS)]
        adjusted = (successes / shared).mul(weights, axis=0).sum().to_dict()
    return {
        "sharedMonths": len(shared),
        "sharedRecords": coverage,
        "total": len(df),
        "observed": totals.rate.to_dict(),
        "standardized": adjusted,
    }


def dimensions(df: pd.DataFrame) -> dict:
    return {
        "month": list(MONTHS),
        "weekday": list(WEEKDAYS),
        "channel": list(CHANNELS),
        "attempts": list(ATTEMPTS),
        "outcome": list(OUTCOMES.values()),
        "age_band": list(AGES),
        "occupation": sorted(df.occupation.unique()),
        "education_level": sorted(df.education_level.unique()),
    }


def summarize(df: pd.DataFrame, levels: dict) -> dict:
    """Export one marginal table per dimension. Never ship individual profiles."""
    groups = {}
    for key, labels in levels.items():
        table = rates(df, key).reindex(labels, fill_value=0)
        # Row positions correspond to the label arrays in dimensions.
        groups[key] = table[["records", "subscriptions"]].to_numpy(dtype=int).tolist()
    return {
        "records": len(df),
        "subscriptions": int(df.subscribed.sum()),
        "contacts": int(df.campaign.sum()),
        "monthlyContacts": df.groupby("month")
        .campaign.sum()
        .reindex(MONTHS, fill_value=0)
        .tolist(),
        "groups": groups,
    }


def build() -> dict:
    raw = load_source()
    df = prepare(raw)
    levels = dimensions(df)
    blocks = []
    for keys, frame in df.groupby(list(FILTERS), observed=True):
        blocks.append(
            {"filters": dict(zip(FILTERS, keys, strict=True)), **summarize(frame, levels)}
        )

    comparisons = []
    for outcome, attempts in product([None, *levels["outcome"]], [None, *levels["attempts"]]):
        mask = np.ones(len(df), dtype=bool)
        if outcome:
            mask &= df.outcome == outcome
        if attempts:
            mask &= df.attempts == attempts
        comparisons.append(
            {"outcome": outcome, "attempts": attempts, **compare_channels(df.loc[mask])}
        )

    unknown = df.eq("unknown")
    fields = unknown.sum()
    return {
        "version": 1,
        "source": SHA256,
        "quality": {
            "original": len(raw),
            "duplicates": len(raw) - len(df),
            "clean": len(df),
            "missing": int(raw.isna().sum().sum()),
            "sentinels": int(df.pdays.isna().sum()),
            "unknownRows": int(unknown.any(axis=1).sum()),
            "unknown": fields[fields > 0].sort_values(ascending=False).to_dict(),
        },
        "dimensions": levels,
        "blocks": blocks,
        "comparisons": comparisons,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    output = parser.parse_args().output
    report = build()
    output.write_text(
        json.dumps(report, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8"
    )
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.info("Wrote %s using %s campaign records", output, report["quality"]["clean"])


if __name__ == "__main__":
    main()
