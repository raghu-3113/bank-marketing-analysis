"""Exercise the production files under a repository subpath in headless Chromium."""

import csv
import os
import shutil
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import pytest
from playwright.sync_api import expect, sync_playwright

from campaigns.data import ROOT, load_source, prepare

pytestmark = pytest.mark.browser


@pytest.fixture(scope="module")
def site(tmp_path_factory):
    base = tmp_path_factory.mktemp("pages")
    shutil.copytree(ROOT / "docs", base / "bank-marketing-analysis")
    handler = partial(SimpleHTTPRequestHandler, directory=str(base))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/bank-marketing-analysis/"
        finally:
            server.shutdown()
            thread.join()


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as pw:
        instance = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        yield instance
        instance.close()


@pytest.fixture
def page(browser, site):
    tab = browser.new_page()
    errors = []
    requests = []
    tab.on("pageerror", lambda e: errors.append(str(e)))
    tab.on("request", lambda request: requests.append(request.url))
    tab.on(
        "response", lambda response: errors.append(response.url) if response.status >= 400 else None
    )
    tab.goto(site)
    expect(tab.locator("#overview")).to_be_visible()
    yield tab
    tab.close()
    assert not errors
    assert all(url.startswith(site) and not url.endswith(".csv") for url in requests)


def change_view(page, route):
    page.click(f'nav a[href="#{route}"]')
    expect(page.locator("#" + route)).to_be_visible()


def download(page, name):
    with page.expect_download() as event:
        page.click("#export")
    file = event.value
    assert file.suggested_filename == f"bank-{name}.csv"
    with file.path().open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source))


def test_all_filter_totals_match_source(page):
    totals = page.evaluate("""async () => {
      const {aggregate}=await import('./analysis.js');
      const data=await (await fetch('campaigns.json')).json();
      const results=[];
      for(const channel of ['',...data.dimensions.channel])
        for(const outcome of ['',...data.dimensions.outcome])
          for(const attempts of ['',...data.dimensions.attempts]){
            const filters={channel,outcome,attempts};
            const {records, subscriptions, contacts}=aggregate(data,filters);
            results.push({filters, records, subscriptions, contacts});
          }
      return results;
    }""")
    frame = prepare(load_source())
    assert len(totals) == 60
    for row in totals:
        subset = frame
        for field, value in row["filters"].items():
            if value:
                subset = subset[subset[field] == value]
        assert row["records"] == len(subset)
        assert row["subscriptions"] == subset.subscribed.sum()
        assert row["contacts"] == subset.campaign.sum()


def test_keyboard_chart_toggle_filter_and_export(page):
    expect(page.locator(".metric strong")).to_have_text(["41,176", "4,639", "11.27%", "2.57"])
    page.locator(".hit").nth(2).focus()
    expect(page.locator(".tooltip")).to_contain_text("13,767 records")
    page.keyboard.press("Escape")
    expect(page.locator(".tooltip")).to_be_hidden()
    page.click("#chart-mode")
    expect(page.locator("#monthly-table")).to_contain_text("886")
    page.select_option("#channel", "Telephone")
    expect(page.locator(".metric strong").first).to_have_text("15,041")
    rows = download(page, "overview")
    assert len(rows) == 10
    assert sum(int(r["Subscriptions"]) for r in rows) == 787
    assert sum(int(r["Records"]) for r in rows) == 15041
    assert all(r["Filter · Channel"] == "Telephone" for r in rows)
    page.click("#chart-mode")
    expect(page.locator(".hit")).to_have_count(10)
    page.click("#reset")
    expect(page.locator("#donut strong")).to_have_text("41,176")


def test_segments_sort_preserves_filter_context(page):
    page.select_option("#outcome", "Success")
    change_view(page, "segments")
    page.select_option("#dimension", "age_band")
    page.click('[data-sort="records"]')
    expect(page.locator('[aria-sort="descending"]')).to_contain_text("Records")
    rows = download(page, "segments")
    assert len(rows) == 6
    counts = [int(row["Records"]) for row in rows]
    assert sorted(counts, reverse=True) == counts
    assert sum(counts) == 1373
    assert all(r["Filter · Previous outcome"] == "Success" for r in rows)
    assert all(
        float(r["Wilson lower 95%"])
        <= float(r["Conversion fraction"])
        <= float(r["Wilson upper 95%"])
        for r in rows
    )


def test_wilson_boundaries(page):
    result = page.evaluate("""async () => {
        const {interval}=await import('./analysis.js');
        return [interval(0,0),interval(0,10),interval(5,10),interval(10,10)];
    }""")
    assert result[0] == [None, None]
    assert result[1] == pytest.approx([0, 0.277533], abs=1e-6)
    assert result[2] == pytest.approx([0.236593, 0.763407], abs=1e-6)
    assert result[3] == pytest.approx([0.722467, 1], abs=1e-6)


def test_month_standardization_and_sparse_selection(page):
    page.select_option("#channel", "Telephone")
    change_view(page, "channels")
    expect(page.locator("#channel")).to_be_hidden()
    expect(page.locator("#comparison")).to_contain_text("8.09 pp gap")
    rows = download(page, "channels")
    assert len(rows) == 12
    assert sum(float(r["Common weight"]) for r in rows[:10]) == pytest.approx(1)
    assert float(rows[-1]["Cellular rate"]) == pytest.approx(0.17141393)
    page.select_option("#outcome", "Success")
    page.select_option("#attempts", "5+")
    expect(page.locator("#coverage")).to_contain_text("35 of 57")
    expect(page.locator("#warning")).to_be_visible()
    change_view(page, "segments")
    expect(page.locator(".metric strong").first).to_have_text("8")
    page.select_option("#dimension", "month")
    expect(page.locator("tbody .flag").first).to_be_visible()
    expect(page.locator("#segment-table")).to_contain_text("—")
    expect(page.locator("#segment-table")).not_to_contain_text("NaN")
    change_view(page, "quality")
    expect(page.locator(".metric strong")).to_have_text(["41,188", "12", "41,176", "10,698"])
    assert download(page, "quality")[1]["Records"] == "41176"


def test_navigation_theme_and_small_screens(page):
    page.keyboard.press("Tab")
    expect(page.locator(".skip")).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    page.click("#theme")
    expect(page.locator("body")).to_have_class("dark")
    page.click("footer .method")
    expect(page.locator("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("dialog")).to_be_hidden()
    for width in (320, 390, 768, 1024, 1280, 1440):
        page.set_viewport_size({"width": width, "height": 850})
        for route in ("overview", "segments", "channels", "quality"):
            change_view(page, route)
            assert page.evaluate("document.documentElement.scrollWidth") <= width, (width, route)


def test_failed_fetch_disables_export(browser, site):
    tab = browser.new_page()
    tab.route("**/campaigns.json", lambda route: route.abort())
    tab.goto(site)
    expect(tab.locator("#status")).to_contain_text("could not load")
    expect(tab.locator("#export")).to_be_disabled()
    expect(tab.locator("#overview")).to_be_hidden()
    tab.close()
