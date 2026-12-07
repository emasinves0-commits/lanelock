#!/usr/bin/env python3
"""Take LANELOCK's four store screenshots with a real browser render."""
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8931

def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--directory", os.path.join(ROOT, "game")],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell")
            page = browser.new_page(viewport={"width": 1280, "height": 940})
            page.goto(f"http://127.0.0.1:{PORT}/index.html")
            page.wait_for_timeout(2500)
            # 04 title over live demo
            page.screenshot(path=os.path.join(ROOT, "screenshots", "04-title.jpg"), type="jpeg", quality=82)
            # start season, take control off (demo AI plays), let match develop
            page.evaluate("window.LANELOCK.startSeason()")
            page.evaluate("window.LANELOCK.state.demo = true; window.LANELOCK.state.match.demo = true;")
            page.wait_for_timeout(9000)
            # stage a mature cover moment: 63', 2-1, LEFT lane solved, alarm on
            page.evaluate("""() => { const s = window.LANELOCK.state; const m = s.match;
              m.clock = 63; m.scoreFor = 2; m.scoreAgainst = 1; m.crowd = 71; m.shotsFor = 8; m.shotsAgainst = 5; m.passesFor = 34; m.passesAgainst = 27;
              m.laneGoals = {LEFT:1, CENTRE:1, RIGHT:0}; m.laneAttacks = {LEFT:6, CENTRE:3, RIGHT:2};
              s.lanes.LEFT = {read:84, fatigue:47, space:31, uses:6, goals:1, chances:3};
              s.lanes.CENTRE = {read:41, fatigue:22, space:52, uses:3, goals:1, chances:2};
              s.lanes.RIGHT = {read:18, fatigue:11, space:71, uses:2, goals:0, chances:1};
              const carrier = m.home[10]; carrier.x = 640; carrier.y = 470;
              m.ball.owner = carrier; m.ball.loose = false; carrier.hasBall = true;
              m.lastEvent = 'Wren Halloway drives the fresh RIGHT lane — Gorsehaven have not read it yet.';
            }""")
            page.wait_for_timeout(1200)
            page.screenshot(path=os.path.join(ROOT, "screenshots", "01-match-live.jpg"), type="jpeg", quality=82)
            # force an attack moment: ball near goal, banner check
            page.evaluate("""() => { const m = window.LANELOCK.state.match; m.ball.owner = null; m.ball.loose = true; m.ball.x = 820; m.ball.y = 250; m.ball.vx = 240; m.ball.vy = 30; m.ball.vz = 120; m.ball.z = 30; }""")
            page.wait_for_timeout(1600)
            page.screenshot(path=os.path.join(ROOT, "screenshots", "02-shot-rising.jpg"), type="jpeg", quality=82)
            # full time screen
            page.evaluate("""() => { const m = window.LANELOCK.state.match; m.scoreFor = 2; m.scoreAgainst = 1; m.shotsFor = 9; m.shotsAgainst = 5; m.passesFor = 41; m.passesAgainst = 33; m.laneGoals = {LEFT:1, CENTRE:1, RIGHT:0}; m.crowd = 72; window.LANELOCK.finishMatch(); }""")
            page.wait_for_timeout(900)
            page.evaluate("window.scrollTo(0, 300)")
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(ROOT, "screenshots", "03-fulltime-table.jpg"), type="jpeg", quality=82)
            page.evaluate("window.scrollTo(0, 0)")
            browser.close()
        print("shots done")
    finally:
        server.terminate()

if __name__ == "__main__":
    main()
