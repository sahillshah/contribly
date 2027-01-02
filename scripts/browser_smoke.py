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
    deleted = []
    revoked = []
    sessions = []

    def respond(route):
        url = route.request.url
        if not url.startswith(root + "/"):
            return route.abort()
        if "/api/github/issues?" in url:
            fetches.append(url)
            return route.fulfill(status=429, headers={"Retry-After": "120"}, json={"success": False})
        if signed and "/api/auth/logout-others" in url:
            sessions.append((route.request.method, url))
            return route.fulfill(json={"success": True, "data": {}})
        if signed and "/api/auth/team" in url:
            if route.request.post_data:
                entry = route.request.post_data_json
                (revoked if entry["action"] == "revoke" else deleted).append(entry)
            board = dict(name="Trail", _id="test", owner="72", members=[dict(id="72", login="fixture")], cards=[])
            if not revoked:
                board["members"].append(dict(id="73", login="guest"))
            return route.fulfill(json={"success": True, "data": [] if deleted else [board]})
        if signed and "/api/auth/me" in url:
            return route.fulfill(json={"success": True, "data": {"enabled": True, "user": {"login": "fixture", "id": 72}}})
        if signed and "/api/studio/capabilities" in url:
            return route.fulfill(json={"success": True, "data": {"db": True}})
        if signed and "/api/auth/workspace" in url:
            return route.fulfill(status=503, json={"success": False, "message": "Offline"})
        if "/api/signals/opportunities/" in url or "/api/signals/portfolio/" in url:
            return route.fulfill(json={"success": True, "data": []})
        if "/api/studio/calendar/" in url:
            return route.fulfill(json={"success": True, "data": []})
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
    page.get_by_role("button", name="Filters", exact=True).click()
    language = page.get_by_role("combobox", name="Language", exact=True)
    language.fill("Kot")
    page.get_by_role("option", name="Kotlin", exact=True).click()
    assert language.input_value() == "Kotlin"
    language.fill("Crystal")
    language.press("Enter")
    assert language.input_value() == "Crystal"
    page.keyboard.press("Escape")
    page.keyboard.press("Control+k")
    page.locator("dialog .quick input").wait_for()
    page.keyboard.type("Team")
    page.keyboard.press("Enter")
    revoke = page.get_by_role("button", name="Revoke access for @guest")
    revoke.click()
    page.locator(".decision .danger-action").click()
    page.get_by_text("Access revoked.", exact=True).wait_for()
    assert revoked == [{"action":"revoke","id":"test","memberId":"73"}]
    assert page.locator(".revoke-member").count() == 0
    page.get_by_role("button", name="Delete board", exact=True).click()
    page.locator(".decision").wait_for()
    assert page.evaluate("document.activeElement.innerText") == "Cancel"
    page.keyboard.press("Escape")
    page.locator(".decision").wait_for(state="hidden")
    assert not deleted
    page.get_by_role("button", name="Delete board", exact=True).click()
    page.locator(".decision .danger-action").click()
    page.get_by_text("Board deleted.", exact=True).wait_for()
    assert deleted == [{"action":"delete","id":"test"}] and not errors, errors
    page.goto(root + "/#Compare")
    page.get_by_label("Repository 2").fill("Vitejs/Vite")
    page.locator(".compare-form .primary").click()
    page.locator(".compare-form [role=alert]").wait_for()
    page.get_by_text("+ Add repository", exact=True).click()
    page.get_by_label("Repository 3").wait_for()
    page.goto(root + "/#Notifications")
    page.get_by_label("Watch a repository, language or keyword").fill("Kotlin")
    page.get_by_role("button", name="Watch", exact=True).click()
    page.get_by_role("button", name="Stop watching Kotlin").click()
    if width > 1050:
        page.locator(".directory").click()
        assert not page.locator("main").evaluate("el => el.inert")
        page.locator(".search input").fill("CSS")
        page.locator(".search input").fill("")
    for name in ("Home", "Discover", "Explore", "Compare", "Opportunities", "GSoC",
                 "My work", "Tracker", "Team", "Saved", "Portfolio", "Analytics",
                 "Learn", "Notifications", "Settings"):
        page.evaluate("name => location.hash = name", name)
        page.locator(f'article[data-view="{name}"]').wait_for()
        page.evaluate("() => document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name, width)
    page.get_by_role("button", name="Sign out other sessions", exact=True).click()
    page.locator(".decision .danger-action").click()
    page.get_by_text("Other sessions on this server ended.", exact=False).wait_for()
    assert sessions == [("POST", root + "/api/auth/logout-others?account=72")]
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
