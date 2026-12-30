"""Run after the client build. The server binds to loopback and every API call is stubbed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from os import getenv
from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[1] / "client" / "dist"
assert (dist / "index.html").exists(), "Build the client first"


def exercise(browser, root, width):
    page = browser.new_page(service_workers="block", viewport={"width": width, "height": 900},
                            reduced_motion="reduce" if width < 600 else "no-preference")
    page.set_default_timeout(7000)
    errors, fetches, seasons = [], [], []
    page.on("pageerror", lambda err: errors.append(str(err)))

    signed = False

    def respond(route):
        url = route.request.url
        if not url.startswith(root + "/"):
            return route.abort()
        if "/api/github/issues?" in url:
            fetches.append(url)
            return route.fulfill(status=429, headers={"Retry-After": "120"}, json={"success": False})
        if signed and "/api/auth/me" in url:
            return route.fulfill(json={"success": True, "data": {"enabled": True, "user": {"login": "fixture", "id": 72}}})
        if signed and "/api/studio/capabilities" in url:
            return route.fulfill(json={"success": True, "data": {"db": True}})
        if signed and "/api/auth/workspace" in url:
            return route.fulfill(status=503, json={"success": False, "message": "Offline"})
        if "/api/" in url:
            return route.fulfill(json={"success": True, "data": {}})
        if "season-" in url:
            seasons.append(url)
        return route.continue_()

    page.route("**/*", respond)
    page.goto(root + "/#Discover")
    page.get_by_text("Request limit reached", exact=False).first.wait_for()
    page.get_by_role("button", name="Refresh", exact=True).first.click()
    page.get_by_role("button", name="Save issue", exact=True).first.click()
    page.get_by_role("button", name="Unsave issue", exact=True).first.wait_for()
    assert len(fetches) == 1 and not seasons
    if width > 1050:
        page.get_by_role("button", name="Start working", exact=True).first.click()
        page.get_by_role("button", name="View progress", exact=True).first.wait_for()
    page.goto(root + "/#Saved")
    page.get_by_label("Bookmark filters").wait_for()
    page.reload()
    page.get_by_role("button", name="Unsave issue", exact=True).first.wait_for()
    if width > 1050:
        page.get_by_role("button", name="View progress", exact=True).first.wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.goto(root + "/#GSoC")
    page.get_by_text("organizations ·", exact=False).first.wait_for()
    assert len(seasons) == 1 and "2026" in seasons[0]
    for year in ["2024", "2025", "2026"]:
        page.get_by_label("Program year").select_option(year)
        page.get_by_text("organizations ·", exact=False).first.wait_for()
    assert len(seasons) == 3 and not errors, errors
    signed = True
    page.evaluate("localStorage.setItem('auto:72', 'yes')")
    page.goto(root + "/#Discover")
    page.reload()
    page.get_by_role("button", name="Save issue", exact=True).first.click()
    page.get_by_text("Cloud sync paused.", exact=False).first.wait_for(timeout=12000)
    page.get_by_role("button", name="Unsave issue", exact=True).first.wait_for()
    assert not errors, errors
    page.close()
    print("Browser checks passed at", width)


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=str(dist))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as p:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=getenv("CHROMIUM_PATH"))
        for width in (390, 1440):
            exercise(browser, "http://127.0.0.1:" + str(server.server_port), width)
        browser.close()
        server.shutdown()
