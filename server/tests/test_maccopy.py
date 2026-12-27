"""Osiris: the copy of a project on the owner's computer (api/maccopy), with a fake Harness Link that really runs the
commands and writes the files, in a temporary folder."""
from __future__ import annotations

import base64
import os
import subprocess
from pathlib import Path

import pytest

from conftest import wait_for
from test_devices import FakeDevice, _pair, _ws
from maxxing.api import maccopy


class Computer(FakeDevice):
    def hello(self) -> None:
        self.ws.send_json({"t": "hello", "v": "0.4.0", "os": "linux", "arch": "arm64", "name": "fake", "caps": ["exec"],
                           "allow": ["screen", "terminal"], "screen": {"w": 100, "h": 100, "scale": 1}, "note": ""})

    def run(self) -> None:
        self.hello()
        while True:
            try:
                m = self.ws.receive_json()
            except Exception:  # noqa: BLE001 - closed
                return
            t, rid = m.get("t"), m.get("id")
            if t == "exec":
                r = subprocess.run(["/bin/sh", "-c", m["cmd"]], capture_output=True, text=True, timeout=30)
                self.ws.send_json({"t": "ok", "id": rid, "code": r.returncode, "out": r.stdout, "err": r.stderr, "ms": 1})
            elif t == "file_write":
                dest = Path(m["path"])
                part = dest.with_name(f".{dest.name}.part")
                with part.open("wb" if m["offset"] == 0 else "ab") as f:
                    f.write(base64.b64decode(m["data"]))
                if m["done"]:
                    os.replace(part, dest)
                self.ws.send_json({"t": "ok", "id": rid, "path": str(dest)})
            elif t not in ("state", "access", "display", "watch", "unpair"):
                self.ws.send_json({"t": "ok", "id": rid})


@pytest.fixture(autouse=True)
def quick(monkeypatch):
    monkeypatch.setattr(maccopy, "EVERY_S", 0.3)


def _status(client, until):
    return wait_for(lambda: (lambda s: s if s["copy"] and not s["busy"] and until(s["copy"]) else None)(
        client.get("/api/mac-copy/demo").json()), 20)


def test_copy_of_a_project(client, mx, tmp_path):
    assert client.put("/api/settings", json={"devices_feature": True}).status_code == 200
    project = mx["ws"] / "projects" / "demo"
    (project / "topics" / "a").mkdir(parents=True, exist_ok=True)
    (project / "CLAUDE.md").write_text("# Project demo\n")
    (project / "topics" / "a" / "note é.md").write_text("one\n")
    dest = tmp_path / "Mac" / "Mon projet"
    dev = _pair(client, os_name="linux", name="Mac", caps=["exec"])
    did = dev["device_id"]

    bad = client.put("/api/mac-copy/demo", json={"device": did, "folder": "~"})
    assert bad.status_code == 400

    # offline: asked now, done when the computer connects
    r = client.put("/api/mac-copy/demo", json={"device": did, "folder": f"'{dest}/'"})
    assert r.status_code == 200, r.text
    assert r.json()["copy"]["pending"] and not dest.exists()
    assert "## Copie sur le Mac" in (project / "CLAUDE.md").read_text() and str(dest) in (project / "CLAUDE.md").read_text()

    with _ws(client, dev["token"]) as ws:
        Computer(ws).start()
        s = _status(client, lambda c: c.get("last"))
        assert not s["copy"]["pending"] and not s["copy"]["error"], s
        assert (dest / "topics" / "a" / "note é.md").read_text() == "one\n"
        assert (dest / "CLAUDE.md").is_file()
        assert not list(dest.glob(".osiris-copie-*"))

        # changed on both sides: the server's one arrives, the computer's one is kept
        (dest / "topics" / "a" / "note é.md").write_text("mine\n")
        (project / "topics" / "a" / "note é.md").write_text("two\n")
        assert client.post("/api/mac-copy/demo/now").status_code == 200
        s = _status(client, lambda c: c.get("kept") == 1)
        assert (dest / "topics" / "a" / "note é.md").read_text() == "two\n"
        assert [p.read_text() for p in dest.glob("_avant/*/topics/a/note é.md")] == ["mine\n"]

        # automatic: only what changed on the server leaves
        client.put("/api/mac-copy/demo", json={"device": did, "folder": str(dest), "auto": True})
        (project / "new.txt").write_text("hello\n")
        _status(client, lambda c: c.get("count") == 1)
        assert (dest / "new.txt").read_text() == "hello\n"

    assert client.put("/api/mac-copy/demo", json={"folder": ""}).json()["copy"] is None
    assert "Copie sur le Mac" not in (project / "CLAUDE.md").read_text()
    assert (dest / "new.txt").is_file()          # removing the copy deletes nothing on the computer
