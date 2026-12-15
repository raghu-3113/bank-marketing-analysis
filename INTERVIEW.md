# BankScope interview walkthrough

## A short introduction

“I built an exploratory dashboard to answer a campaign planning question. Cellular campaigns recorded a higher subscription rate, but telephone and cellular campaigns happened in different mixes of months. I recomputed both rates with common weights, showed how much of the sample was comparable, and made the result reproducible in a notebook and a browser.”

## Demonstrate the analysis

| Step | What to show | What to explain |
| --- | --- | --- |
| 1 | **Overview**, March and May | March converted 276 of 546 records. May converted 886 of 13,767. More subscriptions and a higher conversion rate can point to different months. |
| 2 | **Channels**, unfiltered | The observed gap is 9.51 percentage points. Reweighting reduces it to 8.09 points. This measures sensitivity to month mix. |
| 3 | Filter for previous success and 5+ contacts | Only 35 of 57 records contribute to the common-month comparison. Look at coverage before explaining changes. |
| 4 | Reset, then open **Segments** | Compare counts, rates and intervals. Export the sorted results and show the denominator and units. |
| 5 | **Data quality** and the notebook | Explain why a clean null count can hide 10,698 records with a recorded unknown value. |

## Explain direct standardization on a whiteboard

For each channel, calculate the subscription rate within each calendar month. Retain the months observed in both channels, then assign the same weight to each channel for a given month.

```text
monthly rate = subscriptions in channel and month / records in channel and month
month weight = combined records in month / combined records in all shared months
standardized rate = sum of month weight × monthly rate over shared months
gap in percentage points = 100 × (cellular rate − telephone rate)
```

For example, May accounts for 13,767 of 41,176 records, about 33.4% of the pooled sample. Both standardized rates give May that weight. In the original mix May represented about 21.1% of cellular records and 54.9% of telephone records.

With all records, the channel gap shrinks by 1.42 percentage points. When some months occur in only one channel, the standardized comparison also changes the population being measured. Check the shared-record count. Avoid treating either gap as a causal effect.

## Engineering questions

**Why preserve the original CSV?** A stable reference allows someone else to reproduce the numbers. The loader verifies the source digest, required fields and value domains. It removes exact duplicate rows only in memory. The absence of customer IDs prevents customer-level deduplication.

**What was wrong with the original analysis?** The notebook referenced a missing filename. The null check missed literal unknowns, and numeric summaries included a sentinel of 999 as elapsed days. Those mistakes affect reproducibility and interpretation. The original target distribution and correlation analysis are still available with corrected inputs.

**Why use a separate Python step?** pandas validates and groups the source once. The static frontend receives counts, summary measures and the precomputed comparisons. It uses no third-party data service. Filtering is immediate, and an export can be checked against the notebook. New dimensions require rebuilding the aggregate file.

**Why store counts instead of just percentages?** A group of 10 and a group of 10,000 should not get equal weight when pooled. The dashboard adds subscriptions and records separately, then divides. The 24 disjoint blocks cover two channels, three prior outcomes and four attempt bands. Allowing an all option on each filter yields 3 × 4 × 5 = 60 combinations.

**Why Wilson intervals?** A normal approximation can give implausible bounds near zero or one. The Wilson interval stays within the probability range and gives a useful width for a small sample with zero successes. The calculation assumes independent observations. Repeated clients, selection and many simultaneous comparisons call for caution.

**How do you verify the frontend?** The tests compare all 60 browser filter totals against pandas, exercise keyboard navigation, check missing and small groups, parse downloaded CSVs and rerun the analysis from a clean kernel. A separate synthetic example tests standardization with a month missing from one channel.

**Why keep this as exploratory analysis?** The question concerns campaign-level differences and uncertainty. A separate prediction project would need a target horizon, a pre-contact feature contract and out-of-time validation. Call duration is known only after contact.

## A useful next experiment

Within a consented population reachable through both channels, randomly assign a channel and hold timing and offer terms constant. Predefine a subscription window, monitor opt-outs and measure incremental subscriptions and cost. Keep repeated contacts for the same customer in one assignment group. This addresses a different question from the observed channel comparison.
