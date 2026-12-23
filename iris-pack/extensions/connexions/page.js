// Google, en une connexion (Drive, Docs, Sheets, Agenda, Gmail, Contacts, Tâches). On y arrive par Réglages → Outils MCP ;
// Google revient aussi sur cette adresse après l'accord. Moteur : google_lib.py, routes google/* d'api.py.

const CSS = `
.icx{max-width:720px;margin:0 auto;padding:8px 4px 48px;font-size:14px}
.icx h1{font-size:26px;font-weight:700;letter-spacing:-.01em;margin:6px 0 4px;display:flex;align-items:center;gap:10px}
.icx .sub{color:var(--muted-foreground);margin:0 0 22px;font-size:13.5px}
.icx .grp{font-size:12px;font-weight:600;color:var(--muted-foreground);margin:22px 0 6px;padding:0 10px}
.icx .row{display:flex;align-items:center;gap:12px;padding:10px;border-radius:10px}
.icx .row.go{cursor:pointer}
.icx .row:hover{background:color-mix(in oklab,var(--muted) 55%,transparent)}
.icx .ico{width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:none;color:#fff}
.icx .ico svg{width:16px;height:16px}
.icx .txt{flex:1;min-width:0}
.icx .nm{font-weight:600;display:flex;align-items:center;gap:8px}
.icx .ds{color:var(--muted-foreground);font-size:12.5px;line-height:1.4;margin-top:1px}
.icx .dt{color:var(--muted-foreground);font-size:12px;margin-top:2px;opacity:.85}
.icx .st{font-size:12px;font-weight:500;display:inline-flex;align-items:center;gap:5px;color:var(--muted-foreground)}
.icx .st i{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}
.icx .st.on{color:#30a46c}.icx .st.offline{color:#f5a524}
.icx .act{flex:none;display:flex;align-items:center;gap:8px}
.icx .btn{all:unset;cursor:pointer;font-size:12.5px;font-weight:600;padding:5px 11px;border-radius:7px;background:var(--primary);color:var(--primary-foreground)}
.icx .btn.ghost{background:transparent;color:var(--foreground);border:1px solid var(--border)}
.icx .btn:hover{filter:brightness(1.07)}
.icx .err{color:#e5484d;font-size:13px;margin:10px}
.icx .guide{margin:2px 10px 12px 52px;padding:14px 16px 16px;border:1px solid var(--border);border-radius:12px;font-size:13px;line-height:1.5}
.icx .guide ol{margin:10px 0 0;padding:0;list-style:none;counter-reset:n}
.icx .guide li{counter-increment:n;position:relative;padding:0 0 14px 30px}
.icx .guide li::before{content:counter(n);position:absolute;left:0;top:0;width:20px;height:20px;border-radius:6px;background:var(--muted);display:grid;place-items:center;font-size:11.5px;font-weight:700}
.icx .guide li div{color:var(--muted-foreground)}
.icx .guide li:last-child{padding-bottom:0}
.icx .guide a{color:var(--primary);font-weight:600;text-decoration:none}.icx .guide a:hover{text-decoration:underline}
.icx .guide .adr{display:flex;gap:8px;align-items:center;margin:6px 0 2px}
.icx .guide code{font-size:12px;padding:5px 8px;border-radius:7px;background:var(--muted);color:var(--foreground);overflow-wrap:anywhere;min-width:0}
.icx .guide .btn{flex:none;display:inline-block}
.icx .drop{display:block;box-sizing:border-box;width:100%;margin-top:8px;padding:16px;border:1.5px dashed var(--border);border-radius:10px;text-align:center;cursor:pointer;color:var(--muted-foreground)}
.icx .drop:hover,.icx .drop.over{border-color:var(--primary);color:var(--foreground)}
.icx .drop input{position:absolute;width:1px;height:1px;opacity:0}
@media (max-width:600px){.icx .guide{margin-left:0;margin-right:0}}
`;

const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.1z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.9-12.3-9.1H4.3v5.7A22 22 0 0 0 24 46z"/><path fill="#FBBC05" d="M11.7 28.1a13.2 13.2 0 0 1 0-8.4V14H4.3a22 22 0 0 0 0 19.8z"/><path fill="#EA4335" d="M24 10.7c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3A22 22 0 0 0 4.3 14l7.4 5.7c1.8-5.2 6.6-9 12.3-9z"/></svg>';
const CLOUD = "https://console.cloud.google.com/";
const APIS = ["drive", "docs", "sheets", "slides", "calendar-json", "gmail", "people", "tasks"].map((a) => a + ".googleapis.com").join(",");

