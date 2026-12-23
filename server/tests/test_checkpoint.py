"""Checkpoint et compactage: a visible turn proposes, the owner answers, and only then the session is compacted
(runner.checkpoint_prompt / _checkpoint_after / _auto_compact)."""
from __future__ import annotations

from conftest import wait_for, wait_idle
from test_agents import _calls
from maxxing import config
from maxxing.sessions import store

DONE = "✅ Checkpoint terminé"


def _rule(mx) -> None:
    f = mx["ws"] / "memoire" / "compactage.md"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text("RULE\nREPLY_AS ws: I keep this. Yes, no or a correction?\n<!-- après -->\nAFTER-PART\n")


def _turns(client, sid: str, n: int) -> dict:
    return wait_for(lambda: (lambda x: x if x["turns"] == n and x["state"] == "idle" else None)(
        client.get(f"/api/sessions/{sid}").json()), 30)


def _start(client, topic, text="NOTOOL hello") -> str:
    r = client.post("/api/sessions", json={"topic_path": topic, "message": text})
    assert r.status_code == 200, r.text
    sid = r.json().get("id") or r.json()["session"]["id"]
    wait_idle(client, sid)
    return sid


def test_the_proposal_waits_and_a_yes_compacts(client, topic, mx):
    _rule(mx)
    sid = _start(client, topic)
    assert client.post(f"/api/sessions/{sid}/checkpoint").status_code == 200
    _turns(client, sid, 2)
    assert store.read(sid).get("checkpoint") and not store.read(sid).get("seed")     # nothing compacted yet
    assert "RULE" in _calls()[-1]["prompt"] and "write nothing yet" in _calls()[-1]["prompt"]

    client.post(f"/api/sessions/{sid}/messages", json={"text": "NOTOOL change the second line"})
    _turns(client, sid, 3)
    assert store.read(sid).get("checkpoint")                                        # still waiting
    assert "waiting for the user's approval" in _calls()[-1]["prompt"] and "AFTER-PART" in _calls()[-1]["prompt"]

    client.post(f"/api/sessions/{sid}/messages", json={"text": f"NOTOOL oui\nREPLY_AS ws: written.\\n{DONE}".replace("\\n", " ")})
    _turns(client, sid, 4)
    assert store.read(sid).get("checkpoint")                                        # the mark must end a line of its own

    client.post(f"/api/sessions/{sid}/messages", json={"text": f"NOTOOL oui\nREPLY_AS ws: {DONE}"})
    m = _turns(client, sid, 6)                                                      # the answer, then the summary
    meta = store.read(sid)
    assert m and meta.get("seed") and not meta.get("checkpoint")
    assert "Summarize this conversation" in _calls()[-1]["prompt"] and "RULE" not in _calls()[-1]["prompt"]


def test_a_full_context_asks_before_it_compacts(client, topic, mx):
    _rule(mx)
    config.update_config(auto_compact_tokens=100000)
    sid = _start(client, topic, "NOTOOL long work BIGCTX")
    _turns(client, sid, 2)                                                          # the turn, the proposal
    meta = store.read(sid)
    assert meta.get("checkpoint") and not meta.get("seed")
    client.post(f"/api/sessions/{sid}/messages", json={"text": "NOTOOL another thing BIGCTX"})
    _turns(client, sid, 3)                                                          # no second proposal, no summary
    assert not any("Summarize this conversation" in c["prompt"] for c in _calls())


def test_plain_compaction_asks_nothing(client, topic, mx):
    _rule(mx)
    sid = _start(client, topic)
    client.post(f"/api/sessions/{sid}/compact")
    _turns(client, sid, 2)
    assert store.read(sid).get("seed") and not store.read(sid).get("checkpoint")
    assert "RULE" not in _calls()[-1]["prompt"] and "AFTER-PART" not in store.read(sid)["seed"]
