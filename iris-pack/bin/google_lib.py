"""Google branché sur Osiris : Drive (Docs, Sheets, Slides), Agenda, Gmail, Contacts et Tâches, en une seule autorisation.

OAuth 2.0 (PKCE) avec le client Google de l’utilisateur (projet Google Cloud à lui, « Application Web ») :
- le client (GOOGLE_OAUTH_CLIENT) et les jetons (GOOGLE_OAUTH) vont dans le coffre de clés d'Osiris, jamais dans un fichier ;
- ce qui n'est pas secret (compte, services accordés, date) est dans _iris/google.json.
Les appels ne partent que vers *.googleapis.com. Envoyer, partager, inviter ou supprimer demande `accord=True` :
c'est la règle « rien ne sort sans lui ». Utilisé par l'extension Connexions (api.py) et l'outil `iris-google`.
"""
from __future__ import annotations

import base64
import fcntl
import hashlib
import json
import os
import re
import secrets
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get("CONTEXTE_DIR", "/root/contexte"))
META = ROOT / "_iris" / "google.json"
LOCK = ROOT / "_iris" / "google.lock"
CLIENT_KEY, TOKEN_KEY = "GOOGLE_OAUTH_CLIENT", "GOOGLE_OAUTH"
IRIS_CLI, IRIS_STATE = "/opt/claude-maxxing/server/.venv/bin/maxxing", "/var/lib/claude-maxxing"
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = os.environ.get("GOOGLE_TEST_TOKEN_URL") or "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
G = "https://www.googleapis.com/auth/"
# l'accès à Drive ouvre aussi Docs, Sheets et Slides ; gmail.modify ne permet pas d'effacer pour de bon
SERVICES = [("Drive, Docs, Sheets, Slides", G + "drive"), ("Agenda", G + "calendar"), ("Gmail", G + "gmail.modify"),
            ("Contacts", G + "contacts"), ("Tâches", G + "tasks")]


class GoogleError(Exception):
    pass


class NotConnected(GoogleError):
    pass


class NeedsAccord(GoogleError):
    pass


# ---------------------------------------------------------------- stockage
def meta() -> dict:
    try:
        return json.loads(META.read_text())
    except (OSError, ValueError):
        return {}


def _save_meta(m: dict) -> None:
    META.parent.mkdir(parents=True, exist_ok=True)
    tmp = META.with_suffix(".tmp")
    tmp.write_text(json.dumps(m, ensure_ascii=False, indent=1))
    tmp.replace(META)


def _vault(verb: str, key: str, value: str | None = None) -> str | None:
    """Le coffre de clés d'Osiris (aussi depuis une session de Harness Maxxing). None = absent."""
    test = os.environ.get("GOOGLE_TEST_STORE")   # tests seulement : un dossier à la place du coffre
    if test:
        p = Path(test) / key
        if verb == "set":
            p.write_text(value or "")
        elif verb == "delete":
            p.unlink(missing_ok=True)
        return p.read_text() if p.exists() else None
    env = {k: v for k, v in os.environ.items() if k not in ("PYTHONPATH", "MAXXING_SESSION", "MAXXING_LISTEN_PORT")}
    env["MAXXING_STATE"] = IRIS_STATE
    r = subprocess.run([IRIS_CLI, "keys", verb, key], env=env, input=value, capture_output=True, text=True, timeout=15)
    if r.returncode:
        if verb == "set":
            raise GoogleError("Impossible d'enregistrer la connexion dans le coffre de clés.")
        return None
    return r.stdout.strip()


def _json(key: str) -> dict:
    try:
        return json.loads(_vault("get", key) or "{}")
    except ValueError:
        return {}


def status() -> dict:
    m = meta()
    got = set(m.get("scopes") or [])
    return {"connected": bool(m.get("connected")), "client": bool(m.get("client")), "email": m.get("email"), "since": m.get("since"),
            "lost": bool(m.get("lost")), "services": [n for n, s in SERVICES if s in got], "missing": [n for n, s in SERVICES if s not in got] if m.get("connected") else []}


