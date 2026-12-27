"""The card of a checkpoint: what the interface draws above the message box (meta["checkpoint"]).

meta["checkpoint"] = {at, state, proposal?, text?, talk?, written?, copy?}
  state: preparing (Claude reads the conversation) -> ready (waits for the owner) -> writing -> compacting -> done
The turns themselves are in runner.py (_checkpoint_after); the owner's buttons in service.checkpoint_answer.
"""
from __future__ import annotations

import json
import re

BLOCK = re.compile(r"```checkpoint[ \t]*\n(.*?)```", re.S)
LINES_MAX, TEXT_MAX, TALK_MAX = 30, 600, 12

CARD = (
    "The application draws your proposal as a card with a box to tick on each line. So answer ONLY with one fenced "
    "block, nothing before or after it (this replaces any layout asked above; its questions and care still apply):\n"
    "```checkpoint\n"
    '{"keep": [{"file": "memory.md", "what": "one short line"}], '
    '"change": [{"file": "fiches/x.md", "what": "one short line"}], '
    '"drop": ["one short line"], "question": "", "reply": ""}\n'
    "```\n"
    "keep: what gets written, the milestone included; change: files you create, move, merge or rewrite; drop: what "
    "you leave out; question: at most one real doubt, else empty; reply: answering a remark of the user, one or two "
    "sentences saying what you changed, else empty. A list with nothing in it stays empty: no line to say so. "
    "Texts in the user's language, plain words, no Markdown.")


def pending(meta: dict) -> dict | None:
    """The checkpoint still under way (a finished one only shows that it is done)."""
    cp = meta.get("checkpoint")
    return cp if isinstance(cp, dict) and cp.get("state") != "done" else None


def _line(x: object) -> str:
    return " ".join(x.split())[:TEXT_MAX] if isinstance(x, str) else ""


def parse(answer: str) -> dict | None:
    """The proposal of an answer, or None (the card then shows the answer as it is)."""
    found = BLOCK.findall(answer or "")
    if not found:
        return None
    try:
        data = json.loads(found[-1])
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None

    def rows(key: str) -> list[dict]:
        got = data.get(key)
        out = [{"file": _line(r.get("file")), "what": _line(r.get("what"))} for r in got if isinstance(r, dict)] \
            if isinstance(got, list) else []
        return [r for r in out if r["what"]][:LINES_MAX]

    drop = data.get("drop")
    return {"keep": rows("keep"), "change": rows("change"),
            "drop": [d for d in map(_line, drop) if d][:LINES_MAX] if isinstance(drop, list) else [],
            "question": _line(data.get("question")), "reply": _line(data.get("reply"))}


def approved(proposal: dict, keep: list[int] | None, change: list[int] | None, restore: list[int] | None) -> str:
    """The owner's yes, line by line: what to write, and what was unticked."""
    write, skip = [], []
    for key, ticked in (("keep", keep), ("change", change)):
        for i, r in enumerate(proposal.get(key) or []):
            (write if ticked is None or i in ticked else skip).append(f"- {r['file']}: {r['what']}")
    write += [f"- (first left out, now to keep) {d}" for i, d in enumerate(proposal.get("drop") or [])
              if i in (restore or [])]
    out = "Approved, write exactly these lines and nothing more:\n" + ("\n".join(write) or "- nothing")
    if skip:
        out += "\nRefused by the user, do not write:\n" + "\n".join(skip)
    return out


def talk(cp: dict, who: str, text: str) -> None:
    if text:
        cp["talk"] = [*(cp.get("talk") or []), {"who": who, "text": text[:TEXT_MAX]}][-TALK_MAX:]


def view(meta: dict) -> dict | None:
    """What the interface receives."""
    cp = meta.get("checkpoint")
    if not isinstance(cp, dict):
        return None
    return {"at": cp.get("at"), "state": cp.get("state") or "ready", "proposal": cp.get("proposal"),
            "text": "" if cp.get("proposal") else str(cp.get("text") or "")[:8000], "talk": cp.get("talk") or [],
            "written": bool(cp.get("written")), "copy": str(cp.get("copy") or "")}
