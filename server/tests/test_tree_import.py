import io
import zipfile

from maxxing import treeimport


def _zip(entries):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for name, text in entries.items():
            z.writestr(name, text)
    b.seek(0)
    return b


def test_project_zip_is_unwrapped_and_nothing_erased(tmp_path):
    base = tmp_path / "projects" / "cible"
    base.mkdir(parents=True)
    (base / "CLAUDE.md").write_text("ancien")
    report = treeimport.Report()
    treeimport.unzip(base, _zip({"src/CLAUDE.md": "nouveau", "src/topics/a/memory.md": "m", "src/vide/": ""}), report)
    assert report.unwrapped == "src"
    assert (base / "CLAUDE.md").read_text() == "ancien"
    assert (base / "CLAUDE (importé).md").read_text() == "nouveau"
    assert (base / "topics/a/memory.md").read_text() == "m"
    assert (base / "vide").is_dir()


def test_replace_keeps_the_old_one_and_identical_is_left(tmp_path):
    base = tmp_path.resolve()
    (base / "a.md").write_text("ancien")
    report = treeimport.Report()
    treeimport.put(base, "a.md", io.BytesIO(b"nouveau"), 7, report, replace=True)
    treeimport.put(base, "a.md", io.BytesIO(b"nouveau"), 7, report)
    assert (base / "a.md").read_text() == "nouveau"
    assert (base / "a (avant import).md").read_text() == "ancien"
    assert (report.added, report.identical) == (1, 1)
    assert sorted(p.name for p in base.iterdir()) == ["a (avant import).md", "a.md"]


def test_dangerous_entries_stay_out(tmp_path):
    base = (tmp_path / "in").resolve()
    base.mkdir()
    out = tmp_path / "out"
    out.mkdir()
    (base / "lien").symlink_to(out)
    report = treeimport.Report()
    treeimport.unzip(base, _zip({"../evade": "x", "/abs/f": "ok", ".claude/settings.json": "x",
                                 "node_modules/x.js": "x", "lien/f": "x"}), report)
    assert not (tmp_path / "evade").exists() and not list(out.iterdir())
    assert not (base / ".claude").exists() and not (base / "node_modules").exists()
    assert (base / "abs/f").read_text() == "ok"                  # an absolute name stays inside
    assert len(report.skipped) == 4


def test_import_route(client, mx):
    root = mx["files"]
    r = client.post("/api/files/import", params={"dir": str(root), "unzip": "true"},
                    files=[("file", ("a.md", b"a")), ("file", ("p.zip", _zip({"d/b.md": "b"}).read()))],
                    data={"rel": ["x/y/a.md", "p.zip"], "folder": ["x/vide"]})
    assert r.status_code == 200, r.text
    assert r.json()["added"] == 2
    assert (root / "x/y/a.md").read_text() == "a" and (root / "d/b.md").read_text() == "b" and (root / "x/vide").is_dir()
    out = client.post("/api/files/import", params={"dir": "/etc"}, files=[("file", ("a", b"a"))])
    assert out.status_code == 403
