// Connexions d'Iris : tout ce qui lui donne du contexte (Daylist, second cerveau, mail, réunions, mémoires),
// branché ou à brancher, sur une seule page sobre façon Things. Données : api.py (catalogue de contexte_lib).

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
.icx .sw{all:unset;cursor:pointer;width:34px;height:20px;border-radius:999px;background:var(--muted);position:relative;transition:background .2s}
.icx .sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform .2s}
.icx .sw.on{background:#30a46c}.icx .sw.on::after{transform:translateX(14px)}
.icx .liens{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 18px;margin-top:40px;font-size:12.5px}
.icx .liens button{all:unset;cursor:pointer;color:var(--muted-foreground);padding:4px 0}.icx .liens button:hover{color:var(--foreground)}
.icx .err{color:#e5484d;font-size:13px;margin:10px}
.icx .tabs{display:flex;justify-content:center;margin:0 0 18px}
.icx .tabs div{display:inline-flex;gap:2px;padding:2px;border-radius:9px;background:var(--fill-1,var(--muted))}
.icx .tabs button{all:unset;cursor:pointer;font-size:13px;font-weight:500;padding:4px 12px;border-radius:7px;color:var(--muted-foreground)}
.icx .tabs button.on{background:var(--background);color:var(--foreground);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.icx .tabs .n{font-weight:400;margin-left:5px;opacity:.8}
.icx .note{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:10px;width:100%;padding:7px 10px;border-radius:8px}
.icx .note:hover{background:color-mix(in oklab,var(--muted) 55%,transparent)}
.icx .note svg{width:16px;height:16px;color:var(--muted-foreground);flex:none}
.icx .note .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.icx .note .d{font-size:12px;color:var(--muted-foreground)}
.icx .find{box-sizing:border-box;width:100%;font:inherit;font-size:14px;padding:8px 12px;border-radius:9px;border:1px solid var(--border);background:var(--background);color:var(--foreground);outline:none}
.icx .find:focus{border-color:var(--primary)}
.icx .row.min{padding:7px 10px}
.icx .mono{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;flex:none;font-size:12px;font-weight:700;background:var(--muted);color:var(--foreground)}
.icx .fam{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:8px;flex:1;min-width:0;font-weight:600}
.icx .fam span{font-weight:400;color:var(--muted-foreground);font-size:12.5px}
.icx .chev{font-style:normal;width:12px;text-align:center;color:var(--muted-foreground);transition:transform .15s}.icx .chev.on{transform:rotate(90deg)}
.icx .del{all:unset;cursor:pointer;flex:none;width:26px;height:26px;border-radius:8px;text-align:center;line-height:25px;font-size:17px;color:var(--muted-foreground);opacity:.55}
.icx .del:hover,.icx .del:focus-visible{opacity:1;background:var(--muted);color:var(--destructive,#d33)}
.icx .skt{flex:1;min-width:0}
.icx .sk{display:flex;align-items:center;gap:8px;padding:5px 10px 5px 30px;cursor:pointer;border-radius:8px}
.icx .sk:hover{background:color-mix(in oklab,var(--muted) 55%,transparent)}
.icx .sk b{font-weight:500}.icx .skt div{color:var(--muted-foreground);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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

const STATE = { on: "Branché", offline: "Hors ligne", off: "À brancher", soon: "Bientôt", paused: "En pause" };

export function mount(el, ctx) {
  const style = document.createElement("style");
  style.textContent = CSS;
  el.appendChild(style);
  const root = document.createElement("div");
  root.className = "icx";
  el.appendChild(root);
  let data = null, error = "", busy = false, notes = null;
  const TABS = [["main", "Connexions"], ["catalogue", "Catalogue"], ["skills", "Skills"], ["notes", "Notes"]];
  const asked = new URLSearchParams(location.search).get("tab");
  let tab = TABS.some(([t]) => t === asked) ? asked : "main";
  let cat = null, sk = null, find = "";
  const opened = new Set();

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
  const ic = (name) => ctx.icon(name);

  const load = async () => {
    try { [data, notes] = await Promise.all([ctx.api("connexions"), ctx.api("scope-notes", { query: { scope: "connexions" } })]); error = ""; } catch (e) { error = "Lecture impossible : " + (e && e.message ? e.message : e); }
    render();
  };
  const toggle = async (c) => {
    if (busy) return; busy = true;
    try { data = await ctx.api("toggle", { method: "POST", body: { id: c.id, on: !c.enabled } }); } catch (e) { error = String(e && e.message || e); }
    busy = false; render();
  };
  const connectDaylist = async () => {
    try {
      const r = await fetch("/api/ext/board/daylist/connect", { method: "POST", headers: { "Content-Type": "application/json", "X-Maxxing": "1" }, body: JSON.stringify({ origin: location.origin }) });
      const j = await r.json();
      if (j.url) location.href = j.url; else { error = j.message || "Connexion impossible."; render(); }
    } catch (e) { error = "Connexion impossible : " + (e && e.message ? e.message : e); render(); }
  };

  // ---------- Google : une fois le fichier de Google donné, un seul bouton ----------
  let guide = false;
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
    if (c.id === "google") {
      if (c.state === "on") act.push(h("button", { class: "btn ghost", type: "button", onclick: () => { if (confirm("Déconnecter Google d'Osiris ?")) google("disconnect"); } }, "Déconnecter"));
      else { if (c.client) act.push(h("button", { class: "btn ghost", type: "button", title: "Donner un autre fichier de clé", onclick: () => { guide = !guide; render(); } }, "Clé")); act.push(h("button", { class: "btn", type: "button", "aria-expanded": c.client ? null : String(guide), onclick: () => connectGoogle(c) }, "Connecter")); }
    } else if (c.id === "daylist" && c.state !== "on") act.push(h("button", { class: "btn", type: "button", onclick: connectDaylist }, "Connecter"));
    else if (c.link && c.state !== "on") act.push(h("button", { class: "btn", type: "button", onclick: () => ctx.navigate(c.link) }, "Brancher"));
    else if (c.open) act.push(h("button", { class: "btn", type: "button", onclick: () => ctx.navigate(c.open) }, "Ouvrir"));
    else if (c.link) act.push(h("button", { class: "btn ghost", type: "button", onclick: () => ctx.navigate(c.link) }, "Ouvrir"));
    if (c.toggle) act.push(h("button", { class: "sw" + (c.enabled ? " on" : ""), type: "button", role: "switch", "aria-checked": c.enabled ? "true" : "false", title: c.enabled ? "Osiris s'en sert : couper" : "Osiris ne s'en sert pas : rallumer", onclick: () => toggle(c) }));
    // une app connectée s'ouvre dans Iris, avec Iris à côté : toute la ligne est cliquable
    const go = c.state === "on" ? c.open || null : null;
    return h("div", { class: "row" + (go ? " go" : ""), "data-cx": c.id, onclick: go ? (e) => { if (!e.target.closest("button")) ctx.navigate(go); } : null },
      mark(c),
      h("div", { class: "txt" },
        h("div", { class: "nm" }, c.name, h("span", { class: "st " + c.state }, h("i"), STATE[c.state] || c.state)),
        h("div", { class: "ds" }, c.desc),
        c.detail ? h("div", { class: "dt" }, c.detail) : null),
      h("div", { class: "act" }, act));
  };

  const mark = (c) => {
    const n = h("span", { class: "ico", style: `background:${c.color}` + (c.icon === "google" ? ";box-shadow:inset 0 0 0 1px var(--border)" : "") });
    if (c.icon === "google") n.innerHTML = GOOGLE; else n.append(ic(c.icon));
    return n;
  };
  const day = (t) => { const d = new Date(t * 1000), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };
  const setTab = (t) => { tab = t; find = ""; const u = new URL(location.href); if (t !== "main") u.searchParams.set("tab", t); else u.searchParams.delete("tab"); history.replaceState(history.state, "", u.pathname + u.search); render(); loadTab(); };
  const loadTab = async () => {
    try {
      if (tab === "catalogue") { cat = (await ctx.api("catalogue")).items; render(); }
      if (tab === "skills") { sk = await ctx.api("skills"); render(); }
    } catch (e) { error = "Lecture impossible : " + (e && e.message ? e.message : e); render(); }
  };

  // ajouter un connecteur : le même geste que Réglages -> Outils MCP, puis sa connexion au compte se fait là-bas
  const add = async (c) => {
    if (busy) return; busy = true;
    try {
      const r = await fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json", "X-Maxxing": "1" }, body: JSON.stringify({ name: c.id, type: "http", url: c.url }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error((j.detail && j.detail.message) || j.message || r.status); }
      busy = false; ctx.navigate("/settings/mcp");
    } catch (e) { busy = false; error = "Ajout impossible : " + (e && e.message ? e.message : e); render(); }
  };
  const HOW = { clic: "Connexion en un clic", libre: "Sans compte", cle: "Demande une clé développeur", google: "Toute la suite Google se connecte en une fois" };
  const connector = (c) => h("div", { class: "row min", "data-mcp": c.id },
    h("span", { class: "mono" }, c.name[0].toUpperCase()),
    h("div", { class: "txt" }, h("div", { class: "nm" }, c.name), h("div", { class: "ds" }, HOW[c.mode])),
    h("div", { class: "act" }, c.mode === "google" ? h("button", { class: "btn ghost", type: "button", onclick: () => setTab("main") }, "Voir") : c.added
      ? h("button", { class: "btn ghost", type: "button", onclick: () => ctx.navigate("/settings/mcp") }, "Ajouté")
      : h("button", { class: "btn" + (c.mode === "cle" ? " ghost" : ""), type: "button", onclick: () => add(c) }, "Ajouter")));

  const renderCatalogue = () => {
    const list = h("div");
    const fill = () => {
      list.replaceChildren();
      const q = find.trim().toLowerCase();
      let group = "";
      for (const c of cat || []) {
        if (q && !(c.name + " " + c.group).toLowerCase().includes(q)) continue;
        if (c.group !== group) list.append(h("div", { class: "grp" }, (group = c.group)));
        list.append(connector(c));
      }
      if (cat && !list.childNodes.length) list.append(h("p", { class: "sub" }, "Rien à ce nom. Un autre connecteur s'ajoute dans Outils MCP, avec son adresse."));
    };
    root.append(h("input", { class: "find", type: "search", placeholder: "Chercher un connecteur…", "aria-label": "Chercher un connecteur", value: find, oninput: (e) => { find = e.target.value; fill(); } }), list);
    fill();
    root.append(h("nav", { class: "liens" }, h("button", { type: "button", onclick: () => ctx.navigate("/settings/mcp") }, "Ajouter par son adresse (Outils MCP)")));
  };

  const flip = async (f) => {
    if (busy) return; busy = true;
    try { sk = await ctx.api("skills", { method: "POST", body: { family: f.id, on: !f.on } }); } catch (e) { error = String(e && e.message || e); }
    busy = false; render();
  };
  const drop = async (body, question) => {
    if (busy || !confirm(question)) return; busy = true;
    try { const r = await ctx.api("skills/supprimer", { method: "POST", body }); if (r.error) error = r.message; else sk = r; } catch (e) { error = String(e && e.message || e); }
    busy = false; render();
  };
  const cross = (label, body, question) => h("button", { class: "del", type: "button", title: label, "aria-label": label, onclick: (e) => { e.stopPropagation(); drop(body, question); } }, "×");
  const skillLine = (s, mayDrop) => h("div", { class: "sk", onclick: () => ctx.openFile(s.path, [s.path]) }, h("div", { class: "skt" }, h("b", null, s.name), h("div", { title: s.desc }, s.desc)),
    mayDrop ? cross("Supprimer " + s.name, { skill: s.path }, "Supprimer le skill « " + s.name + " » ?") : null);
  const family = (id, name, skills, f) => {
    const isOpen = opened.has(id) || (!!find.trim() && skills.length > 0);
    return [h("div", { class: "row min" },
      h("button", { class: "fam", type: "button", "aria-expanded": String(isOpen), onclick: () => { if (opened.has(id)) opened.delete(id); else opened.add(id); render(); } }, h("i", { class: "chev" + (isOpen ? " on" : "") }, "›"), name, h("span", null, skills.length)),
      f ? cross("Supprimer la catégorie " + name, { family: f.id }, "Supprimer la catégorie « " + name + " » et ses " + f.skills.length + " skills ?") : null,
      f ? h("button", { class: "sw" + (f.on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(f.on), title: f.on ? "Osiris s'en sert : couper" : "Coupée : rallumer", onclick: () => flip(f) }) : null),
      isOpen ? skills.map((s) => skillLine(s, id !== "base")) : null];
  };
  const renderSkills = () => {
    const list = h("div");
    const fill = () => {
      list.replaceChildren();
      if (!sk) return;
      const q = find.trim().toLowerCase();
      const keep = (xs) => (q ? xs.filter((s) => (s.name + " " + s.desc).toLowerCase().includes(q)) : xs);
      const put = (id, name, xs, f) => { const k = keep(xs); if (!q || k.length) list.append(...family(id, name, k, f).flat().filter(Boolean)); };
      put("mine", "Les tiens", sk.mine);
      put("base", "Ceux du harnais", sk.base);
      list.append(h("div", { class: "grp" }, "Familles de Claude desktop"));
      for (const f of sk.families) put(f.id, f.id, f.skills, f);
    };
    root.append(h("p", { class: "sub" }, "Un skill est un mode d'emploi qu'Osiris ouvre quand la demande s'y prête. Garde peu : supprime ce qui ne te sert pas. Il te manque un savoir-faire ? Demande-le, Osiris cherche sur GitHub et t'en écrit un à ta mesure."),
      h("input", { class: "find", type: "search", placeholder: "Chercher un skill…", "aria-label": "Chercher un skill", value: find, oninput: (e) => { find = e.target.value; fill(); } }), list);
    fill();
  };

  const render = () => {
    root.replaceChildren();
    const nNotes = notes ? notes.total : 0;
    root.append(h("div", { class: "tabs" }, h("div", { role: "tablist" }, TABS.map(([t, label]) =>
      h("button", { type: "button", class: tab === t ? "on" : "", "data-tab": t, onclick: () => setTab(t) }, label, t === "notes" && nNotes ? h("span", { class: "n" }, nNotes) : null)))));
    if (error) root.append(h("div", { class: "err" }, error));
    if (tab === "notes") {
      if (!notes) return;
      const all = notes.groups.flatMap((g) => g.items.map((n) => n.path));
      for (const g of notes.groups) root.append(h("div", { class: "grp" }, g.title), ...g.items.map((n) =>
        h("button", { class: "note", type: "button", onclick: () => ctx.openFile(n.path, all) }, ic("file-text"), h("span", { class: "t" }, n.name), h("span", { class: "d" }, day(n.mtime)))));
      return;
    }
    if (tab === "catalogue") return renderCatalogue();
    if (tab === "skills") return renderSkills();
    root.append(h("p", { class: "sub" }, "Plus Osiris est branchée, mieux elle te connaît. Ce qui est branché nourrit ton Contexte et tes projets."));
    if (!data) return;
    const groups = [];
    for (const c of data.connexions.filter((x) => x.id !== "mcp")) { let g = groups.find((x) => x.name === c.group); if (!g) groups.push(g = { name: c.group, items: [] }); g.items.push(c); }
    for (const g of groups) root.append(h("div", { class: "grp" }, g.name), ...g.items.flatMap((c) => (c.id === "google" && guide && c.state !== "on" ? [row(c), googleGuide()] : [row(c)])));
    const link = (name, desc, icon, color, to, label = "Ouvrir") => h("div", { class: "row go", onclick: () => ctx.navigate(to) },
      h("span", { class: "ico", style: `background:${color}` }, ic(icon)),
      h("div", { class: "txt" }, h("div", { class: "nm" }, name), h("div", { class: "ds" }, desc)),
      h("div", { class: "act" }, h("button", { class: "btn ghost", type: "button", onclick: (e) => { e.stopPropagation(); ctx.navigate(to); } }, label)));
    root.append(h("div", { class: "grp" }, "Ton Mac et le web"),
      link("Navigateur", "Osiris ouvre des sites, se connecte et remplit des formulaires ; tu regardes et tu reprends la main.", "globe", "#0090ff", "/settings/browser"),
      link("Ton Mac (Harness Link)", "Écran, Chrome, terminal et applications du Mac : Blender, Affinity, fichiers.", "monitor", "#64748b", "/settings/devices"));
    root.append(h("div", { class: "grp" }, "Tes accès"),
      link("Outils MCP", "Les connecteurs ajoutés et leur connexion à tes comptes.", "plug", "#30a46c", "/settings/mcp"),
      h("div", { class: "row go", onclick: () => setTab("skills") }, h("span", { class: "ico", style: "background:#8e4ec6" }, ic("sparkles")), h("div", { class: "txt" }, h("div", { class: "nm" }, "Skills"), h("div", { class: "ds" }, "Les modes d'emploi d'Osiris, à toi et par famille.")), h("div", { class: "act" }, h("button", { class: "btn ghost", type: "button", onclick: (e) => { e.stopPropagation(); setTab("skills"); } }, "Ouvrir"))),
      link("Clés", "Mots de passe et jetons, dans le coffre : Osiris s'en sert sans les afficher.", "key-round", "#f5a524", "/settings/keys"),
      link("Webhooks", "Une adresse que d'autres services appellent.", "webhook", "#e5484d", "/settings/webhooks"),
      link("Telegram", "Parler à Osiris depuis le téléphone.", "send", "#0090ff", "/settings/telegram"));
  };

  render();
  const qs = new URLSearchParams(location.search);
  if (qs.get("state") && (qs.get("code") || qs.get("error"))) {   // retour de la page de Google
    history.replaceState(null, "", location.pathname);
    if (qs.get("code")) google("finish", { code: qs.get("code"), state: qs.get("state") }).then(() => { const e = error; load().then(() => { if (e) { error = e; render(); } }); });
    else load().then(() => { error = "Connexion à Google refusée."; render(); });
  } else load();
  loadTab();
  const timer = setInterval(() => { if (!guide && !error) load(); }, 30000);
  return () => clearInterval(timer);
}
