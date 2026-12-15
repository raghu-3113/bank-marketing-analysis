# BankScope · Bank marketing analysis

[**Live Demo**](https://raghu-3113.github.io/bank-marketing-analysis/) · [Executed notebook](bank_marketing_eda.ipynb) · [Interview guide](INTERVIEW.md)

How much of the gap in term deposit subscription rates between cellular and telephone campaigns is associated with the months when customers were contacted?

BankScope explores this question using public Portuguese bank marketing data. A reproducible Python notebook and an interactive dashboard share the same cleaning rules and statistical calculations. The dashboard runs locally with no accounts, API keys or external data services.

![BankScope campaign overview showing monthly volume, conversion, channel mix, occupations and contact frequency](assets/overview.png)

[Channel comparison](assets/channels.png) · [Segment explorer](assets/segments.png) · [Data quality](assets/quality.png) · [Dark theme](assets/dark.png) · [Mobile](assets/mobile.png)

## What the data shows

After removing 12 exact duplicate rows, **4,639 of 41,176 campaign records** ended in a subscription. The overall conversion rate was **11.27%**.

| Channel | Records | Subscriptions | Observed rate | Common month mix |
| --- | ---: | ---: | ---: | ---: |
| Cellular | 26,135 | 3,852 | 14.74% | 17.14% |
| Telephone | 15,041 | 787 | 5.23% | 9.06% |
| Cellular minus telephone | | | **9.51 pp** | **8.09 pp** |

The gap narrows by **1.42 percentage points** when both groups use the same calendar-month weights. All ten observed months are represented in both channels. Differences are computed before rounding. Customer selection, year and market conditions can still influence the results.

Two other findings illustrate why a campaign team needs both counts and rates.

- **Volume and conversion lead to different rankings.** May had the most subscriptions, 886 out of 13,767 records. March had the highest conversion rate, 276 out of 546 records.
- **Contact count needs context.** Records with one contact had a 13.0% subscription rate. Records with five or more had 6.1%. Unsuccessful early attempts may prompt repeat calls, so the data cannot tell us what would happen if a team stopped calling earlier.

## Run the dashboard locally

With Git and Python installed, run the following commands.

```bash
git clone https://github.com/raghu-3113/bank-marketing-analysis.git
cd bank-marketing-analysis
python -m http.server 3100 --directory docs --bind 127.0.0.1
```

Open [localhost on port 3100](http://127.0.0.1:3100/). The dashboard uses JavaScript modules and a local JSON file, so it needs HTTP. The published aggregates are included in the repository. No Python packages are needed to view them.

### Try a two-minute investigation

1. **Overview** — Compare March with May. Hover, tap or focus the chart to see counts, or use the table button. Filter by contact channel, previous outcome and number of campaign contacts.
2. **Segments** — Choose one of eight dimensions. Sort by subscriptions, then by conversion. Check the sample size and interval before drawing a conclusion.
3. **Channels** — Select previous success and five or more contacts. Only 35 of the 57 records lie in months shared by both channels. The adjusted comparison now covers a smaller population. This view always includes both channels.
4. **Data quality** — Check duplicate handling and recorded unknowns across the full file. Open **Methodology** for definitions. **Export CSV** downloads the current view's table or summary, including active filters. Exported rates and weights use fractions from 0 to 1.

## Analytical approach

The [UCI Bank Marketing dataset](https://doi.org/10.24432/C5K306) contains 41,188 records and 21 fields in the `bank-additional-full.csv` variant. The repository copy uses commas. The rows cover May 2008 through November 2010. Months pool years, with no observations for January or February. The source lacks a unique customer identifier.

**Cleaning.** The loader checks the SHA-256 digest, columns, categories and numeric values. It leaves `Dataset.csv` unchanged. Exact duplicates are removed in memory. There are zero source nulls, but 10,698 cleaned records include at least one literal `unknown` value. Those categories remain visible. For 39,661 records, `pdays = 999` indicates no recorded prior interval. Their elapsed days are treated as missing in numeric summaries.

**Denominators.** Conversion divides subscriptions by records, including recorded unknowns. Average contacts uses the sum of the `campaign` field divided by records. Each count includes the last contact. Filtered summaries add counts first, then calculate rates.

**Direct standardization.** Keep calendar months with records from both channels. Divide each shared month's combined count by the total across shared months. Multiply each channel's monthly conversion rates by these same weights and sum. Report coverage alongside the result. A month with no records for a channel has no measurable rate.

**Uncertainty.** The segment table uses 95% Wilson score intervals, including when every observation or no observation subscribed. Groups with fewer than 50 records carry a visual warning. This threshold is a display convention. Repeat customers can violate independence, and the intervals cannot account for selection bias.

## Architecture

```mermaid
flowchart LR
    CSV[Dataset.csv] --> Check[Verify snapshot and schema]
    Check --> Clean[Deduplicate and derive groups]
    Clean --> Stats[Counts and month standardization]
    Stats --> Notebook[Executed EDA notebook]
    Stats --> JSON[Aggregate JSON]
    JSON --> Browser[BankScope dashboard]
    Browser --> Report[Filtered CSV]
```

| Path | Purpose |
| --- | --- |
| [campaigns/data.py](campaigns/data.py) | Source validation, missing-value rules, age and contact bands |
| [campaigns/report.py](campaigns/report.py) | pandas aggregations, month weighting and deterministic JSON export |
| [bank_marketing_eda.ipynb](bank_marketing_eda.ipynb) | Descriptive statistics, target balance, segment results and correlations using Matplotlib and seaborn |
| [docs/](docs/) | Static HTML, CSS, JavaScript, SVG charts, local Inter font and aggregate data |
| [assets/](assets/) | Genuine Chromium screenshots |
| [tests/](tests/) | pytest source checks and Playwright browser tests |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | Dependency, lint, test and notebook checks on pull requests and pushes to main |

The browser combines 24 precomputed groups covering two channels, three prior outcomes and four contact-count bands. Independent summary tables support eight breakdowns. No individual customer rows are shipped to the dashboard. Filters stay in the browser. Small groups still require care when interpreting or sharing results.

## Reproduce and test

Use **Python 3.12**. These commands use a POSIX shell. For PowerShell, activate the environment with `.venv\Scripts\Activate.ps1`.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m pip check
python -m playwright install chromium
python -m pytest -q
ruff check .
ruff format --check .
jupyter nbconvert --to notebook --execute --ExecutePreprocessor.timeout=180 --output-dir=build bank_marketing_eda.ipynb
```

On Linux hosts missing system dependencies, use `python -m playwright install --with-deps chromium`. Set `CHROMIUM_PATH` to use an existing browser. Run `python -m pytest -m "not browser"` for the Python checks alone.

For an export-only environment, install `requirements.txt` and run `python -m campaigns.report`. This rebuilds `docs/campaigns.json`. Use `--output candidate.json` to inspect a separate file. The `.in` files list direct dependencies and the corresponding `.txt` files pin resolved versions.

Tests rebuild the report, verify denominators, check all 60 filter combinations against pandas, exercise Wilson interval boundaries and parse downloads from every view. Browser checks serve the app under a repository subpath and cover six viewport widths.

## Deployment

Serve only the contents of `docs/` on a static HTTPS host. Keep the relative paths and serve JavaScript and JSON with their normal MIME types. GitHub Pages serves this project from the `docs/` folder on `main`. To publish a fork, select **Settings → Pages → Deploy from a branch → main → /docs**. Verify the overview, `#segments`, `#channels` and `#quality` after publication. The Python development server is for local use.

## Limits and next steps

This project describes historical campaign performance. It does not estimate an individual's subscription probability or the causal value of a call. Current planning needs recent, consented data with customer identifiers, timestamps and outreach costs. A randomized channel comparison within eligible groups could measure incremental impact. A later study could also compare cost per incremental subscription and opt-out rates.

## Credits and rights

Project by [Raghu](https://github.com/raghu-3113). No software license is specified in the original repository. Contact the author about code reuse.

- [UCI Bank Marketing](https://archive.ics.uci.edu/dataset/222/bank+marketing), distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The repository preserves the existing comma-separated copy.
- S. Moro, P. Cortez and P. Rita, [A Data-Driven Approach to Predict the Success of Bank Telemarketing](https://doi.org/10.1016/j.dss.2014.03.001), *Decision Support Systems*, 2014.
- [Inter](docs/fonts/LICENSE.txt), bundled under the SIL Open Font License 1.1.
