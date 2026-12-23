"""Iris: the CO2 footprint of the tokens a model handled (grams of CO2-equivalent), for the usage history.

An order of magnitude, not a measure. Same method and constants as web/src/features/eco/estimate.ts (the line under
each answer): change both together.
"""
from __future__ import annotations

WH_PER_OUTPUT = {"haiku": 0.0008, "sonnet": 0.002, "opus": 0.004, "fable": 0.004}   # Wh to write one token
INPUT_SHARE = 1 / 50      # reading a fresh token vs writing one
CACHE_SHARE = 1 / 500     # a token served from the prompt cache
G_PER_WH = 0.45           # g CO2e per Wh (US grid x PUE)


def grams(model: object, tokens: dict) -> float:
    name = str(model or "").lower()
    per = next((v for k, v in WH_PER_OUTPUT.items() if k in name), WH_PER_OUTPUT["sonnet"])
    fresh = tokens.get("input", 0) + tokens.get("cache_write", 0)
    wh = per * (tokens.get("output", 0) + fresh * INPUT_SHARE + tokens.get("cache_read", 0) * CACHE_SHARE)
    return wh * G_PER_WH
