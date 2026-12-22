// Contexte d'Iris, v7 : une conversation avec le robot, pas un tableau de bord. L'accueil tient sur un écran (ce qu'Iris
// dit de toi, une question, un champ pour lui répondre) ; le détail est derrière six lignes, une vue à la fois.
// Les données viennent d'api.py (inchangé). Trois origines, toujours même forme : rond = tu l'as dit, losange = test,
// carré = Iris déduit.

const CSS = `
.ctx{--v-pense:#2a5fb8;--v-tendance:#12998a;--v-iris:#d05a2e;--amb:#c9892e;--h1:#3963a1;--h2:#1c3c6b;--f1:#fff;--f2:#e4e9f1;--v:#13294d;--ey:#f4f1ea;--lf1:#58b575;--lf2:#2a7a47;--lfv:#e9f7ee;--s1:#ffc04a;--s2:#f2661c;--bgs:var(--background);
  position:relative;max-width:640px;margin:0 auto;padding:var(--safe-top,0px) 4px 96px;font-size:15px;line-height:1.55}
html.dark .ctx{--v-pense:#7fa8f0;--v-tendance:#4fd0c0;--v-iris:#f0956b;--h1:#6ad18a;--h2:#237a4a;--f1:#eff0e4;--f2:#d3d8c4;--v:#091a11;--ey:#d9f7c4;--lf1:#c9d66e;--lf2:#6a8a2a;--lfv:#f4f6dc;--s1:#ffd98a;--s2:#e9a23b}
.ctx *{min-width:0;box-sizing:border-box}
.ctx h1{font-size:26px;font-weight:700;letter-spacing:-.018em;margin:0;line-height:1.25}
.ctx h2{font-size:13px;font-weight:600;color:var(--primary);margin:34px 0 4px;padding-bottom:5px;border-bottom:1px solid var(--border)}
.ctx h3{font-size:15px;font-weight:600;margin:0}
.ctx-sous{font-size:13.5px;color:var(--muted-foreground);margin:2px 0 0}
.ctx-meta{font-size:12.5px;color:var(--muted-foreground);display:flex;gap:4px 10px;align-items:center;flex-wrap:wrap}
.ctx-err{color:#c2410c;font-size:13px;margin:8px 0 0}html.dark .ctx-err{color:#f0956b}
.ctx-src{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--muted-foreground);white-space:nowrap}.ctx-src svg{width:9px;height:9px;flex:none}
.ctx-lk{all:unset;cursor:pointer;font-size:13px;color:var(--muted-foreground);display:inline-flex;gap:5px;align-items:center;padding:3px 0}.ctx-lk:hover{color:var(--foreground)}.ctx-lk svg{width:14px;height:14px}
.ctx-lk.pri{color:var(--primary);font-weight:600}.ctx-lk:focus-visible,.ctx-ligne-n:focus-visible{outline:2px solid var(--primary);outline-offset:2px;border-radius:6px}

.ctx-accueil{display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:clamp(8px,4vh,44px)}
.ctx-robot{width:104px;height:92px;animation:cx-flotte 5s ease-in-out infinite}.ctx-robot svg{width:100%;height:100%;overflow:visible}
.ctx-robot .eyes{transform-origin:256px 269px;animation:cx-cligne 3.6s ease-in-out infinite}
.ctx-robot .lf{transform-origin:300px 126px;animation:cx-feuille 4s ease-in-out infinite}
.ctx-robot.pense{animation-duration:1.4s}.ctx-robot.pense .sp{transform-origin:392px 138px;animation:cx-tourne 1.6s linear infinite}
.ctx-dit{font-size:21px;line-height:1.45;font-weight:550;letter-spacing:-.012em;margin:22px 0 0;max-width:30ch;text-wrap:balance}
.ctx.anim .ctx-dit span{opacity:0;animation:cx-mot .5s ease forwards}
.ctx-sousdit{display:flex;gap:16px;justify-content:center;flex-wrap:wrap;margin-top:10px}
.ctx-question{margin:30px 0 0;max-width:42ch;font-size:15px}.ctx-question .ctx-sousdit{margin-top:4px}
.ctx-champ{display:flex;align-items:flex-end;gap:8px;width:100%;margin:26px 0 0;border:1px solid var(--border);border-radius:24px;padding:6px 6px 6px 18px;background:var(--card);transition:border-color .2s,box-shadow .2s}
.ctx-champ:focus-within{border-color:var(--primary);box-shadow:0 0 0 3px color-mix(in oklab,var(--primary) 14%,transparent)}
.ctx-champ textarea{flex:1;border:0;outline:0;background:none;color:inherit;font:inherit;line-height:1.5;resize:none;padding:6px 0;max-height:140px;field-sizing:content}
.ctx-champ button{all:unset;cursor:pointer;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:var(--primary);color:var(--primary-foreground);transition:opacity .2s,transform .15s}
.ctx-champ button:active{transform:scale(.92)}.ctx-champ button[disabled]{opacity:.3;cursor:default}.ctx-champ button svg{width:17px;height:17px}
.ctx-liste{width:100%;margin-top:36px;text-align:left}
.ctx-ligne-n{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:12px;width:100%;padding:9px 10px;border-radius:9px;transition:background .15s}
.ctx-ligne-n:hover{background:color-mix(in oklab,var(--muted) 70%,transparent)}.ctx-ligne-n:active{background:var(--muted)}
.ctx-ligne-n>svg{width:17px;height:17px;flex:none}.ctx-ligne-n b{font-weight:550;flex:1;text-align:left}.ctx-ligne-n i{font-style:normal;font-size:13px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

.ctx-tete{display:grid;justify-items:start;gap:6px;margin:6px 0 18px}
.ctx.anim .ctx-vue>*{animation:cx-monte .45s cubic-bezier(.22,1,.36,1) backwards}
.ctx.anim .ctx-vue>:nth-child(2){animation-delay:.05s}.ctx.anim .ctx-vue>:nth-child(3){animation-delay:.1s}.ctx.anim .ctx-vue>:nth-child(n+4){animation-delay:.15s}
.ctx ul{list-style:none;margin:0;padding:0}
.ctx-syn li{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--border)}.ctx-syn li:last-child{border:0}
.ctx-syn .f{display:flex;flex-direction:column;gap:4px;width:10px;padding-top:7px;flex:none}.ctx-syn .f svg{width:9px;height:9px}
.ctx-syn .k{display:block;font-size:12.5px;font-weight:600;color:var(--muted-foreground)}
.ctx-syn .avis{font-size:12.5px;color:var(--primary);margin-right:10px}
.ctx details{font-size:12.5px;color:var(--muted-foreground);margin-top:4px}.ctx summary{cursor:pointer;width:fit-content}.ctx summary:hover{color:var(--foreground)}
.ctx details p,.ctx-ap>div{margin:8px 0 0;overflow-wrap:anywhere}
.ctx-pts li{padding:9px 0}
.ctx-leg{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12.5px;color:var(--muted-foreground);margin:8px 0 0}.ctx-leg>span{display:inline-flex;align-items:center;gap:6px}.ctx-leg svg{width:9px;height:9px}
.ctx-liens{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px}
.ctx-lien{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--primary)}.ctx-lien svg{width:12px;height:12px}.ctx-lien em{font-style:normal}

.ctx-axe{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"g d" "p p" "e e" "l l";padding:14px 0 4px}
.ctx-axe .g{grid-area:g;font-size:14px;font-weight:550}.ctx-axe .d{grid-area:d;font-size:14px;font-weight:550;text-align:right}
.ctx-rail,.ctx-axe .pl{grid-area:p}.ctx-rail{position:relative;height:40px;margin:0 8px}
.ctx-rail::before{content:"";position:absolute;left:-8px;right:-8px;top:19px;height:2px;border-radius:2px;background:var(--muted)}
.ctx-rail .m{position:absolute;width:15px;height:15px;transform:translate(-50%,-50%);transition:left .7s cubic-bezier(.22,1,.36,1)}.ctx-rail .m svg{width:100%;height:100%;display:block}
.ctx.anim .ctx-rail .m{animation:cx-pop .5s cubic-bezier(.34,1.5,.64,1) .2s backwards}
.ctx-rail .seg{position:absolute;top:18px;height:4px;border-radius:4px;background:color-mix(in oklab,var(--amb) 55%,transparent)}
.ctx-axe .e{grid-area:e;font-size:12.5px;color:var(--muted-foreground);text-align:center}.ctx-axe .e b{font-weight:600;margin-right:6px;color:var(--foreground)}
.ctx-axe .l{grid-area:l;font-size:13.5px;margin-top:6px;color:var(--muted-foreground)}
.ctx-axe input[type=range]{width:100%;accent-color:var(--primary)}.ctx-axe input.vierge{opacity:.4}
.ctx-axe input[type=text]{width:100%;font:inherit;font-size:13px;border:0;border-bottom:1px solid var(--border);background:none;color:inherit;outline:0;padding:3px 0}

.ctx-bars{display:grid;gap:9px;margin-top:14px}
.ctx-bar{display:grid;grid-template-columns:minmax(0,9.5em) minmax(0,1fr) 2.6em;gap:12px;align-items:center;font-size:13.5px;color:var(--muted-foreground)}
.ctx-bar>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctx-bar>b{font-weight:500;text-align:right;font-variant-numeric:tabular-nums}
.ctx-bar .t{position:relative;height:6px;border-radius:6px;background:var(--muted)}
.ctx-bar .t i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:color-mix(in oklab,var(--primary) 32%,transparent);transform-origin:left}
.ctx-bar .t u{position:absolute;top:-3px;width:2px;height:12px;background:var(--muted-foreground);opacity:.6}
.ctx-bar.fort{color:var(--foreground)}.ctx-bar.fort .t i{background:var(--primary)}
.ctx-bar.duo{grid-template-columns:1.6em minmax(0,1fr) 1.6em;text-align:center;font-weight:400}.ctx-bar.duo .on{color:var(--foreground);font-weight:700}
.ctx-bar.duo .t::after{content:"";position:absolute;left:50%;top:-3px;width:1px;height:12px;background:var(--border)}
.ctx.anim .ctx-bar .t i{animation:cx-pousse .8s cubic-bezier(.22,1,.36,1) backwards}
.ctx-grand{font-size:30px;font-weight:700;letter-spacing:.02em;line-height:1.2;margin-top:12px}
.ctx-grand i{font-style:normal;display:inline-block}.ctx.anim .ctx-grand i{animation:cx-pop .5s cubic-bezier(.34,1.5,.64,1) backwards}
.ctx-grand small{font-size:13px;font-weight:400;letter-spacing:0;color:var(--muted-foreground);margin-left:10px}
.ctx-dates{display:flex;gap:14px;flex-wrap:wrap;margin-top:8px}.ctx-dates .on{color:var(--primary);font-weight:600}

.ctx-mois{font-size:12.5px;font-weight:600;color:var(--muted-foreground);margin:18px 0 4px}
.ctx-ev{display:grid;grid-template-columns:4.2em 12px minmax(0,1fr);gap:10px;align-items:baseline;padding:5px 0;font-size:14px}.ctx-ev .j{font-size:12.5px;color:var(--muted-foreground)}.ctx-ev svg{width:10px;height:10px}.ctx-ev .r{font-size:13px;color:var(--muted-foreground)}
.ctx-chiffres{display:flex;gap:28px;flex-wrap:wrap;margin:14px 0}.ctx-chiffres b{display:block;font-size:24px;font-weight:700;line-height:1.2}.ctx-chiffres b{color:var(--foreground)}.ctx-chiffres div{font-size:12.5px;color:var(--muted-foreground)}
.ctx-graphe svg{width:100%;height:auto;color:var(--muted-foreground)}

.ctx-f{display:flex;gap:12px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--border)}.ctx-f>svg{width:16px;height:16px;margin-top:4px;flex:none;color:var(--muted-foreground)}.ctx-f>div:nth-child(2){flex:1}
.ctx-f .n{all:unset;cursor:pointer;font-weight:550;overflow-wrap:anywhere}.ctx-f .n:hover{color:var(--primary)}.ctx-f .q,.ctx-f .d{font-size:12.5px;color:var(--muted-foreground)}.ctx-f small{font-size:inherit}
.ctx-acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ctx-jeu{background:none;padding:8px 0}
.ctx-btn{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--border);background:var(--card);color:var(--foreground);font:inherit;font-size:13px;font-weight:500;padding:7px 12px;border-radius:9px;cursor:pointer;white-space:nowrap}
.ctx-btn:hover{background:var(--muted)}.ctx-btn svg{width:15px;height:15px;flex:none}
.ctx-btn.pri{background:var(--primary);border-color:var(--primary);color:var(--primary-foreground)}.ctx-btn.pri:hover{filter:brightness(1.08)}
.ctx-btn.sm{font-size:12.5px;padding:5px 10px;border-radius:8px}.ctx-btn.sm svg{width:14px;height:14px}
.ctx-btn.ghost{border-color:transparent;background:none;color:var(--muted-foreground)}.ctx-btn.ghost:hover{background:var(--muted);color:var(--foreground)}
.ctx-btn[disabled]{opacity:.5;pointer-events:none}
.ctx details{font-size:12.5px;color:var(--muted-foreground);line-height:1.55}.ctx summary{cursor:pointer;width:fit-content}.ctx summary:hover{color:var(--foreground)}
.ctx details p{margin:6px 0 0;overflow-wrap:anywhere}
.ctx-sel{box-shadow:0 0 0 2px var(--primary);background:color-mix(in oklab,var(--primary) 8%,transparent)}
.ctx-zone{border-radius:4px;border:1px solid var(--primary);background:color-mix(in oklab,var(--primary) 10%,transparent)}
.ctx-tip{position:fixed;z-index:70;pointer-events:none;background:var(--foreground);color:var(--background);font-size:12px;line-height:1.4;padding:4px 9px;border-radius:7px;max-width:260px}
.ctx-bulle{position:fixed;z-index:71;display:inline-flex;align-items:center;gap:7px;border:0;background:var(--primary);color:var(--primary-foreground);font:inherit;font-size:13.5px;font-weight:600;padding:8px 14px;border-radius:99px;cursor:pointer;box-shadow:0 6px 20px rgb(0 0 0/.22)}.ctx-bulle svg{width:15px;height:15px}
.ctx-pop{position:fixed;z-index:72;width:min(400px,calc(100vw - 24px));background:var(--popover,var(--card));color:var(--foreground);border:1px solid var(--border);border-radius:14px;box-shadow:0 14px 44px rgb(0 0 0/.24);padding:14px;display:grid;gap:10px}
.ctx-chips{display:flex;flex-wrap:wrap;gap:5px;max-height:92px;overflow:auto}.ctx-chips span{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;padding:3px 5px 3px 9px;border-radius:7px;background:var(--muted);max-width:100%}
.ctx-chips em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}.ctx-chips button{all:unset;cursor:pointer;padding:0 4px;color:var(--muted-foreground)}
.ctx-pop textarea{font:inherit;font-size:14px;line-height:1.5;resize:none;min-height:66px;border:1px solid var(--border);border-radius:10px;background:transparent;color:inherit;padding:9px 11px;outline:none}.ctx-pop textarea:focus{border-color:var(--primary)}
.ctx-pop .bas{display:flex;align-items:center;gap:10px}.ctx-pop .bas small{flex:1;font-size:12px;line-height:1.4;color:var(--muted-foreground)}.ctx-pop p{margin:0;font-size:14px;line-height:1.5}
.ctx-jeu{margin-top:16px;border-radius:12px;background:var(--muted);padding:20px;display:grid;gap:16px;min-height:236px;align-content:space-between}
.ctx-jeu .h{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--muted-foreground)}.ctx-jeu .h b{color:var(--foreground);font-weight:600}.ctx-jeu .h .ctx-btn{margin-left:auto}
.ctx-prog{height:3px;border-radius:2px;background:color-mix(in oklab,var(--foreground) 10%,transparent);overflow:hidden}.ctx-prog i{display:block;height:100%;background:var(--primary);border-radius:2px;transition:width .2s}
.ctx-sit{font-size:21px;line-height:1.38;font-weight:600;letter-spacing:-.01em;text-align:center;margin:0 auto;max-width:36ch;text-wrap:balance}
.ctx-duel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;max-width:760px;width:100%;margin:0 auto}
.ctx-choix{font:inherit;font-size:15px;font-weight:500;line-height:1.4;color:inherit;cursor:pointer;border:1px solid var(--border);background:var(--card);border-radius:12px;padding:18px 16px;min-height:72px}.ctx-choix:hover{border-color:var(--primary);box-shadow:inset 0 0 0 1px var(--primary)}.ctx-choix:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.ctx-choix.p{padding:11px 16px;min-height:0;font-size:14px}.ctx-trois{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}.ctx-trois .ctx-choix{min-height:0;padding:12px 22px}
.ctx-echelle{display:grid;gap:8px;max-width:560px;width:100%;margin:0 auto}.ctx-echelle>div{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}.ctx-echelle .ctx-choix{padding:0;min-height:52px;font-size:16px;font-variant-numeric:tabular-nums}.ctx-echelle small{display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted-foreground)}
.ctx-ligne{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center}.ctx-jeu textarea{font:inherit;font-size:14.5px;line-height:1.5;width:100%;min-height:84px;resize:vertical;border:1px solid var(--border);border-radius:10px;background:var(--card);color:inherit;padding:10px 12px}.ctx-jeu label{font-size:13.5px;font-weight:600;display:grid;gap:7px}.ctx-jeu textarea{font-weight:400}
.ctx-pop{left:12px!important;top:auto!important;bottom:max(calc(72px + env(safe-area-inset-bottom)),calc(var(--kb,0px) + 10px))}
.ctx-jeu{background:none;padding:8px 0;margin-top:0}
.ctx-btn{border-radius:99px;padding:7px 14px}
.ctx-jeu .h{font-size:0;justify-content:space-between}.ctx-jeu .h b{font-size:13.5px;white-space:nowrap}.ctx-jeu .h .ctx-btn{font-size:13px}
@media (hover:none){.ctx [data-p]{cursor:pointer}}
@media (max-width:760px){
.ctx-pop{left:12px!important;top:auto!important;bottom:max(calc(72px + env(safe-area-inset-bottom)),calc(var(--kb,0px) + 10px))}
.ctx-accueil{padding-top:0}.ctx-dit{font-size:17.5px;margin-top:14px}.ctx-robot{width:78px;height:70px}.ctx-question{margin-top:20px;font-size:14px}.ctx-champ{margin-top:18px}.ctx-liste{margin-top:18px}.ctx-duel{grid-template-columns:minmax(0,1fr)}
.ctx-champ textarea{font-size:16px}.ctx-ligne-n{padding:10px 8px}.ctx-bar{grid-template-columns:minmax(0,8em) minmax(0,1fr) 2.2em;gap:10px}
}
@keyframes cx-flotte{50%{transform:translateY(-5px)}}
@keyframes cx-cligne{0%,88%,96%,100%{transform:scaleY(1)}92%{transform:scaleY(.1)}}
@keyframes cx-feuille{30%{transform:rotate(7deg)}70%{transform:rotate(-5deg)}}
@keyframes cx-tourne{to{transform:rotate(360deg)}}
@keyframes cx-mot{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes cx-monte{from{opacity:0;transform:translateY(10px)}}
@keyframes cx-pousse{from{transform:scaleX(0)}}
@keyframes cx-pop{from{opacity:0;scale:.3}}
@media (prefers-reduced-motion:reduce){.ctx *{animation:none!important;opacity:1;transition:none!important}}
`;