export function mount(el, ctx) {
  const style = document.createElement("style");
  style.textContent = CSS;
  el.appendChild(style);
  const root = document.createElement("div");
  root.className = "icx";
  el.appendChild(root);
  let data = null, error = "", busy = false, guide = false;

  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return n;
  };

  const load = async () => {
    try { data = await ctx.api("connexions"); error = ""; } catch (e) { error = "Lecture impossible : " + (e && e.message ? e.message : e); }
    render();
  };
  const google = async (path, body) => {
    if (busy) return null; busy = true; error = "";
    let r = null;
    try { r = await ctx.api("google/" + path, { method: "POST", body: body || {} }); if (r.error) { error = r.message; r = null; } else if (r.connexions) data = r; } catch (e) { error = String(e && e.message || e); }
    busy = false; render(); return r;
  };
  const connectGoogle = async (c) => {
    if (!c.client) { guide = !guide; return render(); }
    const r = await google("connect", { origin: location.origin }); if (r && r.url) location.href = r.url;
  };
  const giveFile = async (file) => {
    if (!file) return;
    const r = await google("client", { json: await file.text() });
    if (r) { guide = false; connectGoogle({ client: true }); }
  };
  const googleGuide = () => {
    const back = location.origin + "/x/connexions", out = (href, t) => h("a", { href, target: "_blank", rel: "noreferrer" }, t + " ↗");
    const copy = h("button", { class: "btn ghost", type: "button", onclick: () => navigator.clipboard.writeText(back).then(() => { copy.textContent = "Copié"; }) }, "Copier");
    const input = h("input", { type: "file", accept: ".json,application/json", onchange: (e) => giveFile(e.target.files[0]) });
    const drop = h("label", { class: "drop", ondragover: (e) => { e.preventDefault(); drop.classList.add("over"); }, ondragleave: () => drop.classList.remove("over"), ondrop: (e) => { e.preventDefault(); drop.classList.remove("over"); giveFile(e.dataTransfer.files[0]); } }, input, "Dépose ici le fichier « client_secret….json », ou clique pour le choisir");
    const step = (title, ...rest) => h("li", null, h("b", null, title), h("div", null, ...rest));
    return h("div", { class: "guide", id: "google-guide" },
      h("div", null, "À faire une seule fois, sur ordinateur, avec le compte Google à brancher. Google demande que tu crées ta propre clé : personne d'autre n'a accès à tes données."),
      h("ol", null,
        step("Crée un projet", out(CLOUD + "projectcreate", "Ouvrir Google Cloud"), ". Nom : Osiris. C'est gratuit, sans carte bancaire."),
        step("Allume les services", out(CLOUD + "flows/enableapi?apiid=" + APIS, "Activer Drive, Agenda, Gmail et les autres"), ". Vérifie que le projet Osiris est choisi, puis Suivant et Activer."),
        step("Déclare l'application", out(CLOUD + "auth/overview", "Ouvrir Google Auth Platform"), " puis Commencer. Nom : Osiris, ton e-mail, audience « Externe ». Ensuite, page ", out(CLOUD + "auth/audience", "Audience"), " : « Publier l'application ». Sinon Google coupe la connexion au bout de 7 jours."),
        step("Crée la clé", out(CLOUD + "auth/clients", "Ouvrir Clients"), " puis Créer un client, type « Application Web ». Dans « URI de redirection autorisés », colle :", h("div", { class: "adr" }, h("code", null, back), copy), "Puis Créer, et Télécharger le JSON (possible seulement à ce moment-là)."),
        step("Donne le fichier à Osiris", "Il va dans le coffre de clés, puis la page de Google s'ouvre. Elle dira « Google n'a pas validé cette application » : c'est la tienne. Clique sur Paramètres avancés, Accéder à Osiris, et coche toutes les cases.", drop)));
  };

  const row = (c) => {
    const act = [];
    if (c.state === "on") act.push(h("button", { class: "btn ghost", type: "button", onclick: () => { if (confirm("Déconnecter Google d'Osiris ?")) google("disconnect"); } }, "Déconnecter"));
    else { if (c.client) act.push(h("button", { class: "btn ghost", type: "button", title: "Donner un autre fichier de clé", onclick: () => { guide = !guide; render(); } }, "Clé")); act.push(h("button", { class: "btn", type: "button", "aria-expanded": c.client ? null : String(guide), onclick: () => connectGoogle(c) }, "Connecter")); }
    const mark = h("span", { class: "ico", style: "background:#fff;box-shadow:inset 0 0 0 1px var(--border)" });
    mark.innerHTML = GOOGLE;
    return h("div", { class: "row", "data-cx": c.id }, mark,
      h("div", { class: "txt" }, h("div", { class: "nm" }, c.name, h("span", { class: "st " + c.state }, h("i"), c.state === "on" ? "Branché" : "À brancher")),
        h("div", { class: "ds" }, c.desc), c.detail ? h("div", { class: "dt" }, c.detail) : null),
      h("div", { class: "act" }, act));
  };

  const render = () => {
    root.replaceChildren();
    if (error) root.append(h("div", { class: "err" }, error));
    const c = data && data.connexions.find((x) => x.id === "google");
    if (c) { root.append(row(c)); if (guide && c.state !== "on") root.append(googleGuide()); }
    root.append(h("p", { class: "sub" }, h("button", { class: "btn ghost", type: "button", onclick: () => ctx.navigate("/settings/mcp") }, "Retour aux outils MCP")));
  };

  render();
  const qs = new URLSearchParams(location.search);
  if (qs.get("state") && (qs.get("code") || qs.get("error"))) {   // retour de la page de Google
    history.replaceState(null, "", location.pathname);
    if (qs.get("code")) google("finish", { code: qs.get("code"), state: qs.get("state") }).then(() => { const e = error; load().then(() => { if (e) { error = e; render(); } }); });
    else load().then(() => { error = "Connexion à Google refusée."; render(); });
  } else load();
}
