"""Import a tree of files into a folder: files sent with their relative path, or the content of a zip.

Nothing is ever erased: a file whose name is taken by a different one is written beside it as "name (importé).ext",
or, with `replace`, takes the name and the old one is kept as "name (avant import).ext". An identical file is left
as it is. Hidden files and folders (.git, .claude, .env...: settings there can run code on the server), caches and
dependencies are left out, as are links.
"""
from __future__ import annotations

import filecmp
import os
import stat
import tempfile
import unicodedata
import zipfile
from pathlib import Path
from typing import BinaryIO

from . import uploads

SKIP_NAMES = {"__macosx", "node_modules", "__pycache__", "venv", "thumbs.db"}
ZIP_ENTRIES_MAX = 20_000
CHUNK = 1024 * 1024


class BadImport(Exception):
    pass


class Report:
    def __init__(self) -> None:
        self.added = 0
        self.identical = 0
        self.beside: list[str] = []      # names that were taken: see `replace`
        self.skipped: list[str] = []
        self.unwrapped = ""

    def data(self) -> dict:
        return {"added": self.added, "identical": self.identical, "beside": self.beside[:50],
                "beside_count": len(self.beside), "skipped": self.skipped[:50], "skipped_count": len(self.skipped),
                "unwrapped": self.unwrapped}


def parts_of(rel: str) -> list[str] | None:
    """The safe parts of a relative path, or None when it is one to leave out."""
    parts = [unicodedata.normalize("NFC", p) for p in rel.replace("\\", "/").split("/") if p not in ("", ".")]
    for p in parts:
        if p == ".." or p.startswith(".") or "\x00" in p or p.lower() in SKIP_NAMES:
            return None
        try:
            if len(os.fsencode(p)) > 255:
                return None
        except UnicodeEncodeError:
            return None
    return parts or None


def _folder(base: Path, parts: list[str]) -> Path | None:
    """base/parts, created. None when a link leads out of `base` or a file holds the name."""
    d = base
    for p in parts:
        d = d / p
        try:
            d.mkdir(exist_ok=True)
        except OSError:
            return None
        if d.is_symlink() and not d.resolve().is_relative_to(base):
            return None
    return d


def _free(p: Path, label: str) -> Path:
    n = 1
    while True:
        tag = label if n == 1 else f"{label} {n}"
        q = p.with_name(f"{p.stem} ({tag}){p.suffix}")
        if not os.path.lexists(q):
            return q
        n += 1


def put(base: Path, rel: str, src: BinaryIO, size: int, report: Report, replace: bool = False) -> None:
    """One file at base/rel. `base` is resolved already."""
    parts = parts_of(rel)
    folder = _folder(base, parts[:-1]) if parts else None
    if folder is None:
        report.skipped.append(rel)
        return
    uploads.check_room(folder, size)
    dest = folder / parts[-1]
    fd, tmp_name = tempfile.mkstemp(prefix=".import-", dir=folder)
    tmp = Path(tmp_name)
    try:
        with os.fdopen(fd, "wb") as out:
            while chunk := src.read(CHUNK):
                out.write(chunk)
        umask = os.umask(0)
        os.umask(umask)
        tmp.chmod(0o666 & ~umask)
        shown = "/".join(parts)
        if os.path.lexists(dest):
            if dest.is_dir() or dest.is_symlink():
                os.replace(tmp, _free(dest, "importé"))
                report.beside.append(shown)
            elif filecmp.cmp(tmp, dest, shallow=False):
                report.identical += 1
                return
            elif replace:
                os.replace(dest, _free(dest, "avant import"))
                os.replace(tmp, dest)
                report.beside.append(shown)
            else:
                os.replace(tmp, _free(dest, "importé"))
                report.beside.append(shown)
        else:
            os.replace(tmp, dest)
        report.added += 1
    finally:
        tmp.unlink(missing_ok=True)


def make_folder(base: Path, rel: str, report: Report) -> None:
    """An empty folder is part of the tree too."""
    parts = parts_of(rel)
    if not parts or _folder(base, parts) is None:
        report.skipped.append(rel)


def _name(info: zipfile.ZipInfo) -> str:
    """macOS writes UTF-8 names without saying so: zipfile then reads them as cp437 (é -> ├⌐)."""
    if info.flag_bits & 0x800:
        return info.filename
    try:
        return info.filename.encode("cp437").decode("utf-8")
    except UnicodeError:
        return info.filename


def unzip(base: Path, src: BinaryIO, report: Report, replace: bool = False) -> None:
    try:
        z = zipfile.ZipFile(src)
    except (zipfile.BadZipFile, OSError, NotImplementedError):
        raise BadImport("This zip could not be read") from None
    with z:
        infos = z.infolist()
        if len(infos) > ZIP_ENTRIES_MAX:
            raise BadImport(f"More than {ZIP_ENTRIES_MAX} entries in this zip")
        total = sum(i.file_size for i in infos)
        max_b, _ = uploads.limits()
        if max_b and total > max_b:
            raise uploads.too_large(max_b)
        uploads.check_room(base, total)
        entries = [(i, parts_of(_name(i))) for i in infos]
        report.skipped += [_name(i) for i, p in entries if p is None and not i.is_dir()]
        entries = [(i, p) for i, p in entries if p]
        # A whole project zipped as one folder, imported into a project: its content goes in, not the folder.
        tops = {p[0] for _, p in entries}
        if len(tops) == 1 and base.parent.name == "projects" \
                and any(len(p) > 2 and p[1] == "topics" for _, p in entries):
            report.unwrapped = tops.pop()
            entries = [(i, p[1:]) for i, p in entries if len(p) > 1]
        for info, parts in entries:
            rel = "/".join(parts)
            if info.is_dir():
                make_folder(base, rel, report)
                continue
            if stat.S_ISLNK(info.external_attr >> 16) or info.flag_bits & 0x1:       # a link, or encrypted
                report.skipped.append(rel)
                continue
            try:
                with z.open(info) as f:
                    put(base, rel, f, info.file_size, report, replace)
            except (zipfile.BadZipFile, NotImplementedError, EOFError):
                report.skipped.append(rel)