const NS = "http://www.w3.org/2000/svg";
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

// Ce dont on peut parler : chaque élément marqué par P() porte sa clé, son type, son titre et son contenu.
const INFO = new WeakMap();
const P = (el, cle, type, titre, texte = "") => { INFO.set(el, { cle, type, titre, texte }); el.setAttribute("data-p", ""); return el; };
const dimP = (el, M, k, lab, m, txt) => { P(el, `dim:${M.id}:${k}`, M.titre, lab, txt || `${Math.round(m.valeurs[k])} sur 100, ${fdate(m.date)}, source : ${SRC[m.source]}`); el.setAttribute("data-tip", `${lab} · ${txt || Math.round(m.valeurs[k]) + " / 100"}`); return el; };

const SRC = { test: "Test", dit: "Tu l'as dit", deduit: "Iris déduit", fait: "Fait compté" };
const VOIXDE = { dit: "pense", test: "tendance", deduit: "iris" };
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const fdate = (d) => { if (!d) return ""; const [y, m, j] = d.split("-"); return j ? `${+j} ${MOIS[+m - 1]} ${y}` : m ? `${MOIS[+m - 1]} ${y}` : y; };
const PRI = "var(--primary)", GREEN = "var(--iris-green,#3f9a5f)", AMBER = "#c9892e", SLATE = "#7d8ba3";
const PALETTE = ["var(--primary)", "var(--iris-green,#3f9a5f)", "#c9892e", "#8a63c9", "#d0577a", "#3aa6b9", "#7d8ba3", "#b5a03a", "#5b7bd6", "#9c6b4a"];
const forme = (x) => (VOIXDE[x] ? marque(VOIXDE[x]) : point());
const src = (x) => h("span", { class: "ctx-src " + x }, forme(x), SRC[x] || x);
const pol = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];

