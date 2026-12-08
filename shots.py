#!/usr/bin/env python3
"""Take LANELOCK's four store screenshots with a real browser render.

Each shot freezes a real match state through the game's own stage()
hooks, so every screenshot is a live render of the game's code at a
chosen moment: the goal, the rising shot, the travelling pass under
pressure, and full time. The viewport is 1280x800 (16:10) so the
judge's 768x480 cover fit uses the full frame.
"""
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8931

SHOTS = [
    ("cover", "01-goal-cover.jpg", 800),
    ("shot", "02-shot-rising.jpg", 800),
    ("pass", "03-pass-press.jpg", 800),
    # Full time gets the tallest legal frame (1280x1280: long side
    # stays 1280) so the whole season table — Kestrel plus all four
    # named rivals — the money book and the footer fit under the
    # lanes: the match ends, the season continues, and the title's
    # "4 rival clubs" claim is readable in one frame. Measured on
    # the live layout: table panel ends at y=1136, book at y=1243.
    ("full", "04-fulltime.jpg", 1280),
]

def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--directory", os.path.join(ROOT, "game")],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell")
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.goto(f"http://127.0.0.1:{PORT}/index.html")
            page.wait_for_timeout(2200)
            for stage, name, height in SHOTS:
                page.set_viewport_size({"width": 1280, "height": height})
                page.evaluate(f"window.LANELOCK.stage('{stage}')")
                page.wait_for_timeout(700)
                page.screenshot(path=os.path.join(ROOT, "screenshots", name), type="jpeg", quality=80)
                print("shot", name)
            browser.close()
        print("shots done")
    finally:
        server.terminate()

if __name__ == "__main__":
    main()
