#!/usr/bin/env python3
"""Capture the four LANELOCK entry screenshots with headless Firefox."""
import pathlib
import sys

from invisible_playwright import InvisiblePlaywright

ROOT = pathlib.Path(__file__).resolve().parent
PAGE = (ROOT / "game" / "index.html").as_uri()
OUT = ROOT / "screenshots"
OUT.mkdir(exist_ok=True)


def shot(page, name):
    path = OUT / name
    page.screenshot(path=str(path), type="jpeg", quality=82)
    print(f"wrote {path} ({path.stat().st_size} bytes)")


def main():
    with InvisiblePlaywright(headless=True) as browser:
        page = browser.new_page(viewport={"width": 1280, "height": 940})
        page.goto(PAGE)
        page.wait_for_timeout(2500)
        shot(page, "04-title.jpg")

        # hide the title card but leave the demo driving: it rotates lanes
        # the way the game teaches, so the frame shows the mechanic working
        page.evaluate("document.getElementById('title-card').style.display = 'none'")
        page.wait_for_timeout(32000)
        shot(page, "01-match-live.jpg")

        # charge a shot so the rising power meter is on screen
        page.evaluate(
            """() => {
              takeControl();
              S.match.phase = 'attack'; S.match.phaseT = 0;
              S.match.carrier = 10;
              const c = S.match.mine[10]; c.x = 0.8; c.y = 0.5;
              S.match.charging = true; S.match.shotPower = 30;
            }"""
        )
        page.wait_for_timeout(120)
        shot(page, "02-shot-rising.jpg")

        # fast-forward to full time: table updates, gate settles
        page.evaluate(
            """() => {
              S.match.charging = false;
              S.match.minute = 88;
              advanceClock(3);
            }"""
        )
        page.wait_for_timeout(1200)
        shot(page, "03-fulltime-table.jpg")
    return 0


if __name__ == "__main__":
    sys.exit(main())