const VOIX = {
  pense: { nom: "Ce que tu penses être", court: "Tu penses", sous: "ce que tu dis de toi" },
  tendance: { nom: "Ce que tu as tendance à être", court: "Tes tendances", sous: "tests, jeux et traces" },
  iris: { nom: "Ce qu'Iris lit", court: "Iris", sous: "une lecture, pas un verdict" },
};
// vide = approximatif (une lettre de MBTI donne un côté, pas un degré)
function marque(v, vide) {
  const c = `var(--v-${v})`, a = { fill: vide ? "var(--card)" : c, stroke: vide ? c : "var(--card)", "stroke-width": vide ? 2.4 : 1.6 };
  const forme = v === "pense" ? s("circle", { cx: 8, cy: 8, r: 6.4, ...a }) : v === "tendance" ? s("path", { d: "M8 .4 15.6 8 8 15.6 .4 8Z", ...a }) : s("rect", { x: 2, y: 2, width: 12, height: 12, rx: 2, ...a });
  return s("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, forme);
}
const point = () => s("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, s("circle", { cx: 8, cy: 8, r: 5, fill: "currentColor", opacity: 0.45 }));


/** La courbe de l'alignement : une position dans le temps réel, un point à chaque date où quelque chose a bougé. */
function courbe(pts, W = 640) {
  const H = W < 500 ? 120 : 150, L = 30, R = 14, T = 12, B = 24, t = pts.map((p) => +new Date(p.date)), t0 = t[0], t1 = t[t.length - 1];
  const x = (v) => L + ((W - L - R) * (v - t0)) / Math.max(t1 - t0, 1), y = (v) => T + ((H - T - B) * (100 - v)) / 100;
  const g = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Alignement dans le temps" });
  [0, 50, 100].forEach((v) => g.append(s("line", { x1: L, y1: y(v), x2: W - R, y2: y(v), stroke: "currentColor", "stroke-opacity": 0.09 }), s("text", { x: L - 7, y: y(v) + 4, "text-anchor": "end", "font-size": 11, fill: "currentColor", opacity: 0.5 }, v)));
  g.append(s("polyline", { points: pts.map((p, i) => `${x(t[i])},${y(p.score)}`).join(" "), fill: "none", stroke: PRI, "stroke-width": 2, "stroke-linejoin": "round" }));
  pts.forEach((p, i) => g.append(P(s("g", { "data-tip": `${fdate(p.date)} · ${p.score} (${p.comparables} axes)` }, s("circle", { cx: x(t[i]), cy: y(p.score), r: 11, fill: "transparent" }), s("circle", { cx: x(t[i]), cy: y(p.score), r: 4.5, fill: PRI, stroke: "var(--card)", "stroke-width": 2 })),
    "alignement:" + p.date, "alignement", "Alignement au " + fdate(p.date), `${p.score} sur 100, ${p.comparables} axes comparables`)));
  g.append(s("text", { x: L, y: H - 5, "font-size": 11, fill: "currentColor", opacity: 0.6 }, fdate(pts[0].date)), s("text", { x: W - R, y: H - 5, "text-anchor": "end", "font-size": 11, fill: "currentColor", opacity: 0.6 }, fdate(pts[pts.length - 1].date)));
  return g;
}

/** Conversations par jour (une seule série : une seule couleur). */
function jours(js) {
  const W = 560, H = 120, B = 20, max = Math.max(...js.map((j) => j.n), 1), pas = W / js.length, l = Math.min(pas - 2, 34);
  const g = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Conversations actives par jour" });
  g.append(s("line", { x1: 0, y1: H - B, x2: W, y2: H - B, stroke: "currentColor", "stroke-opacity": 0.15 }));
  js.forEach((j, i) => {
    const h1 = ((H - B - 14) * j.n) / max, x = i * pas + (pas - l) / 2, y = H - B - h1, r = Math.min(4, l / 2, h1);
    g.append(P(s("g", { "data-tip": `${fdate(j.date)} · ${j.n} conversation${j.n > 1 ? "s" : ""}` }, s("rect", { x: i * pas, y: 0, width: pas, height: H - B, fill: "transparent" }),
      j.n ? s("path", { d: `M${x},${H - B}V${y + r}Q${x},${y} ${x + r},${y}H${x + l - r}Q${x + l},${y} ${x + l},${y + r}V${H - B}Z`, fill: "var(--v-tendance)" }) : null), "trace:jour:" + j.date, "traces", fdate(j.date), `${j.n} conversations actives ce jour-là`));
  });
  g.append(s("text", { x: 0, y: H - 4, "font-size": 11.5, fill: "currentColor", opacity: 0.6 }, fdate(js[0].date)), s("text", { x: W, y: H - 4, "text-anchor": "end", "font-size": 11.5, fill: "currentColor", opacity: 0.6 }, "aujourd'hui"));
  return g;
}

const ROBOT = `<svg viewBox="70 50 390 340" aria-hidden="true"><g class="lf"><defs><linearGradient id="cxibl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--lf1)"/><stop offset="1" style="stop-color:var(--lf2)"/></linearGradient></defs><g transform="translate(300 126) rotate(-62) scale(.26) translate(243 -10)"><path d="M-205,0C-92,-96 113,-96 205,0C113,96 -92,96 -205,0Z" fill="url(#cxibl)"/><path d="M-188,0Q0,-8 184,0" fill="none" style="stroke:var(--lfv)" stroke-opacity=".75" stroke-width="9" stroke-linecap="round"/><path d="M-243,10Q-219,4 -205,0" fill="none" style="stroke:var(--lf2)" stroke-width="14" stroke-linecap="round"/></g></g><g><defs><linearGradient id="cxibh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--h1)"/><stop offset="1" style="stop-color:var(--h2)"/></linearGradient><linearGradient id="cxibe" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--h1)"/><stop offset="1" style="stop-color:var(--h2)"/></linearGradient><linearGradient id="cxibf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--f1)"/><stop offset="1" style="stop-color:var(--f2)"/></linearGradient></defs><path d="M140 250C140 150 200 118 260 118C330 118 376 160 376 250Z" fill="url(#cxibh)"/><rect x="104" y="206" width="72" height="136" rx="36" fill="url(#cxibe)"/><rect x="336" y="206" width="72" height="136" rx="36" fill="url(#cxibe)"/><path d="M256 166C330 166 362 196 364 260C366 330 346 372 256 372C166 372 146 330 148 260C150 196 182 166 256 166Z" fill="url(#cxibf)"/><rect x="172" y="214" width="168" height="110" rx="55" style="fill:var(--v)"/></g><g class="eyes"><rect x="207" y="246" width="22" height="46" rx="11" style="fill:var(--ey)"/><rect x="283" y="246" width="22" height="46" rx="11" style="fill:var(--ey)"/></g><g class="sp"><defs><linearGradient id="cxibs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--s1)"/><stop offset="1" style="stop-color:var(--s2)"/></linearGradient></defs><g transform="translate(392 138) scale(.85)"><path d="M0,-58C7,-14 12,-8 54,0C12,8 7,14 0,58C-7,14 -12,8 -54,0C-12,-8 -7,-14 0,-58Z" fill="url(#cxibs)" style="stroke:var(--bgs)" stroke-width="10" stroke-linejoin="round" paint-order="stroke"/></g></g></svg>`;
const JOUABLE = new Set(["bigfive", "schwartz", "energie"]);   // les tests qui se passent dans la page
const VUES = ["toi", "axes", "tests", "temps", "lu", "jouer"];
const vueUrl = () => { const v = new URLSearchParams(location.search).get("v"); return VUES.includes(v) ? v : null; };

export function mount(el, ctx) {
  const root = h("div", { class: "ctx" });
  el.replaceChildren(h("style", {}, CSS), root);
  const TRAITS = { "chevron-left": "M15 18l-6-6 6-6", "arrow-up": "M12 19V5M5 12l7-7 7 7" };   // hors du jeu d'icônes de l'app
  const trait = (d) => s("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, s("path", { d }));
  const ic = (n) => (TRAITS[n] ? trait(TRAITS[n]) : ctx.icon(n)), MAC = /Mac|iPhone|iPad/.test(navigator.platform), TOUCH = matchMedia("(hover:none)").matches;
  let data = null, brut = "", error = "", busy = "", vivant = true;
  let places = null;        // mode « me placer » : {axe: {valeur, mot}} ; les autres voix sont cachées tant qu'il dure
  const choix = {};         // modèle → id de la mesure affichée (sinon la dernière)
  let jeu = null, boite2 = null;      // la partie en cours : {id, genre, items, i, rep, fin?} et sa place dans la page
  let vue = vueUrl(), anime = true;   // la vue ouverte ; les entrées ne s'animent qu'en arrivant dessus
  let brouillon = "", question = null, envoi = false;   // ce qu'il écrit à Iris, et la question à laquelle il répond
  const ouverts = new Set();          // phrases de la synthèse dont les appuis sont dépliés
  const occupe = () => places || (jeu && !jeu.fin) || brouillon.trim() || envoi;

  const load = async () => {
    const vu = ecrits;
    try {
      const d = await ctx.api("etat"), t = JSON.stringify(d);
      if (!vivant || vu !== ecrits) return;            // quelque chose a été enregistré entre-temps : cette lecture est déjà vieille
      error = "";
      if (t === brut) return;
      if (data && (sel.length || pop || occupe())) return;   // il est en train de faire quelque chose : on ne redessine pas sous sa main
      data = d; brut = t;
    } catch (e) { error = "Impossible de lire le contexte : " + e.message; if (sel.length || pop || occupe()) return; }
    render();
    if (vivant && data?.synthese.redaction) setTimeout(load, 2000);   // Iris rédige la synthèse
  };
  let ecrits = 0;
  const post = async (path, body) => {
    ecrits++;
    const r = await ctx.api(path, { method: "POST", body });
    if (r && r.error) throw new Error(r.message || r.error);
    ecrits++;
    if (r && r.lentilles) { data = r; brut = JSON.stringify(r); }
    return r;
  };
  const discuter = async (intent, cible = "") => {
    busy = intent + cible; render();
    try { const r = await post("discuter", { intent, cible }); if (r.id) return void ctx.navigate("/sessions/" + r.id); } catch (e) { error = e.message; }
    busy = ""; render();
  };
  const btn = (label, icon, onclick, cls = "ctx-btn sm", key = null) => h("button", { type: "button", class: cls, onclick, disabled: key && busy === key ? true : null }, icon ? ic(icon) : null, key && busy === key ? "Ouverture…" : label);
  const lk = (label, icon, onclick, pri = false, key = null) => btn(label, icon, onclick, "ctx-lk" + (pri ? " pri" : ""), key);

  // ---- les vues : une à la fois, le retour du navigateur fonctionne -------------------------------------
  const haut = () => { const m = el.closest("main"); if (m) m.scrollTop = 0; for (let n = el; n; n = n.parentElement) if (n.scrollTop) n.scrollTop = 0; };
  function arriver(v) { vue = v; anime = true; places = null; poserSel([]); render(); haut(); }
  function go(v) { if (v === vue) return; ctx.navigate("/x/contexte?" + (v ? "v=" + v : "p=1")); arriver(v); }
  const aller = (cle) => { const v = { axes: "axes", alimenter: "jouer", synthese: null, fichiers: "lu" }; if (cle in v) go(v[cle]); };

  // ---- les axes --------------------------------------------------------------------------------------------
  function axe(x) {
    const titre = `${x.gauche} ↔ ${x.droite}`, vs = Object.entries(x.voix).filter(([, v]) => v);
    if (places) {
      const p = places[x.id], r = h("input", { type: "range", min: 0, max: 100, value: p ? p.valeur : 50, class: p ? "" : "vierge", "aria-label": titre });
      const mot = h("input", { type: "text", placeholder: "Ça dépend de…", "aria-label": "Ça dépend de quoi ? (facultatif)", value: p?.mot || "", maxlength: 300, style: p ? "" : "visibility:hidden" });
      const note = () => { places[x.id] = { valeur: +r.value, mot: mot.value }; r.classList.remove("vierge"); mot.style.visibility = ""; fin.disabled = false; };
      r.addEventListener("input", note); r.addEventListener("pointerdown", note); mot.addEventListener("input", note);
      return h("div", { class: "ctx-axe" }, h("div", { class: "g" }, x.gauche), h("div", { class: "pl" }, r), h("div", { class: "d" }, x.droite), h("div", { class: "e" }, mot));
    }
    const rail = h("div", { class: "ctx-rail" }), pos = vs.map(([k, v]) => ({ k, v, x: v.valeur, y: 20 })).sort((a, b) => a.x - b.x);
    pos.forEach((p, i) => { const tas = pos.filter((q) => Math.abs(q.x - p.x) < 3.5); if (tas.length > 1) p.y = 20 + (tas.indexOf(p) - (tas.length - 1) / 2) * (tas.length > 2 ? 12 : 15); });
    if (x.diag && x.diag.ecart >= 15) rail.append(h("div", { class: "seg", style: `left:${pos[0].x}%;width:${pos[pos.length - 1].x - pos[0].x}%` }));
    pos.forEach(({ k, v, x: px, y }) => {
      const V = VOIX[k], ou = v.sources.map((z) => z.titre).filter((z, i, a) => a.indexOf(z) === i).join(", ");
      const m = h("div", { class: "m", style: `left:${px}%;top:${y}px`, "data-tip": `${V.court} · ${Math.round(px)}${v.approx ? " (approximatif)" : ""} · ${ou}, ${fdate(v.date)}` }, marque(k, v.approx));
      rail.append(P(m, `axe:${x.id}:${k}`, V.nom, titre, `${Math.round(px)} sur 100 (0 = ${x.gauche}, 100 = ${x.droite})${v.approx ? ", approximatif" : ""} ; vient de : ${ou}, ${fdate(v.date)}${v.sources[0].raison ? " ; " + v.sources[0].raison : ""}`));
    });
    const d = x.diag, etat = d ? [h("b", {}, d.mot), d.etat === "aligne" ? null : `${d.ecart} points d'écart`] : [vs.length ? `Seulement ${vs[0][0] === "pense" ? "ta voix" : vs[0][0] === "iris" ? "la lecture d'Iris" : "tes tests"} pour l'instant` : "Rien encore"];
    const resume = vs.map(([k, v]) => `${VOIX[k].nom} : ${Math.round(v.valeur)}`).join(" ; ") || "aucune voix";
    return P(h("div", { class: "ctx-axe" }, h("div", { class: "g" }, x.gauche), rail, h("div", { class: "d" }, x.droite), h("div", { class: "e" }, ...etat),
      x.lecture ? P(h("div", { class: "l" }, x.lecture.texte, " ", h("small", {}, "Ce qui semble vrai au " + fdate(x.lecture.date))), "lecture:" + x.id, "lecture partagée", titre, x.lecture.texte) : null),
    "axe:" + x.id, "axe", titre, `${x.sous}. ${resume} (0 = ${x.gauche}, 100 = ${x.droite}).${d ? ` ${d.mot}, ${d.ecart} points d'écart.` : ""}`);
  }
  const fin = h("button", { type: "button", class: "ctx-btn pri sm", onclick: async () => {
    const l = Object.entries(places).map(([a, p]) => ({ axe: a, valeur: p.valeur, mot: p.mot }));
    fin.disabled = true;
    try { await post("placer", { places: l }); places = null; error = ""; } catch (e) { error = e.message; fin.disabled = false; }
    render();
  } }, "Comparer");
  function placer() { places = {}; fin.disabled = true; poserSel([]); if (vue !== "axes") { ctx.navigate("/x/contexte?v=axes"); vue = "axes"; anime = true; } render(); haut(); }

  const AVIS = { oui: "Tu t'y reconnais", depend: "Tu dis : ça dépend", non: "Tu contestes" };
  async function actualiser() { try { await post("synthese", {}); error = ""; } catch (e) { error = e.message; } render(); if (data.synthese.redaction) setTimeout(load, 2000); }
  function phraseVue(p, k) {
    const li = h("li", {}, h("div", { class: "f" }, ...p.natures.map((n) => { const f = forme(n); f.setAttribute("data-tip", SRC[n]); return f; })), h("div", {}, k ? h("span", { class: "k" }, k) : null, p.texte,
      h("div", {}, p.avis ? h("span", { class: "avis" }, AVIS[p.avis]) : null, (() => {
        const d = h("details", ouverts.has(p.id) ? { open: true, style: "display:inline-block;vertical-align:top" } : { style: "display:inline-block;vertical-align:top" }, h("summary", {}, p.appuis.length ? `Sur quoi ça s'appuie (${p.appuis.length})` : "Ses appuis ont été retirés"),
          h("div", { class: "ctx-ap" }, ...p.appuis.map((a) => h("div", {}, src(a.nature), " ", h("b", {}, a.titre), ` ${fdate(a.date)}. `, a.texte, liens(a.id)))));
        d.addEventListener("toggle", () => { ouverts[d.open ? "add" : "delete"](p.id); peindre(); });
        return d;
      })())));
    return P(li, "synthese:" + p.id, "phrase d'Iris", p.texte.length > 60 ? p.texte.slice(0, 58) + "…" : p.texte, `${p.texte} (appuis : ${p.appuis.map((a) => `${SRC[a.nature]}, ${a.titre}`).join(" ; ")})`);
  }

  const GENRE = { jeu: "gamepad-2", test: "target", parole: "user", discussion: "message-circle", fichier: "file-plus" };
  const choisirFichier = () => { const i = h("input", { type: "file", accept: ".md,.txt,.pdf,.png,.jpg,.jpeg,.webp,.csv,.json,.docx,.canvas,image/*" }); i.addEventListener("change", () => i.files[0] && importer(i.files[0])); i.click(); };
  async function lancer(id) {
    if (id === "placer") return placer();
    if (id === "fichier") return choisirFichier();
    if (id === "situer" || id === "recit" || id === "resultat") return discuter(id);
    poserSel([]);
    if (id === "recharge") jeu = { id, genre: "form", titre: "Recharge ou vide", items: [], i: 0, rep: {} };
    else {
      busy = "jeu" + id; render();
      try { const g = await ctx.api("jeu", { query: { id } }); if (g.error) throw new Error(g.message || g.error); if (!g.items.length) throw new Error("Tu as déjà réagi à tout ce qu'Iris a écrit."); jeu = { ...g, i: 0, rep: {} }; error = ""; } catch (e) { error = e.message; }
      busy = "";
    }
    render(); aller("alimenter");
  }
  const quitter = () => { jeu = null; render(); load(); };
  async function finir() {
    const g = jeu, A0 = { score: data.alignement.score, comparables: data.alignement.comparables };
    try {
      if (g.id === "vraifaux") await post("reagir", { avis: g.items.filter((x) => g.rep[x.id]).map((x) => ({ cle: x.id, texte: x.texte, avis: g.rep[x.id] })) });
      else if (g.id === "recharge") await post("recharge", g.rep);
      else { const r = await post("jouer", { jeu: g.id, reponses: g.rep }); g.mesure = r.bilan?.mesure; }
      g.fin = { avant: A0 }; g.err = "";
    } catch (e) { g.err = e.message; }
    if (vivant) render();
  }
  function repondre(v) {
    const g = jeu; if (!g || g.fin || g.i >= g.items.length) return;
    g.rep[g.items[g.i].id] = v; g.i++;
    if (g.i >= g.items.length) { dessineJeu(); finir(); } else dessineJeu();
  }
  function dessineJeu() { const n = jeuVue(); boite2?.replaceWith(n); boite2 = n; peindre(); }
  function jeuVue() {
    const g = jeu, n = g.items.length, x = g.items[g.i], choix1 = (t, v, c = "") => h("button", { type: "button", class: "ctx-choix " + c, onclick: () => repondre(v) }, t);
    const tete = h("div", { class: "h" }, h("b", {}, g.titre), g.fin || !n ? null : g.intro, h("button", { type: "button", class: "ctx-btn sm ghost", onclick: quitter }, g.fin ? "Fermer" : "Arrêter"));
    if (g.fin) return h("div", { class: "ctx-jeu" }, tete, ...bilan(g), h("div", { class: "ctx-ligne" },
      g.id === "duels" ? btn("Encore dix", "gamepad-2", () => lancer("duels")) : null, data.synthese.version && data.synthese.nouveau ? btn("Actualiser la synthèse", "refresh-cw", () => { jeu = null; actualiser(); aller("synthese"); }) : null, btn("Autre chose", null, quitter, "ctx-btn sm ghost")));
    if (g.genre === "form") {
      const a = h("textarea", { placeholder: "Une personne, une activité, un moment…", maxlength: 400 }), b = h("textarea", { placeholder: "Ce qui t'a coûté, même un détail…", maxlength: 400 });
      a.value = g.rep.plus || ""; b.value = g.rep.moins || "";
      const go = h("button", { type: "button", class: "ctx-btn pri sm", onclick: () => { go.disabled = true; finir(); } }, "Enregistrer"); go.disabled = !(a.value || b.value);
      [[a, "plus"], [b, "moins"]].forEach(([t, k]) => t.addEventListener("input", () => { g.rep[k] = t.value; go.disabled = !(a.value.trim() || b.value.trim()); }));
      return h("div", { class: "ctx-jeu" }, tete, h("div", { class: "ctx-duel" }, h("label", {}, "Aujourd'hui, ça m'a rechargé", a), h("label", {}, "Aujourd'hui, ça m'a vidé", b)), g.err ? h("p", { class: "ctx-err" }, g.err) : null, h("div", { class: "ctx-ligne" }, go));
    }
    const prog = h("div", { class: "ctx-prog", role: "progressbar", "aria-valuenow": g.i, "aria-valuemax": n, "aria-label": "Avancement" }, h("i", { style: `width:${(g.i / n) * 100}%` }));
    if (!x) return h("div", { class: "ctx-jeu" }, tete, prog, h("p", { class: "ctx-sit" }, g.err ? "Ça n'a pas été enregistré." : "J'enregistre…"), g.err ? h("p", { class: "ctx-err", style: "text-align:center" }, g.err) : null, g.err ? h("div", { class: "ctx-ligne" }, btn("Réessayer", null, () => { g.err = ""; dessineJeu(); finir(); }), btn("Revoir la dernière réponse", null, () => { g.err = ""; g.i--; dessineJeu(); }, "ctx-btn sm ghost")) : null);
    const corps = g.genre === "duel" ? [h("div", { class: "ctx-duel" }, ...(x.inverse ? [choix1(x.droite, 100), choix1(x.gauche, 0)] : [choix1(x.gauche, 0), choix1(x.droite, 100)]))]
      : g.genre === "avis" ? [h("div", { class: "ctx-trois" }, choix1("C'est moi", "oui"), choix1("Ça dépend", "depend"), choix1("Pas moi", "non"))]
        : [h("div", { class: "ctx-echelle" }, h("div", {}, ...Array.from({ length: g.max }, (_, i) => choix1(i + 1, i + 1))), h("small", {}, h("span", {}, g.bouts[0]), h("span", {}, g.bouts[1])))];
    return h("div", { class: "ctx-jeu" }, h("div", { style: "display:grid;gap:12px" }, tete, prog), h("p", { class: "ctx-sit", "aria-live": "polite" }, x.texte), ...corps,
      h("div", { class: "ctx-ligne" }, g.i ? btn("Revenir", null, () => { g.i--; dessineJeu(); }, "ctx-btn sm ghost") : null, g.genre === "duel" ? btn("Ça dépend", null, () => repondre(50), "ctx-btn sm ghost") : null, h("span", { class: "ctx-meta" }, `${g.i + 1} sur ${n}`)));
  }
  // ce que la partie a changé, tout de suite
  function bilan(g) {
    const A = data.alignement, a = g.fin.avant, out = [];
    if (g.id === "vraifaux") {
      const v = Object.values(g.rep), oui = v.filter((x) => x === "oui").length, non = g.items.filter((x) => g.rep[x.id] === "non" || g.rep[x.id] === "depend");
      out.push(h("p", { class: "ctx-sit" }, `Tu t'es reconnu dans ${oui} phrase${oui > 1 ? "s" : ""} sur ${v.length}.`));
      if (non.length) out.push(h("div", { style: "max-width:640px;margin:0 auto;display:grid;gap:6px" }, h("div", { class: "ctx-sous" }, "Ce qui ne colle pas, c'est là qu'Iris apprend le plus :"), ...non.map((x) => { const e = P(h("div", { class: "ctx-li", style: "padding:8px 0" }, h("div", {}, x.texte), btn("En parler", "message-circle", (ev) => { poserSel([e]); ouvrir(ev.clientX, ev.clientY); }, "ctx-btn sm")), x.id, "phrase d'Iris", x.texte.slice(0, 60), `${x.texte} (il a répondu : ${g.rep[x.id] === "non" ? "pas moi" : "ça dépend"})`); return e; })));
      return out;
    }
    if (g.id === "recharge") return [h("p", { class: "ctx-sit" }, "C'est noté."), h("p", { class: "ctx-sous", style: "text-align:center" }, "Au bout de quelques fois, on verra ce qui revient.")];
    const m = data.mesures.find((y) => y.id === g.mesure);
    out.push(h("p", { class: "ctx-sit" }, m ? "C'est dans tes tests." : `${g.items.length} réflexes de plus.`));
    if (m) { const M = { ...data.modeles[m.modele], id: m.modele }, r = reperes(M, m); out.push(r ? (r.style.textAlign = "center", r) : h("p", { class: "ctx-sous", style: "text-align:center" }, M.dims.map(([k, l]) => `${l} ${Math.round(m.valeurs[k])}`).join(" · "))); }
    out.push(h("p", { class: "ctx-sous", style: "text-align:center" }, A.score != null && a.score != null ? (A.score === a.score ? `Ton alignement reste à ${A.score}.` : `Ton alignement passe de ${a.score} à ${A.score}.`)
      : A.score != null ? `Ton niveau d'alignement s'affiche pour la première fois : ${A.score} sur 100.` : A.comparables > a.comparables ? `Axes comparables : ${a.comparables} avant, ${A.comparables} maintenant.` : "Il manque encore un autre regard pour comparer : place-toi, ou demande à Iris de te situer."));
    return out;
  }

  function lettres(ms) {
    return h("div", { class: "ctx-lettres" }, ...ms.map((m, j) => P(h("div", {}, ...[...m.type.slice(0, 4)].map((l, i) => h("i", { class: j && ms[j - 1].type[i] !== l ? "bouge" : "" }, l)), h("span", {}, fdate(m.date), src(m.source))),
      "mesure:" + m.id, "MBTI", `MBTI ${m.type}`, `${fdate(m.date)}, source : ${SRC[m.source]}. ${m.note || ""}`)));
  }
  // en toutes lettres, ce que le dessin montre
  function reperes(M, m) {
    const t = M.dims.filter(([k]) => m.valeurs[k] != null).sort((a, b) => m.valeurs[b[0]] - m.valeurs[a[0]]).map(([, l]) => l.toLowerCase());
    return M.id !== "mbti" && M.id !== "enneagramme" && t.length >= 5 ? h("div", { style: "font-size:14px;line-height:1.6" }, "Au plus haut : ", h("b", {}, t.slice(0, t.length > 6 ? 3 : 2).join(", ")), ". Au plus bas : ", h("b", {}, t.slice(-2).reverse().join(", ")), ".") : null;
  }
  const mesures = (k) => data.mesures.filter((m) => m.modele === k);

  const obsidian = (f) => `obsidian://open?vault=${encodeURIComponent(data.coffre.nom)}&file=${encodeURIComponent(f.chemin)}`;
  const ICONE = { image: "image", canevas: "layout-dashboard", md: "file-text", pdf: "book-open", json: "database" };
  // les fichiers d'où vient un élément (une mesure, une phrase)
  function liens(...ids) {
    const fs = data.fichiers.filter((f) => f.ou !== "brut" && f.apporte.some((a) => ids.includes(a.id)));
    return fs.length ? h("div", { class: "ctx-liens" }, ...fs.map((f) => h("button", { type: "button", class: "ctx-lien", onclick: (e) => voirFichier(f, e) }, ic(ICONE[f.type] || "file"), h("em", {}, f.titre)))) : null;
  }
  function dire(x, y, texte, ...boutons) {
    bulle?.remove(); bulle = null; pop?.remove();
    pop = h("div", { class: "ctx-pop", role: "status" }, h("p", {}, texte), h("div", { class: "bas" }, h("small", {}), ...boutons, btn("OK", null, fermer, "ctx-btn sm ghost")));
    document.body.append(pop); placerPop(x, y);
  }
  async function voirFichier(f, e) {
    const b = e.currentTarget, x = e.clientX, y = e.clientY; b.style.opacity = ".5";
    try { const r = await post("ouvrir", { id: f.id }); if (vivant) ctx.openFile(r.chemin); }
    catch (err) { if (vivant) dire(x, y, err.message, f.ou === "coffre" && MAC && !TOUCH ? h("a", { class: "ctx-btn sm", href: obsidian(f), onclick: () => setTimeout(fermer, 300) }, ic("external-link"), "Ouvrir dans Obsidian") : null); }
    b.style.opacity = "";
  }
  async function reduire(f) {   // une photo de téléphone est trop lourde : on la ramène à une taille lisible
    if (!/^image\//.test(f.type) || f.size < 3_300_000) return [f.name, f];
    const im = await createImageBitmap(f), k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = h("canvas", { width: Math.round(im.width * k), height: Math.round(im.height * k) });
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    return [f.name.replace(/\.\w+$/, "") + ".jpg", await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85))];
  }
  async function importer(f) {
    busy = "import"; error = ""; render();
    try {
      const [nom, b] = await reduire(f);
      if (b.size > 3_600_000) throw new Error("Ce fichier est trop lourd (3,5 Mo au plus).");
      const url = await new Promise((ok, non) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => non(new Error("Fichier illisible.")); r.readAsDataURL(b); });
      await post("importer", { nom, data: url.slice(url.indexOf(",") + 1) });
    } catch (e) { error = e.message; }
    busy = ""; if (!vivant) return; render(); aller(error ? "tete" : "fichiers");
  }
  function fichier(f) {
    const ou = { coffre: "Coffre Obsidian", importe: "Donné ici", serveur: "Sur le serveur d'Iris", brut: "Donnée brute" }[f.ou];
    const etat = f.apporte.length ? h("div", { class: "d" }, h("small", {}, "A donné : "), f.apporte.map((a) => a.titre).filter((t, i, l) => l.indexOf(t) === i).join(", ")) : f.lu ? h("div", { class: "d" }, h("small", {}, "Lu, n'a rien donné pour l'instant")) : null;
    return P(h("div", { class: "ctx-f" }, ic(ICONE[f.type] || "file"), h("div", {}, h("button", { type: "button", class: "n", title: f.chemin, onclick: (e) => voirFichier(f, e) }, f.titre), h("div", { class: "q" }, [f.quoi, ou + (f.lu ? `, lu le ${fdate(f.lu)}` : "")].filter(Boolean).join(" · ")), etat),
      h("div", { class: "ctx-acts" }, f.ou !== "brut" && !f.apporte.length && (f.lu || f.ou === "importe") ? btn(f.lu ? "Faire relire" : "Faire lire par Iris", "sparkles", () => discuter("fichier", f.id), "ctx-btn sm" + (f.lu ? " ghost" : ""), "fichier" + f.id) : null,
        f.ou === "importe" ? btn("Retirer", null, async () => { if (!confirm(`Retirer « ${f.titre} » ?`)) return; try { await post("retirer-fichier", { id: f.id }); } catch (e) { error = e.message; } render(); }, "ctx-btn sm ghost") : null)),
    "fichier:" + f.id, "fichier", f.titre, `${f.quoi || ""} (${ou} : ${f.chemin})${f.apporte.length ? " ; a donné : " + f.apporte.map((a) => a.titre).join(", ") : ""}`);
  }

  // ---- l'accueil : Iris parle, demande, écoute ---------------------------------------------------------------
  async function parler(x, y) {
    const texte = brouillon.trim(); if (!texte || envoi) return;
    const q = question, elements = q ? [{ cle: "question:" + q.id, type: "question d'Iris", titre: q.texte.slice(0, 70), texte: q.texte + (q.axe ? ` (axe ${q.axe})` : "") }] : [];
    envoi = true; error = ""; render();
    try {
      const r = await post("parler", { elements, texte });
      if (!vivant) return;
      envoi = false; brouillon = ""; question = null;
      if (r.action === "tache") { render(); return void tacheNotee(r, elements, texte, x, y); }
      return void ctx.navigate("/sessions/" + r.id);
    } catch (e) { envoi = false; error = e.message; render(); }
  }
  function champ() {
    const go2 = h("button", { type: "button", "aria-label": "Envoyer à Iris", disabled: !brouillon.trim() || envoi ? true : null }, ic("arrow-up"));
    const zone = h("textarea", { class: "ctx-in", rows: 1, maxlength: 4000, "aria-label": "Parler à Iris", placeholder: envoi ? "Iris t'écoute…" : question ? "Ta réponse…" : "Parle-moi de toi…" });
    zone.value = brouillon;
    const envoyer = () => { const r = go2.getBoundingClientRect(); parler(r.left, r.top - 200); };
    zone.addEventListener("input", () => { brouillon = zone.value; go2.disabled = !brouillon.trim(); });
    zone.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); envoyer(); } });
    go2.addEventListener("click", envoyer);
    return h("div", { class: "ctx-champ" }, zone, go2);
  }
  function lignes() {
    const S = data.synthese.version, n = (x, un, plusieurs = un + "s") => `${x} ${x > 1 ? plusieurs : un}`;
    const tests = Object.keys(data.modeles).filter((k) => mesures(k).length).map((k) => { const m = mesures(k).at(-1); return k === "mbti" ? m.type : k === "enneagramme" ? "type " + m.type : data.modeles[k].titre.replace(/ de Schwartz$/, "").toLowerCase(); });
    const L = [
      ["toi", "user", "var(--primary)", "Toi", S ? n(S.points.length, "idée") : ""],
      ["axes", "gauge", "var(--v-tendance)", "Tes axes", n(data.alignement.comparables, "comparé")],
      ["tests", "target", "var(--amb)", "Tes tests", tests.join(" · ")],
      ["temps", "history", "#8a63c9", "Au fil du temps", ""],
      ["lu", "file-text", "#7d8ba3", "Ce que j'ai lu", n(data.fichiers.filter((f) => f.ou !== "brut" && (f.lu || f.apporte.length)).length, "fichier")],
      ["jouer", "gamepad-2", "#d0577a", "Jouer ensemble", "1 min"],
    ];
    return h("nav", { class: "ctx-liste", "aria-label": "Ce qu'Iris sait" }, ...L.map(([v, icone, couleur, titre, note]) => {
      const i = ic(icone); i.style.color = couleur;
      return h("button", { type: "button", class: "ctx-ligne-n", "data-v": v, onclick: () => go(v) }, i, h("b", {}, titre), h("i", {}, note));
    }));
  }
  function accueil() {
    const S = data.synthese, v = S.version, q = data.alignement.questions[0], D = (data.discussions || []).find((d) => d.id);
    if (question && question.id !== q?.id) question = null;
    const robot = h("div", { class: "ctx-robot" + (S.redaction || envoi ? " pense" : "") }); robot.innerHTML = ROBOT;
    const phrase = S.redaction ? "Je relis tout ce que je sais de toi…" : v ? v.phrase : "Je ne te connais pas encore assez pour dire quelque chose de juste.";
    const dit = h("p", { class: "ctx-dit" }, ...phrase.split(" ").flatMap((m, i) => [h("span", { style: `animation-delay:${0.2 + i * 0.04}s` }, m), " "]));
    const dire2 = v && !S.redaction ? P(dit, "synthese:phrase", "phrase d'Iris", "Ta synthèse en une phrase", v.phrase) : dit;
    return h("div", { class: "ctx-accueil" }, robot, dire2,
      h("div", { class: "ctx-sousdit" },
        v ? lk("D'où je tiens ça", null, () => go("toi")) : null,
        !S.redaction && (!v || S.nouveau) ? lk(v ? `Mettre à jour (${S.nouveau} nouveauté${S.nouveau > 1 ? "s" : ""})` : "Écrire ce que je comprends", null, actualiser, true) : null),
      S.erreur ? h("p", { class: "ctx-err" }, S.erreur) : null,
      q ? P(h("div", { class: "ctx-question" }, q.texte, h("div", { class: "ctx-sousdit" },
        question ? lk("Annuler", null, () => { question = null; render(); }) : lk("Répondre", null, () => { question = q; render(); root.querySelector(".ctx-in")?.focus(); }, true),
        lk("Pas maintenant", null, async () => { question = null; try { await post("question-close", { id: q.id }); } catch (e) { error = e.message; } render(); }))),
        "question:" + q.id, "question d'Iris", q.texte.slice(0, 70), q.texte) : null,
      champ(),
      error ? h("p", { class: "ctx-err" }, error) : null,
      D ? h("div", { class: "ctx-sousdit" }, lk("Reprendre : " + D.titre.replace(/^💬 /, ""), "message-circle", () => ctx.navigate("/sessions/" + D.id))) : null,
      lignes());
  }

  // ---- le détail ------------------------------------------------------------------------------------------------
  const tete = (titre, sous) => h("div", { class: "ctx-tete" }, lk("Contexte", "chevron-left", () => go(null)), h("h1", {}, titre), sous ? h("p", { class: "ctx-sous" }, sous) : null);
  function toi() {
    const v = data.synthese.version, t = data.mode_emploi, pleines = data.lentilles.filter((L) => L.resume || (L.points || []).length);
    return [tete("Toi", v ? `Ce que je crois savoir, au ${fdate(v.date)}.` : "Je n'ai encore rien écrit."),
      v ? h("ul", { class: "ctx-syn" }, ...v.points.map((p) => phraseVue(p)), v.bouge ? phraseVue(v.bouge, "Ce qui bouge") : null,
        v.inconnu ? h("li", {}, h("div", { class: "f" }), h("div", {}, h("span", { class: "k" }, "Ce que je ne sais pas encore"), v.inconnu)) : null) : null,
      h("div", { class: "ctx-leg" }, ...["dit", "test", "deduit"].map((n) => h("span", {}, forme(n), SRC[n]))),
      ...pleines.map((L) => h("section", {}, h("h2", {}, L.titre),
        L.resume ? P(h("p", {}, L.resume), "resume:" + L.id, "résumé", L.titre, L.resume) : null,
        h("ul", { class: "ctx-pts" }, ...(L.points || []).map((p) => P(h("li", {}, p.texte, h("div", { class: "ctx-meta" }, src(p.source), fdate(p.date))), "point:" + p.id, "point", L.titre, p.texte))))),
      h("h2", {}, "Comment te parler"),
      t ? h("p", { class: "ctx-sous" }, data.mode_emploi_maj ? "Ce que je lis avant de te répondre, au " + fdate(data.mode_emploi_maj.slice(0, 10)) + "." : "Ce que je lis avant de te répondre.") : h("p", { class: "ctx-sous" }, "Pas encore écrit."),
      lk(t ? "Le mettre à jour avec moi" : "L'écrire avec moi", "message-circle", () => discuter("mode-emploi"), true, "mode-emploi"),
      data.synthese.versions.length ? h("details", { style: "margin-top:24px" }, h("summary", {}, `Ce que je disais avant (${data.synthese.versions.length})`), ...data.synthese.versions.map((x) => h("p", {}, h("b", {}, fdate(x.date)), " · ", x.phrase))) : null];
  }
  function axesVue() {
    const A = data.alignement, moi = !A.axes.some((x) => x.voix.pense && !x.voix.pense.approx);
    return [tete("Tes axes", places ? "Place-toi là où tu te vois aujourd'hui. Les autres regards sont cachés ; laisse ce qui ne te parle pas."
      : A.score != null ? `Tes regards se rejoignent à ${A.score} sur 100 (${A.comparables} axes comparés).` : `Trois regards sur toi. C'est l'écart qui est intéressant.`),
      places ? null : h("div", { class: "ctx-leg" }, ...Object.entries(VOIX).map(([k, v]) => h("span", {}, marque(k), v.court === "Iris" ? "Ce que je lis" : v.nom.replace("Ce que tu penses être", "Ce que tu dis").replace("Ce que tu as tendance à être", "Tes tests")))),
      !places && A.courbe.length > 1 ? h("div", { class: "ctx-graphe" }, courbe(A.courbe, 640)) : null,
      h("div", {}, ...A.axes.map(axe)),
      h("div", { class: "ctx-acts", style: "margin-top:20px" }, ...(places ? [fin, lk("Annuler", null, () => { places = null; render(); })]
        : [btn(moi ? "Me placer (1 min)" : "Me replacer", null, placer, "ctx-btn pri sm"), btn("Demande-moi de te situer", null, () => discuter("situer"), "ctx-btn sm", "situer")]))];
  }
  // un seul langage de dessin : des barres fines qui poussent, les plus hautes en couleur
  const barre = (i, label, v, fort, prev) => h("div", { class: "ctx-bar" + (fort ? " fort" : "") }, h("span", { title: label }, label),
    h("div", { class: "t" }, h("i", { style: `width:${Math.max(2, v)}%;animation-delay:${0.15 + i * 0.05}s` }), prev != null ? h("u", { style: `left:${prev}%` }) : null), h("b", {}, Math.round(v)));
  function dessin(key, M, m, prev) {
    const connus = M.dims.filter(([k]) => m.valeurs[k] != null);
    if (!connus.length) return null;
    if (key === "mbti") return h("div", { class: "ctx-bars" }, ...connus.map(([k], i) => { const v = m.valeurs[k], [a, b] = k.split("");
      return h("div", { class: "ctx-bar duo fort", title: `${Math.round(v)} sur 100 vers ${b}` }, h("span", { class: v < 50 ? "on" : "" }, a),
        h("div", { class: "t" }, h("i", { style: `left:${Math.min(v, 50)}%;width:${Math.abs(v - 50)}%;animation-delay:${0.15 + i * 0.05}s` })), h("span", { class: v >= 50 ? "on" : "" }, b)); }));
    const tri = connus.map(([k, l]) => [k, l, m.valeurs[k]]).sort((a, b) => b[2] - a[2]), forts = key === "forces" ? 5 : 3;
    return h("div", { class: "ctx-bars" }, ...tri.map(([k, l, v], i) => barre(i, l, v, i < forts, prev?.valeurs[k])));
  }
  function modele([key, M]) {
    const ms = mesures(key), cur = ms.find((m) => m.id === choix[key]) || ms.at(-1), i = ms.indexOf(cur), prev = i > 0 ? ms[i - 1] : null;
    const type = cur.type ? h("div", { class: "ctx-grand" }, ...[...cur.type].map((c, j) => h("i", { style: `animation-delay:${0.15 + j * 0.07}s` }, c)),
      key === "enneagramme" ? h("small", {}, "sur 9 types") : null) : null;
    M.id = key;
    const sec = h("section", {}, h("h2", {}, M.titre.replace(/ de Schwartz$/, "")), type, dessin(key, M, cur, prev),
      h("div", { class: "ctx-meta", style: "margin-top:12px" }, src(cur.source), fdate(cur.date), cur.confiance != null ? `sûr à ${Math.round(cur.confiance * 100)} %` : null, prev && Object.keys(prev.valeurs).length ? `trait : ${fdate(prev.date)}` : null),
      ms.length > 1 ? h("div", { class: "ctx-dates" }, ...ms.map((m) => h("button", { type: "button", class: "ctx-lk" + (m === cur ? " on" : ""), onclick: () => { choix[key] = m.id; anime = true; const y = el.closest("main")?.scrollTop; render(); if (y != null) el.closest("main").scrollTop = y; } }, (m.type ? m.type + " · " : "") + fdate(m.date)))) : null,
      cur.note || cur.ref ? h("details", {}, h("summary", {}, "D'où ça vient"), cur.note ? h("p", {}, cur.note) : null, liens(cur.id) || (cur.ref ? h("p", {}, cur.ref) : null)) : null,
      JOUABLE.has(key) ? lk("Refaire", "refresh-cw", () => lancer(key), false, "jeu" + key) : lk("Nouveau résultat", "plus", () => discuter("resultat", key), false, "resultat" + key));
    return P(sec, "mesure:" + cur.id, "test", M.titre, `${cur.type ? cur.type + ". " : ""}${M.dims.filter(([k]) => cur.valeurs[k] != null).map(([k, l]) => `${l} ${Math.round(cur.valeurs[k])}`).join(", ")} (${fdate(cur.date)}, ${SRC[cur.source]})`);
  }
  function testsVue() {
    const blocs = Object.entries(data.modeles).filter(([k]) => mesures(k).length).map(modele);
    return [tete("Tes tests", "Les résultats tels quels, avec leur date."), ...(blocs.length ? blocs : [h("p", { class: "ctx-sous" }, "Aucun pour l'instant.")]), lk("Passer un test", "gamepad-2", () => go("jouer"), true)];
  }
  function temps() {
    const box = h("div", {}), t = data.traces, lab = (n) => (n.charAt(0).toUpperCase() + n.slice(1)).replace(/-/g, " ");
    let mois = null;
    for (const e of data.chronologie) {
      const [y, m, j] = e.date.split("-"), titre = m ? `${["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"][+m - 1]} ${y}` : y;
      if (titre !== mois) { mois = titre; box.append(h("div", { class: "ctx-mois" }, titre)); }
      const v = e.quoi === "mesure" ? VOIXDE[e.source] : e.quoi === "placement" ? e.voix : e.quoi === "jeu" ? "tendance" : e.quoi === "reaction" ? "pense" : null;
      box.append(P(h("div", { class: "ctx-ev" }, h("span", { class: "j" }, j ? +j + " " + MOIS[+m - 1] : ""), v ? marque(v) : point(), h("div", {}, e.titre, e.recit ? h("div", { class: "r" }, e.recit) : null)), "evenement:" + e.id, "moment", e.titre, `${e.titre} (${fdate(e.date)})${e.recit ? " : " + e.recit : ""}`));
    }
    const chiffre = (n, mot) => h("div", {}, h("b", {}, n), mot), max = Math.max(...(t?.projets || []).map((p) => p[1]), 1);
    return [tete("Au fil du temps", "Ce que tu as passé, dit et vécu."),
      h("div", {}, data.chronologie.length ? box : h("p", { class: "ctx-sous" }, "Rien encore."), lk("Raconter un moment", "plus", () => discuter("recit"), true, "recit")),
      t && t.jours.length ? h("section", {}, h("h2", {}, `Ces ${t.recul} derniers jours`),
        h("div", { class: "ctx-chiffres" }, chiffre(`${t.actifs}/${t.recul}`, "jours actifs"), chiffre(t.conversations, "conversations"), chiffre(t.taches_finies, "tâches finies")),
        h("div", { class: "ctx-graphe" }, jours(t.jours)),
        h("div", { class: "ctx-bars" }, ...t.projets.map(([p, n], i) => h("div", { class: "ctx-bar" + (i < 3 ? " fort" : "") }, h("span", { title: lab(p) }, lab(p)), h("div", { class: "t" }, h("i", { style: `width:${(n / max) * 100}%;animation-delay:${i * 0.05}s` })), h("b", {}, n)))),
        h("p", { class: "ctx-sous", style: "margin-top:12px" }, "Des faits comptés, jamais le contenu."), lk("Demande-moi ce que j'y lis", "message-circle", () => discuter("traces"), true, "traces")) : null];
  }
  function lu() {
    const L = data.fichiers, neufs = L.filter((f) => f.ou === "importe" && !f.lu && !f.apporte.length), servi = L.filter((f) => f.ou !== "brut" && (f.lu || f.apporte.length));
    const dispo = L.filter((f) => f.ou === "serveur" && !servi.includes(f)), brutes = L.filter((f) => f.ou === "brut");
    const groupe = (t, l) => (l.length ? h("section", {}, h("h2", {}, t), ...l.map(fichier)) : null);
    return [tete("Ce que j'ai lu", servi.some((f) => f.ou === "coffre") ? "Tes notes restent sur ton Mac : elles s'ouvrent quand il est relié." : "Ce qui a été réuni pour te comprendre."),
      btn("Me donner un fichier", "file-plus", choisirFichier, "ctx-btn sm", "import"),
      groupe("Pas encore lus", neufs), groupe("Ce qui a servi", servi), groupe("Je peux aussi lire", dispo),
      brutes.length ? h("details", { style: "margin-top:24px" }, h("summary", {}, "Les données brutes"), ...brutes.map(fichier)) : null];
  }
  function jouer() {
    boite2 = jeu ? jeuVue() : null;
    return [tete("Jouer ensemble", jeu ? null : "Chaque réponse précise ce que je comprends de toi."),
      boite2 || h("div", {}, ...data.alimenter.map((a) => { const i = ic(GENRE[a.genre]); i.style.color = "#d0577a";
        return h("button", { type: "button", class: "ctx-ligne-n", title: a.pourquoi, disabled: busy === "jeu" + a.id || busy === a.id || (busy === "import" && a.id === "fichier") ? true : null, onclick: () => lancer(a.id) }, i,
          h("b", {}, a.titre, h("div", { class: "ctx-sous", style: "font-weight:400" }, a.pourquoi)), h("i", {}, busy === "jeu" + a.id || busy === a.id ? "…" : a.duree)); }))];
  }

  function render() {
    if (!data) { root.replaceChildren(h("p", { class: error ? "ctx-err" : "ctx-sous", style: "text-align:center" }, error || "")); return; }
    const focus = document.activeElement?.classList.contains("ctx-in");
    root.classList.toggle("anim", anime); anime = false;
    const V = { toi, axes: axesVue, tests: testsVue, temps, lu, jouer };
    root.replaceChildren(vue ? h("div", { class: "ctx-vue" }, ...V[vue]().filter(Boolean), error ? h("p", { class: "ctx-err" }, error) : null) : accueil());
    if (focus) root.querySelector(".ctx-in")?.focus({ preventScroll: true });
    peindre();
  }

  // ---- sélectionner et en parler -------------------------------------------------------------------------
  let sel = [];             // éléments [data-p] ou extraits {extrait:true, ...info}
  let pop = null, bulle = null, tire = null, tapis = [], survol = null, tip = null;
  const info = (x) => (x.extrait ? x : (() => { const i = INFO.get(x); return { ...i, texte: i.texte || x.innerText?.replace(/\s+/g, " ").trim().slice(0, 900) || "" }; })());
  const boite = (x, cls) => { const r = x.getBoundingClientRect(), o = root.getBoundingClientRect(), m = x instanceof SVGElement || x.tagName === "SECTION" ? 2 : 4; const b = h("div", { class: cls, style: `left:${r.left - o.left - m}px;top:${r.top - o.top - m}px;width:${r.width + 2 * m}px;height:${r.height + 2 * m}px` }); root.append(b); return b; };
  function peindre() { tapis.forEach((b) => b.remove()); survol?.remove(); survol = null; tapis = sel.filter((x) => !x.extrait && x.isConnected).map((x) => boite(x, "ctx-sel")); }
  function poserSel(l, x, y) {
    sel = l; peindre(); bulle?.remove(); bulle = null;
    if (!sel.length || x == null || pop) return;
    bulle = h("button", { type: "button", class: "ctx-bulle", onclick: (e) => ouvrir(e.clientX, e.clientY) }, ic("message-circle"), sel.length > 1 ? `En parler (${sel.length})` : "En parler");
    document.body.append(bulle);
    bulle.style.left = Math.max(8, Math.min(x + 10, innerWidth - bulle.offsetWidth - 12)) + "px"; bulle.style.top = Math.max(8, Math.min(y + 14, innerHeight - 52)) + "px";
  }
  function fermer() { pop?.remove(); pop = null; poserSel([]); getSelection()?.removeAllRanges(); }
  function placerPop(x, y) { pop.style.left = Math.max(12, Math.min(x, innerWidth - pop.offsetWidth - 12)) + "px"; pop.style.top = Math.max(12, Math.min(y, innerHeight - pop.offsetHeight - 12)) + "px"; }
  function ouvrir(x, y, texte = "") {
    bulle?.remove(); bulle = null; tip?.remove(); tip = null; pop?.remove();
    const zone = h("textarea", { rows: 3, placeholder: "Qu'est-ce que ça t'évoque ? (facultatif)", "aria-label": "Ton message" }); zone.value = texte;
    const err = h("p", { class: "ctx-err", style: "display:none" }), go = h("button", { type: "button", class: "ctx-btn pri sm", onclick: () => envoyer() }, "Envoyer"), chips = h("div", { class: "ctx-chips" });
    const dessineChips = () => chips.replaceChildren(...sel.map((e, i) => { const n = info(e); return h("span", {}, h("em", { title: n.texte }, n.extrait ? `« ${n.texte} »` : n.titre), h("button", { type: "button", "aria-label": "Retirer", onclick: () => { sel.splice(i, 1); peindre(); if (!sel.length) return fermer(); dessineChips(); } }, "×")); }));
    dessineChips();
    const envoyer = async (forcer) => {
      if (go.disabled) return;
      const elements = sel.map(info).map(({ cle, type, titre, texte: t }) => ({ cle, type, titre, texte: t })), msg = zone.value.trim();
      go.disabled = true; go.textContent = "Iris choisit…"; err.style.display = "none";
      try {
        const r = await post("parler", { elements, texte: msg, ...(forcer ? { forcer } : {}) });
        if (!vivant) return;
        if (r.action === "tache") return void tacheNotee(r, elements, msg, x, y);
        fermer(); ctx.navigate("/sessions/" + r.id);
      } catch (e) { err.textContent = e.message; err.style.display = ""; go.disabled = false; go.textContent = "Envoyer"; }
    };
    zone.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); envoyer(); } });
    pop = h("div", { class: "ctx-pop", role: "dialog", "aria-label": "En parler avec Iris" }, chips, zone, err, h("div", { class: "bas" }, h("small", {}, "Iris reprend une discussion, en ouvre une ou note une tâche."), go));
    document.body.append(pop); placerPop(x, y); zone.focus({ preventScroll: true });
  }
  function tacheNotee(r, elements, msg, x, y) {
    const dit = h("p", {}, "Tâche notée : ", h("b", {}, r.titre), r.projet ? ` (projet ${r.projet.replace(/-/g, " ")})` : "");
    const annule = async () => { await post("annule-tache", { id: r.id }); };
    const box = h("div", { class: "ctx-pop", role: "status" }, dit, h("div", { class: "bas" },
      btn("Plutôt en discuter", "message-circle", async () => { try { await annule(); const d = await post("parler", { elements, texte: msg, forcer: "discussion" }); fermer(); ctx.navigate("/sessions/" + d.id); } catch (e) { dit.textContent = e.message; } }),
      btn("Annuler", null, async () => { try { await annule(); fermer(); } catch (e) { dit.textContent = e.message; } }, "ctx-btn sm ghost"), h("small", {}), btn("OK", null, fermer, "ctx-btn sm ghost")));
    pop.remove(); pop = box; document.body.append(box); placerPop(x, y);
  }

  const cible = (e) => (e.target instanceof Element ? e.target.closest("[data-p]") : null);
  const commande = (e) => e.target instanceof Element && e.target.closest("button,input,textarea,a,summary,label");
  const plus = (e) => (MAC ? e.metaKey : e.ctrlKey || e.metaKey) || e.shiftKey;
  // le pointeur est-il sur des lettres ? (là, glisser surligne du texte ; ailleurs, glisser entoure une zone)
  function surTexte(e) {
    if (e.target instanceof SVGElement) return false;
    const c = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null, r0 = !c && document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    const n = c ? c.offsetNode : r0?.startContainer;
    if (!n || n.nodeType !== 3) return false;
    const r = document.createRange(); r.selectNodeContents(n);
    return [...r.getClientRects()].some((q) => e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top && e.clientY <= q.bottom);
  }
  // ce que la zone voulait dire : les éléments couverts en grande partie, le plus grand l'emporte sur ses morceaux ;
  // si rien n'est vraiment couvert, les plus petits éléments touchés.
  function dansZone(z) {
    const part = (r) => { const w = Math.min(r.right, z.r) - Math.max(r.left, z.l), hh = Math.min(r.bottom, z.b) - Math.max(r.top, z.t); return w > 0 && hh > 0 ? (w * hh) / Math.max(r.width * r.height, 1) : 0; };
    const tous = [...root.querySelectorAll("[data-p]")].map((x) => [x, part(x.getBoundingClientRect())]).filter(([, p]) => p > 0), pris = tous.filter(([, p]) => p >= 0.6).map(([x]) => x);
    if (pris.length) return pris.filter((x) => !pris.some((q) => q !== x && q.contains(x)));
    const fins = tous.map(([x]) => x).filter((x, _, a) => !a.some((q) => q !== x && x.contains(q)));
    return fins.slice(0, 8);
  }
  function extrait() {
    const g = getSelection(), t = g?.toString().replace(/\s+/g, " ").trim();
    if (!t || t.length < 3 || !g.rangeCount || !root.contains(g.getRangeAt(0).commonAncestorContainer)) return null;
    const n = g.getRangeAt(0).commonAncestorContainer, pere = (n.nodeType === 1 ? n : n.parentElement).closest("[data-p]"), i = pere ? INFO.get(pere) : null;
    return { extrait: true, cle: i?.cle || "", type: "extrait" + (i ? " de " + i.type : ""), titre: i?.titre || "Extrait", texte: t.slice(0, 900) };
  }
  const libre = () => !places;

  const surDroit = (e) => {
    if (!libre() || (e.target instanceof Element && e.target.closest("input,textarea"))) return;
    tire = null;
    const x = extrait(), c = cible(e);
    if (x && !sel.some((q) => q.extrait && q.texte === x.texte)) poserSel([x]);
    else if (c && !sel.some((q) => q === c || (!q.extrait && q.contains(c)) || q.extrait)) poserSel([c]);
    if (!sel.length) return;
    e.preventDefault(); ouvrir(e.clientX, e.clientY);
  };
  const surTouche = (e) => {
    if (jeu && !jeu.fin && jeu.items[jeu.i] && !pop && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target instanceof Element && e.target.closest("input,textarea,[contenteditable]"))) {   // jouer au clavier
      const g = jeu, x = g.items[g.i], c = +e.key;
      const v = g.genre === "duel" ? (e.key === "ArrowLeft" ? (x.inverse ? 100 : 0) : e.key === "ArrowRight" ? (x.inverse ? 0 : 100) : null) : g.genre === "echelle" ? (c >= 1 && c <= g.max ? c : null) : ["oui", "depend", "non"][c - 1] ?? null;
      if (v != null) { e.preventDefault(); e.stopPropagation(); return void repondre(v); }
    } if (e.key === "Escape" && (pop || sel.length)) { e.preventDefault(); fermer(); } else if (e.key === "Enter" && sel.length && !pop && bulle && !commande(e)) { e.preventDefault(); const r = bulle.getBoundingClientRect(); ouvrir(r.left, r.top); } };
  let attente = 0;
  const surSelection = () => { if (!TOUCH) return; clearTimeout(attente); attente = setTimeout(() => { const x = extrait(); if (x && !pop) poserSel([x], 0, 0); }, 350); };
  const dehors = (e) => { if ((pop || sel.length) && e.button === 0 && !root.contains(e.target) && !pop?.contains(e.target) && !bulle?.contains(e.target)) fermer(); };
  const surTaille = () => peindre();
  // iPhone : le clavier recouvre le bas de l'écran, la fenêtre se pose au-dessus de lui
  const vv = window.visualViewport, clavier = () => pop?.style.setProperty("--kb", Math.max(0, innerHeight - vv.height - vv.offsetTop) + "px");
  if (TOUCH && vv) { vv.addEventListener("resize", clavier); vv.addEventListener("scroll", clavier); }
  // « En parler » : clic droit, appui long, ou un passage surligné. Un simple clic ne sélectionne rien.
  const surLache = (e) => {
    if (e.button !== 0 || pop || (e.target instanceof Element && e.target.closest("button,input,textarea,a,summary"))) return;
    const x = root.contains(e.target) ? extrait() : null;
    if (x) return poserSel([x], e.clientX, e.clientY);
    if (sel.length && !bulle?.contains(e.target)) poserSel([]);
  };
  root.addEventListener("contextmenu", surDroit);
  const ecoutes = [["mouseup", surLache], ["mousedown", dehors], ["keydown", surTouche], ["selectionchange", surSelection]];
  ecoutes.forEach(([n, f]) => document.addEventListener(n, f)); addEventListener("resize", surTaille);
  const retour = () => { if (vivant && location.pathname === "/x/contexte" && vueUrl() !== vue) arriver(vueUrl()); };
  const suivi = setInterval(retour, 200);   // retour du navigateur, clic sur « Contexte » dans la barre

  render();
  load();
  const timer = setInterval(load, 20000);   // une conversation en cours enregistre des choses : la page suit
  addEventListener("focus", load);
  return () => {
    vivant = false; vv?.removeEventListener("resize", clavier); vv?.removeEventListener("scroll", clavier); clearInterval(timer); clearInterval(suivi); clearTimeout(attente); removeEventListener("focus", load); removeEventListener("resize", surTaille);
    ecoutes.forEach(([n, f]) => document.removeEventListener(n, f)); pop?.remove(); bulle?.remove(); tip?.remove();
  };
}
