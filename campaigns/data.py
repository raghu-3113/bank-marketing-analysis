"""Validate the UCI snapshot and define the reporting dimensions."""

import hashlib
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "Dataset.csv"
SHA256 = "bb45add91d4e02870fcde28ee4f913b78268a5aa6051e8fbe2c3e16010404355"
MONTHS = ("Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri")
OUTCOMES = {"nonexistent": "No history", "failure": "Failure", "success": "Success"}
ATTEMPTS = ("1", "2", "3–4", "5+")
AGES = ("Under 25", "25–34", "35–44", "45–54", "55–64", "65+")
NUMERIC = (
    "age",
    "duration",
    "campaign",
    "pdays",
    "previous",
    "emp.var.rate",
    "cons.price.idx",
    "cons.conf.idx",
    "euribor3m",
    "nr.employed",
)
CATEGORICAL = (
    "job",
    "marital",
    "education",
    "default",
    "housing",
    "loan",
    "contact",
    "month",
    "day_of_week",
    "poutcome",
    "y",
)


def validate(df: pd.DataFrame) -> None:
    """Reject malformed records before calculating any denominator."""
    if set(df) != set(NUMERIC + CATEGORICAL) or df.columns.has_duplicates:
        raise ValueError("Unexpected source columns")
    if df.empty or df.isna().any().any():
        raise ValueError("Source is empty or contains nulls")
    for key in NUMERIC:
        if not pd.api.types.is_numeric_dtype(df[key]) or not np.isfinite(df[key]).all():
            raise ValueError(f"Expected finite numbers in {key}")
    for key in ("age", "campaign", "duration", "pdays", "previous"):
        minimum = 1 if key in ("age", "campaign") else 0
        if (df[key] < minimum).any() or (df[key] % 1 != 0).any():
            raise ValueError(f"Invalid count in {key}")
    domains = {
        "y": ("yes", "no"),
        "month": [m.lower() for m in MONTHS],
        "day_of_week": [d.lower() for d in WEEKDAYS],
        "contact": ("cellular", "telephone"),
        "poutcome": OUTCOMES.keys(),
    }
    for key, labels in domains.items():
        if not df[key].isin(labels).all():
            raise ValueError(f"Invalid category in {key}")


def load_source(path: Path = SOURCE) -> pd.DataFrame:
    """Read the original file without changing its delimiter, order or values."""
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Unexpected dataset checksum. Restore the reference Dataset.csv.")
    df = pd.read_csv(path)
    validate(df)
    return df


def prepare(source: pd.DataFrame) -> pd.DataFrame:
    """Keep recorded unknowns. The pdays sentinel is not a duration of 999 days."""
    df = source.drop_duplicates(ignore_index=True).copy()
    df["pdays"] = df.pdays.mask(df.pdays == 999)
    df["subscribed"] = df.y.eq("yes").astype(int)
    df["channel"] = df.contact.str.capitalize()
    df["outcome"] = df.poutcome.map(OUTCOMES)
    df["attempts"] = pd.cut(df.campaign, [0, 1, 2, 4, np.inf], labels=ATTEMPTS)
    df["age_band"] = pd.cut(df.age, [0, 24, 34, 44, 54, 64, np.inf], labels=AGES)
    df["weekday"] = df.day_of_week.str.capitalize()
    df["month"] = df.month.str.capitalize()
    df["occupation"] = df.job.replace({"admin.": "Administration"}).str.capitalize()
    df["education_level"] = df.education.map(
        {
            "basic.4y": "Basic, 4 years",
            "basic.6y": "Basic, 6 years",
            "basic.9y": "Basic, 9 years",
            "high.school": "High school",
            "professional.course": "Professional course",
            "university.degree": "University degree",
            "illiterate": "Illiterate",
            "unknown": "Unknown",
        }
    )
    if df.education_level.isna().any():
        raise ValueError("Unmapped education category")
    return df