# ---------------------------------------------------------------- connexion
def save_client(raw: str) -> None:
    """Le fichier JSON téléchargé chez Google (client « Application Web »)."""
    try:
        d = json.loads(raw)
    except ValueError as e:
        raise GoogleError("Ce fichier n'est pas celui de Google : il faut le « .json » téléchargé à la création du client.") from e
    if isinstance(d, dict) and "installed" in d:
        raise GoogleError("Ce client est de type « Ordinateur » : recrée-le en « Application Web ».")
    c = d.get("web") if isinstance(d, dict) else None
    if not isinstance(c, dict) or not str(c.get("client_id", "")).endswith(".apps.googleusercontent.com") or not c.get("client_secret"):
        raise GoogleError("Ce fichier n'est pas celui de Google : il faut le « .json » téléchargé à la création du client.")
    _vault("set", CLIENT_KEY, json.dumps({"id": c["client_id"], "secret": c["client_secret"]}))
    _save_meta({**meta(), "client": True, "uris": [str(u) for u in c.get("redirect_uris") or []]})


def forget_client() -> None:
    disconnect()
    _vault("delete", CLIENT_KEY)
    _save_meta({})


def _http(method: str, url: str, body: bytes | None = None, headers: dict | None = None, timeout: int = 40) -> tuple[int, bytes, str]:
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers.get("Content-Type", "")
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise GoogleError(f"Google ne répond pas : {e}") from e


def _token_call(form: dict) -> tuple[int, dict]:
    st, raw, _ = _http("POST", TOKEN_URL, urllib.parse.urlencode(form).encode(), {"Content-Type": "application/x-www-form-urlencoded"})
    try:
        return st, json.loads(raw)
    except ValueError:
        return st, {}


def start_auth(redirect_uri: str) -> str:
    c, m = _json(CLIENT_KEY), meta()
    if not c.get("id"):
        raise GoogleError("Il manque d'abord le fichier du client Google.")
    if m.get("uris") and redirect_uri not in m["uris"]:
        raise GoogleError(f"Chez Google, l'adresse de retour du client doit être exactement {redirect_uri}. Ajoute-la, puis redonne le fichier.")
    verifier, state = secrets.token_urlsafe(48), secrets.token_urlsafe(24)
    m["pending"] = {"state": state, "verifier": verifier, "at": int(time.time()), "uri": redirect_uri}
    _save_meta(m)
    return AUTH_URL + "?" + urllib.parse.urlencode({
        "response_type": "code", "client_id": c["id"], "redirect_uri": redirect_uri, "state": state,
        "scope": " ".join(["openid", "email", *(s for _, s in SERVICES)]), "access_type": "offline", "prompt": "consent",
        "code_challenge": base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("="), "code_challenge_method": "S256"})


def finish_auth(code: str, state: str) -> dict:
    m, c = meta(), _json(CLIENT_KEY)
    p = m.pop("pending", None) or {}
    if not p or not secrets.compare_digest(str(state).encode(), str(p.get("state", "")).encode()) or time.time() - p.get("at", 0) > 900:
        raise GoogleError("Lien de connexion expiré : recommence « Connecter ».")
    _save_meta(m)   # un code ne sert qu'une fois
    st, r = _token_call({"grant_type": "authorization_code", "code": code, "redirect_uri": p["uri"], "client_id": c.get("id", ""),
                         "client_secret": c.get("secret", ""), "code_verifier": p["verifier"]})
    if st >= 300 or not r.get("access_token") or not r.get("refresh_token"):
        raise GoogleError("Google refuse la connexion : " + str(r.get("error_description") or r.get("error") or "réponse incomplète")[:200])
    email = ""
    try:   # jeton reçu directement de Google, en HTTPS : pas de signature à revérifier
        part = r["id_token"].split(".")[1]
        email = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))).get("email", "")
    except (KeyError, IndexError, ValueError):
        pass
    _vault("set", TOKEN_KEY, json.dumps({"access": r["access_token"], "refresh": r["refresh_token"], "exp": int(time.time()) + int(r.get("expires_in", 3600))}))
    m.pop("lost", None)
    m.update({"connected": True, "since": time.strftime("%Y-%m-%d"), "email": email, "scopes": str(r.get("scope", "")).split()})
    _save_meta(m)
    _cache.clear()
    return status()


def disconnect() -> None:
    tok = _json(TOKEN_KEY).get("refresh")
    if tok and not os.environ.get("GOOGLE_TEST_STORE"):
        try:
            _http("POST", REVOKE_URL, urllib.parse.urlencode({"token": tok}).encode(), {"Content-Type": "application/x-www-form-urlencoded"}, timeout=8)
        except GoogleError:
            pass
    _vault("delete", TOKEN_KEY)
    _cache.clear()
    _save_meta({k: v for k, v in meta().items() if k in ("client", "uris")})


