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
.icx .sk{display:block;padding:5px 10px 5px 30px;cursor:pointer;border-radius:8px}
.icx .sk:hover{background:color-mix(in oklab,var(--muted) 55%,transparent)}
.icx .sk b{font-weight:500}.icx .sk div{color:var(--muted-foreground);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`;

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

  const row = (c) => {
    const act = [];
    if (c.id === "daylist" && c.state !== "on") act.push(h("button", { class: "btn", type: "button", onclick: connectDaylist }, "Connecter"));
    else if (c.link && c.state !== "on") act.push(h("button", { class: "btn", type: "button", onclick: () => ctx.navigate(c.link) }, "Brancher"));
    else if (c.open) act.push(h("button", { class: "btn", type: "button", onclick: () => ctx.navigate(c.open) }, "Ouvrir"));
    else if (c.link) act.push(h("button", { class: "btn ghost", type: "button", onclick: () => ctx.navigate(c.link) }, "Ouvrir"));
    if (c.toggle) act.push(h("button", { class: "sw" + (c.enabled ? " on" : ""), type: "button", role: "switch", "aria-checked": c.enabled ? "true" : "false", title: c.enabled ? "Osiris s'en sert : couper" : "Osiris ne s'en sert pas : rallumer", onclick: () => toggle(c) }));
    // une app connectée s'ouvre dans Iris, avec Iris à côté : toute la ligne est cliquable
    const go = c.state === "on" ? c.open || null : null;
    return h("div", { class: "row" + (go ? " go" : ""), "data-cx": c.id, onclick: go ? (e) => { if (!e.target.closest("button")) ctx.navigate(go); } : null },
      h("span", { class: "ico", style: `background:${c.color}` }, ic(c.icon)),
      h("div", { class: "txt" },
        h("div", { class: "nm" }, c.name, h("span", { class: "st " + c.state }, h("i"), STATE[c.state] || c.state)),
        h("div", { class: "ds" }, c.desc),
        c.detail ? h("div", { class: "dt" }, c.detail) : null),
      h("div", { class: "act" }, act));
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
  const HOW = { clic: "Connexion en un clic", libre: "Sans compte", cle: "Demande une clé développeur" };
  const connector = (c) => h("div", { class: "row min", "data-mcp": c.id },
    h("span", { class: "mono" }, c.name[0].toUpperCase()),
    h("div", { class: "txt" }, h("div", { class: "nm" }, c.name), h("div", { class: "ds" }, HOW[c.mode])),
    h("div", { class: "act" }, c.added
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
  const skillLine = (s) => h("div", { class: "sk", onclick: () => ctx.openFile(s.path, [s.path]) }, h("b", null, s.name), h("div", { title: s.desc }, s.desc));
  const family = (id, name, skills, f) => {
    const isOpen = opened.has(id) || (!!find.trim() && skills.length > 0);
    return [h("div", { class: "row min" },
      h("button", { class: "fam", type: "button", "aria-expanded": String(isOpen), onclick: () => { if (opened.has(id)) opened.delete(id); else opened.add(id); render(); } }, h("i", { class: "chev" + (isOpen ? " on" : "") }, "›"), name, h("span", null, skills.length)),
      f ? h("button", { class: "sw" + (f.on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(f.on), title: f.on ? "Osiris s'en sert : couper" : "Coupée : rallumer", onclick: () => flip(f) }) : null),
      isOpen ? skills.map(skillLine) : null];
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
    root.append(h("p", { class: "sub" }, "Un skill est un mode d'emploi qu'Osiris ouvre quand la demande s'y prête. Couper une famille allège chaque message."),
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
    for (const g of groups) root.append(h("div", { class: "grp" }, g.name), ...g.items.map(row));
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
  load();
  loadTab();
  const timer = setInterval(load, 30000);
  return () => clearInterval(timer);
}
