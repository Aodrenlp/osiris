from __future__ import annotations

import pytest

from maxxing import security


@pytest.fixture
def page(mx):
    site = mx["files"] / "site"
    (site / "img").mkdir(parents=True)
    (site / "img" / "my photo.png").write_bytes(b"png")
    (site / "bg.png").write_bytes(b"bg")
    (site / "style.css").write_text("body{background:url(bg.png)}")
    (site / "unused.png").write_bytes(b"no")
    (site / "notes.md").write_text("private")
    (site / "other.html").write_text("<p>other</p>")
    (site / ".env").write_text("X=1")
    (mx["files"] / "outside.png").write_bytes(b"out")
    (site / "page.html").write_text(
        '<link rel="stylesheet" href="style.css"><img src="img/my%20photo.png">'
        '<a href="other.html">o</a><a href="notes.md">n</a><img src="../outside.png"><img src=".env">')
    return site / "page.html"


def _visitor(client):
    from fastapi.testclient import TestClient
    return TestClient(client.app)


def test_public_share_is_a_copy_of_the_page_and_what_it_names(client, page):
    r = client.post("/api/shares", json={"path": str(page), "public": True})
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    v = _visitor(client)
    got = v.get(url)
    assert got.status_code == 200 and "stylesheet" in got.text
    assert got.headers["content-security-policy"].startswith("sandbox ")
    for ok in ("style.css", "bg.png", "img/my%20photo.png"):
        assert v.get(f"{url}/{ok}").status_code == 200, ok
    for no in ("unused.png", "notes.md", "other.html", ".env", "..%2Fshare.json", "%2E%2E/share.json"):
        assert v.get(f"{url}/{no}").status_code == 404, no
    # the source changes: the link keeps the copy until it is updated
    page.write_text("<p>new</p>")
    assert client.get("/api/shares").json()["shares"][0]["stale"] is True
    assert "stylesheet" in v.get(url).text
    again = client.post("/api/shares", json={"path": str(page), "public": True, "refresh": True}).json()
    assert again["url"] == url and again["stale"] is False
    assert v.get(url).text == "<p>new</p>"
    assert client.delete(f"/api/shares/{again['id']}").status_code == 200
    assert v.get(url).status_code == 404 and client.get("/api/shares").json()["shares"] == []


def test_private_share_needs_a_sign_in(client, page):
    url = client.post("/api/shares", json={"path": str(page)}).json()["url"]
    v = _visitor(client)
    assert 'url=' in v.get(url).text                                   # first a reload from this server
    assert v.get(f"{url}?r=1").status_code == 401
    assert "stylesheet" not in v.get(f"{url}/page.html").text
    assert v.get(f"{url}/style.css", headers={"sec-fetch-dest": "style"}).status_code == 403
    first = client.get(url, follow_redirects=False)
    keyed = first.headers["location"]
    assert first.status_code == 302 and "/~" in keyed
    assert "stylesheet" in v.get(keyed).text                           # the key alone: a sandboxed page has no cookie
    assert v.get(keyed.replace("page.html", "style.css")).status_code == 200
    security.revoke_cookie(client.cookies.get(security.COOKIE))        # signing out ends the key
    assert v.get(keyed.replace("page.html", "style.css"), headers={"sec-fetch-dest": "style"}).status_code == 403


def test_only_signed_in_people_share_and_only_pages(client, page):
    v = _visitor(client)
    assert v.post("/api/shares", json={"path": str(page), "public": True}).status_code == 401
    assert v.get("/api/shares").status_code == 401
    assert client.post("/api/shares", json={"path": str(page.with_name("notes.md"))}).status_code == 415
    assert client.post("/api/shares", json={"path": "/etc/passwd"}).status_code == 403


def test_back_button_only_on_a_page_opened_on_its_own(client, page):
    url = client.post("/api/shares", json={"path": str(page), "public": True}).json()["url"]
    top = {"sec-fetch-dest": "document"}
    preview = client.get("/api/files/site-url", params={"path": str(page)}).json()["url"]
    for u in (url, preview):
        assert "attachShadow" in client.get(u, headers=top).text
        assert "attachShadow" not in client.get(u, headers={"sec-fetch-dest": "iframe"}).text