_cache: dict = {}


def access_token() -> str:
    m = meta()
    if not m.get("connected"):
        raise NotConnected("Google n'est pas connecté (Osiris -> Connexions -> Google).")
    if _cache.get("exp", 0) > time.time() + 60:
        return _cache["access"]
    LOCK.parent.mkdir(parents=True, exist_ok=True)
    with open(LOCK, "w") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        t = _json(TOKEN_KEY)
        if t.get("exp", 0) <= time.time() + 60:
            c = _json(CLIENT_KEY)
            st, r = _token_call({"grant_type": "refresh_token", "refresh_token": t.get("refresh", ""), "client_id": c.get("id", ""), "client_secret": c.get("secret", "")})
            if r.get("error") == "invalid_grant":
                _save_meta({**meta(), "connected": False, "lost": True})
                raise NotConnected("Google a coupé l'accès : reconnecte-le dans Connexions. Si cela revient chaque semaine, l'application Google est restée « En test » : il faut la publier (page Audience).")
            if st >= 300 or not r.get("access_token"):
                raise GoogleError("Renouvellement impossible : " + str(r.get("error_description") or r.get("error") or st)[:200])
            t = {"access": r["access_token"], "refresh": r.get("refresh_token") or t["refresh"], "exp": int(time.time()) + int(r.get("expires_in", 3600))}
            _vault("set", TOKEN_KEY, json.dumps(t))
        _cache.update(t)
        return t["access"]


# ---------------------------------------------------------------- appels
def needs_accord(method: str, url: str, data) -> str | None:
    """Ce qui sort de chez lui ou ne se rattrape pas : la raison, ou None."""
    u = urllib.parse.unquote(url).lower()
    path = urllib.parse.urlsplit(u).path
    text = json.dumps(data, ensure_ascii=False).lower() if data is not None else ""
    if method == "GET":
        return None
    if method == "DELETE" or re.search(r"(:batchdelete|/batchdelete|[:/]clear|:batchclear|/trash|:deletecontact|:batchdeletecontacts|emptytrash)$", path):
        return "supprimer"
    if '"trashed": true' in text:
        return "supprimer"
    if "gmail" in u and path.endswith("/send"):
        return "envoyer un e-mail"
    if "/permissions" in path:
        return "partager un fichier"
    if "/settings/" in path or path.endswith("/acl") or "/acl/" in path:
        return "changer un réglage ou un partage"
    if "/calendars/" in path and ('"attendees"' in text or "sendupdates=all" in u or "sendupdates=externalonly" in u):
        return "inviter quelqu'un"
    if "/batch" in path and not path.endswith((":batchupdate", ":batchget", "/batchmodify")):
        return "un lot d'actions"
    return None


def request(method: str, url: str, data=None, *, accord: bool = False, raw: bytes | None = None, ctype: str = "application/json"):
    """Un appel à une API Google. Rend du JSON (dict) ou des octets."""
    method = method.upper()
    parts = urllib.parse.urlsplit(url)
    host = parts.hostname or ""
    if parts.scheme != "https" or not host.endswith(".googleapis.com") or parts.username or parts.port:
        raise GoogleError("Seules les adresses https://….googleapis.com sont permises.")
    why = needs_accord(method, url, data)
    if why and not accord:
        raise NeedsAccord(f"Demande d'abord son accord à l’utilisateur ({why}), puis relance avec --accord.")
    body = raw if raw is not None else json.dumps(data).encode() if data is not None else None
    headers = {"Authorization": "Bearer " + access_token(), "Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = ctype
    st, out, kind = _http(method, url, body, headers)
    if st >= 300:
        try:
            msg = json.loads(out)["error"]["message"]
        except (ValueError, KeyError, TypeError):
            msg = out[:200].decode(errors="replace")
        if "has not been used" in msg or "is disabled" in msg:
            msg = "ce service n'est pas activé dans ton projet Google (étape 2 de la connexion). " + msg
        raise GoogleError(f"Google répond {st} : {msg[:400]}")
    if "json" in kind:
        return json.loads(out or b"{}")
    return out


def get(url: str, **params):
    q = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None}, doseq=True)
    return request("GET", url + ("?" + q if q else ""))
