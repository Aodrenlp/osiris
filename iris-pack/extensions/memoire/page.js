// Mémoire : retrouver une conversation, la reprendre, en fusionner plusieurs, emporter le tout. Une seule liste.
const CSS = `
.mem{max-width:720px;margin:0 auto;padding:4px 4px 120px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.mem p{margin:0;color:var(--muted-foreground);font-size:13.5px;line-height:1.55}
.mem h2{font-size:13px;font-weight:600;color:var(--primary);margin:14px 0 0}
.mem-top{display:flex;gap:8px;flex-wrap:wrap}.mem-top input{flex:1;min-width:180px}
.mem-list{list-style:none;margin:0;padding:0}
.mem-row{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid var(--border)}
.mem-row input{width:17px;height:17px;flex:none;accent-color:var(--primary)}
.mem-row span{flex:1;min-width:0;cursor:pointer}
.mem-row b{display:block;font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mem-row i{display:block;font-style:normal;font-size:12.5px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mem-bar{position:sticky;bottom:calc(10px + var(--safe-bottom,0px));display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;background:var(--card);border:1px solid var(--border);border-radius:14px;box-shadow:0 10px 30px -18px rgb(0 0 0/.35)}
.mem-bar input{flex:1;min-width:160px}
.mem-msg{font-size:13px;color:var(--primary)}
`;

export function mount(el, ctx) {
  let data = null, q = "", note = "", busy = false, shown = 60, alive = true;
  const picked = new Set();
  let title = "";

  const h = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n[k] = v;
      else if (v !== false && v != null) n[k] = v;
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  };
  const style = h("style", { textContent: CSS });
  const root = h("div", { class: "mem" });
  el.append(style, root);

  const call = async (path, body) => {
    busy = true; note = ""; draw();
    try {
      const r = await ctx.api(path, { method: "POST", body: body || {} });
      if (r.error) { note = r.message; return null; }
      return r;
    } catch (e) { note = String((e && e.message) || e); return null; }
    finally { busy = false; if (alive) draw(); }
  };

  const load = async () => {
    try { data = await ctx.api("etat"); } catch (e) { note = "Lecture impossible : " + ((e && e.message) || e); }
    if (alive) draw();
  };

  const resume = async (file) => { const r = await call("reprendre", { file }); if (r) ctx.navigate(`/sessions/${r.session}`); };
  const fuse = async () => {
    const r = await call("fusionner", { files: [...picked], title });
    if (r) ctx.navigate(`/sessions/${r.session}`);
  };

  const row = (c, pickable = true) => h("li", { class: "mem-row" },
    pickable && h("input", { type: "checkbox", checked: picked.has(c.file), ariaLabel: "Choisir " + c.title, onchange: (e) => { e.target.checked ? picked.add(c.file) : picked.delete(c.file); draw(); } }),
    h("span", { title: "Lire", onclick: () => ctx.openFile(data.root + "/" + c.file) },
      h("b", {}, c.title),
      h("i", {}, [c.date, c.path ? c.path.replace(/^projects\//, "").replace(/\/topics\//, " / ") : "", c.source && c.source !== "osiris" ? c.source : ""].filter(Boolean).join(" · "))),
    h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", disabled: busy, onclick: () => resume(c.file) }, "Reprendre"));

  function results() {
    const needle = q.trim().toLowerCase();
    const list = data.conversations.filter((c) => !needle || (c.title + " " + c.path + " " + c.source).toLowerCase().includes(needle));
    return [
      list.length ? h("ul", { class: "mem-list" }, list.slice(0, shown).map((c) => row(c))) : h("p", {}, needle ? "Rien ne correspond." : "Aucune conversation pour le moment."),
      list.length > shown && h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", onclick: () => { shown += 100; draw(); } }, `Voir plus (${list.length - shown})`),
    ];
  }

  function draw() {
    if (!data) { root.replaceChildren(h("p", {}, note || "Je range la mémoire…")); return; }
    const zone = h("div", {}, results());
    root.replaceChildren(...[
      h("p", {}, "Chaque conversation est un fichier Markdown, à côté de son projet. Reprends un fil, ou coche-en plusieurs pour n'en faire qu'un seul contexte."),
      !data.backup && h("p", {}, "La sauvegarde n'est pas réglée : sans elle, un nouveau serveur repart de zéro. ",
        h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", onclick: () => ctx.navigate("/settings/backup") }, "La régler")),
      h("div", { class: "mem-top" },
        h("input", { class: "ui-input", type: "search", placeholder: "Chercher une conversation", value: q, oninput: (e) => { q = e.target.value; shown = 60; zone.replaceChildren(...results().filter(Boolean)); } }),
        h("button", { class: "ui-btn ui-ghost", type: "button", onclick: () => ctx.openFile(data.global) }, "Contexte global"),
        h("button", { class: "ui-btn ui-ghost", type: "button", disabled: busy, title: "Un zip de Markdown à poser dans ton coffre Obsidian", onclick: async () => { const r = await call("exporter"); if (r) ctx.openFile(r.file); } }, "Pour Obsidian")),
      note ? h("div", { class: "mem-msg" }, note) : "",
      h("h2", {}, "Sauvegarde"),
      h("p", {}, "À chaque compactage, l'IA propose ce qu'elle va noter. Avec ton accord, elle l'écrit puis garde une copie datée de tout, envoyée sur GitHub."),
      h("div", { class: "mem-top" },
        h("button", { class: "ui-btn ui-sm", type: "button", disabled: busy, onclick: async () => { const r = await call("sauver"); if (r) { await load(); note = (r.snapshot ? `Sauvegarde ${r.snapshot}. ` : "Rien de neuf. ") + (r.github ? "Envoyée sur GitHub." : "GitHub : pas envoyée. " + (r.error || "")); draw(); } } }, "Sauvegarder maintenant"),
        h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", onclick: () => ctx.navigate(`/files?path=${encodeURIComponent(data.saves)}`) }, "Les sauvegardes"),
        h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", onclick: () => ctx.openFile(data.protocol) }, "La règle")),
      data.fusions.length ? h("h2", {}, "Contextes fusionnés") : "",
      data.fusions.length ? h("ul", { class: "mem-list" }, data.fusions.map((f) => row({ ...f, path: "", source: "" }, false))) : "",
      h("h2", {}, "Conversations"),
      zone,
      h("h2", {}, "Venir de ChatGPT ou de Claude"),
      h("p", {}, "Demande ton export (réglages du compte), dépose le fichier .zip dans le dossier ci-dessous, puis importe."),
      h("div", { class: "mem-top" },
        h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", onclick: () => ctx.navigate(`/files?path=${encodeURIComponent(data.inbox)}`) }, "Ouvrir le dossier"),
        h("button", { class: "ui-btn ui-ghost ui-sm", type: "button", disabled: busy, onclick: async () => { const r = await call("importer"); if (r) { note = r.files ? `${r.imported} conversations importées.` + (r.errors.length ? " " + r.errors.join(" ") : "") : "Aucun fichier dans le dossier."; await load(); } } }, "Importer")),
      picked.size >= 2 ? h("div", { class: "mem-bar" },
        h("input", { class: "ui-input", placeholder: "Nom du contexte fusionné", value: title, oninput: (e) => { title = e.target.value; } }),
        h("button", { class: "ui-btn", type: "button", disabled: busy || picked.size > 8, onclick: fuse }, picked.size > 8 ? "8 au plus" : `Fusionner ${picked.size} conversations`)) : "",
    ].filter(Boolean));
  }

  draw(); load();
  return () => { alive = false; style.remove(); root.remove(); };
}
