"""Optional browser smoke test. Start the local server first."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1340, "height": 860})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:8765")
    page.wait_for_selector("#values b")
    page.click("#play")
    page.wait_for_function("t>0.12")
    page.click("#play")
    page.wait_for_function("!busy")
    page.screenshot(path=str(Path(tempfile.gettempdir()) / "orbit-check.png"))
    for preset in ["binary", "solar", "ellipse", "eight", "chaos", "cluster", "custom"]:
        page.select_option("#preset", preset)
        page.wait_for_function("!busy && t===0 && origin!==null")
        page.click("#step")
        page.wait_for_function("t>0 && !busy")
        assert not page.inner_text("#notice")
    page.fill("#count", "4")
    page.press("#count", "Enter")
    page.wait_for_function("state.m.length===4 && !busy")
    page.click("summary")
    page.fill("#mass", "2")
    page.click("#apply")
    page.wait_for_function("state.m[0]===2 && !busy")
    for method in ("rk4", "euler", "verlet", "leapfrog"):
        page.select_option("#method", method)
        page.wait_for_function("!busy")
        page.click("#step")
        page.wait_for_function("t===state.h && !busy")
    for selector in (
        "velocity",
        "accel",
        "grid",
        "trails",
        "in",
        "out",
        "fit",
        "reset",
    ):
        page.click("#" + selector)
    page.wait_for_function("t===0 && !busy")
    for fmt in ("csv", "png"):
        with page.expect_download() as download:
            page.click("#" + fmt)
        assert download.value.path().stat().st_size > 50
    assert not errors, errors
    browser.close()
    print("Browser checks passed")
