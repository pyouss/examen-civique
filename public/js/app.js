// Entraînement à l'examen civique : examens blancs, entraînement par thème,
// révision espacée (boîtes de Leitner) et bilans calculés à partir de l'historique.
const PASS_MARK = 32;
const EXAM_SECONDS = 45 * 60;
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30]; // délai avant de revoir une question selon sa boîte
const MASTERED_BOX = 3;
const DAY = 86400000;
// Connaissances : liste officielle du ministère (official.js). Mises en situation : non publiées, donc rédigées (questions.js).
// Les anciennes questions de connaissance rédigées restent connues pour afficher l'historique, mais ne sont plus tirées.
const ALL_QUESTIONS = [...OFFICIAL_QUESTIONS, ...QUESTIONS, ...SITUATIONS];
for (const q of ALL_QUESTIONS) if (q.s) q.n = q.t + "M";
const QBYID = Object.fromEntries(ALL_QUESTIONS.map((q) => [q.id, q]));
const POOL = ALL_QUESTIONS.filter((q) => q.o || q.s);
// Probabilité qu'une question donnée tombe à l'examen : k questions tirées parmi les n de sa notion.
const NOTION_POOL = Object.fromEntries(Object.keys(NOTIONS).map((n) => [n, POOL.filter((q) => q.n === n)]));
const drawChance = (q) => NOTIONS[q.n].k / NOTION_POOL[q.n].length;

let data = { attempts: [] };
let session = null;
let timerHandle = null;

const $app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// Questions « une parmi une catégorie » (colonies, peintres, îles…) : la bonne réponse et les 3 mauvaises
// sont tirées à chaque fois parmi a[0] + alt et a[1..3] + w, pour apprendre la catégorie et pas un seul nom.
const goods = (q) => [q.a[0], ...(q.alt || [])];
function drawChoices(q) {
  const good = shuffle(goods(q))[0];
  return { good, choices: shuffle([good, ...shuffle([...q.a.slice(1), ...(q.w || [])]).slice(0, 3)]) };
}
const isRight = (it) => it.chosen === it.good;
const goodList = (q) => esc(q.a[0]) + (q.alt ? ` <span class="muted">(ou : ${q.alt.map(esc).join(", ")})</span>` : "");
const fmtDate = (ts) => new Date(ts).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

// ---------- Stockage ----------
// L'historique complet est un seul fichier JSON, relu puis réécrit (PUT) à chaque session.
const DATA_URL = "/data/results.json";

async function fetchData() {
  const r = await fetch(DATA_URL, { cache: "no-store" });
  if (r.status === 404) return { attempts: [] };
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

// Sessions pas encore enregistrées sur le serveur : gardées dans le navigateur et renvoyées au prochain chargement.
const PENDING_KEY = "examen-civique-pending";
const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY)) || []; } catch { return []; } };
const writePending = (list) => { try { localStorage.setItem(PENDING_KEY, JSON.stringify(list)); } catch {} };

async function pushToServer(attempts) {
  // Relire avant d'écrire pour ne pas écraser une session faite dans un autre onglet.
  const fresh = await fetchData();
  const known = new Set(fresh.attempts.map((a) => a.id));
  fresh.attempts.push(...attempts.filter((a) => !known.has(a.id)));
  const r = await fetch(DATA_URL, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fresh) });
  if (!r.ok) throw new Error(r.status);
  return fresh;
}

// Version publique (GitHub Pages) : pas de serveur, l'historique reste dans ce navigateur.
const STATIC = location.hostname.endsWith("github.io");
const HISTORY_KEY = "examen-civique-history";
const readHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || { attempts: [] }; } catch { return { attempts: [] }; } };
const writeHistory = (d) => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify({ attempts: d.attempts })); } catch {} };

async function loadData() {
  if (STATIC) { data = readHistory(); return; }
  const pending = readPending();
  try {
    data = pending.length ? await pushToServer(pending) : await fetchData();
    writePending([]);
  } catch {
    data = { attempts: pending, offline: true };
  }
}

async function saveAttempt(attempt) {
  if (STATIC) { data.attempts.push(attempt); writeHistory(data); return; }
  const pending = [...readPending(), attempt];
  writePending(pending);
  try {
    data = await pushToServer(pending);
    writePending([]);
  } catch {
    data.attempts.push(attempt);
    data.offline = true;
    alert("Le serveur est injoignable : le résultat est gardé dans ce navigateur et sera enregistré automatiquement à la prochaine ouverture du site.");
  }
}

// ---------- Mémoire par question (Leitner) ----------
function questionStates() {
  const st = {};
  for (const q of POOL) st[q.id] = { box: 0, seen: 0, wrong: 0, last: 0 };
  const answers = data.attempts.flatMap((a) => a.answers.map((x) => ({ ...x, at: x.at || a.finishedAt })));
  answers.sort((a, b) => a.at - b.at);
  for (const x of answers) {
    const s = st[x.qid];
    if (!s) continue;
    s.seen++;
    s.last = x.at;
    if (x.correct) s.box = Math.min(s.box + 1, INTERVAL_DAYS.length - 1);
    else { s.box = 0; s.wrong++; }
  }
  return st;
}

const isDue = (s, now = Date.now()) => s.seen > 0 && now - s.last >= INTERVAL_DAYS[s.box] * DAY;

// ---------- Construction des sessions ----------
// Tous les tirages passent d'abord par les questions jamais vues, puis par les moins vues
// (et, à égalité, celles vues il y a le plus longtemps), pour couvrir toute la liste au plus vite.
const freshFirst = (list, st) => shuffle(list).sort((a, b) => st[a.id].seen - st[b.id].seen || st[a.id].last - st[b.id].last);

// Comme l'examen officiel (arrêté du 10/10/2025, art. 3) : un nombre fixe de questions par notion,
// choisies dans chaque notion parmi les questions jamais vues d'abord.
function buildExam() {
  const st = questionStates();
  return Object.entries(NOTIONS).flatMap(([n, x]) => freshFirst(NOTION_POOL[n], st).slice(0, x.k));
}

// Session sur une notion : ce qui n'est pas maîtrisé, les questions jamais vues en premier.
function buildNotion(n) {
  const st = questionStates();
  const qs = freshFirst(NOTION_POOL[n], st).sort((a, b) => (st[a.id].box >= MASTERED_BOX) - (st[b.id].box >= MASTERED_BOX) || (st[a.id].seen > 0) - (st[b.id].seen > 0) || st[a.id].box - st[b.id].box);
  return shuffle(qs.slice(0, 15));
}

// Nouvelles questions : jamais vues d'abord, puis jamais réussies ; les plus probables à l'examen en premier.
function buildCoverage() {
  const st = questionStates();
  const todo = POOL.filter((q) => st[q.id].box === 0);
  return shuffle(shuffle(todo).sort((a, b) => (st[a.id].seen > 0) - (st[b.id].seen > 0) || drawChance(b) - drawChance(a)).slice(0, 20));
}

function buildTheme(theme) {
  const st = questionStates();
  return shuffle(freshFirst(POOL.filter((q) => q.t === theme), st).slice(0, 12));
}

// Révision : au plus 8 questions à revoir (mémoire) et le reste en questions jamais vues (couverture).
const REVISION_DUE_MAX = 8;
function buildRevision() {
  const st = questionStates();
  // À échéance égale, priorité aux questions qui ont le plus de chances de tomber (notion à petite liste).
  const due = POOL.filter((q) => isDue(st[q.id])).sort((a, b) => st[a.id].box - st[b.id].box || drawChance(b) - drawChance(a) || st[b.id].wrong - st[a.id].wrong);
  const unseen = shuffle(POOL.filter((q) => st[q.id].seen === 0)).sort((a, b) => drawChance(b) - drawChance(a));
  const rest = POOL.filter((q) => st[q.id].seen > 0 && !isDue(st[q.id])).sort((a, b) => st[a.id].box - st[b.id].box);
  const dueTake = due.slice(0, Math.max(REVISION_DUE_MAX, 20 - unseen.length));
  return shuffle([...dueTake, ...unseen, ...due.slice(dueTake.length), ...rest].slice(0, 20));
}

// ---------- Marathon : les questions les plus risquées, d'affilée, jusqu'à ce qu'on s'arrête ----------
// Taux de réussite par notion, lissé vers 70 % tant qu'il y a peu de réponses (estimation pour les questions jamais vues).
function notionAccuracy() {
  const tally = {};
  for (const a of data.attempts) for (const x of a.answers) {
    const n = QBYID[x.qid]?.n; if (!n) continue;
    (tally[n] ||= { ok: 0, all: 0 }); tally[n].all++; if (x.correct) tally[n].ok++;
  }
  return Object.fromEntries(Object.keys(NOTIONS).map((n) => { const t = tally[n] || { ok: 0, all: 0 }; return [n, (t.ok + 0.7 * 5) / (t.all + 5)]; }));
}
// Risque de perdre un point sur une question = chance qu'elle tombe × chance de se tromper (d'après votre historique).
function questionRisk(q, st, acc) {
  const s = st[q.id];
  const p = !s.seen ? acc[q.n] : s.box === 0 ? 0.35 : s.box < MASTERED_BOX ? Math.max(0.45, 0.85 - 0.15 * s.wrong) : 0.95;
  return drawChance(q) * (1 - p);
}
const MARATHON_SIZE = 80, MARATHON_RETRY_GAP = 4, MARATHON_MAX_RETRIES = 2;
function buildMarathon() {
  const st = questionStates(), acc = notionAccuracy();
  return POOL.filter((q) => st[q.id].box < MASTERED_BOX)
    .map((q) => ({ q, r: questionRisk(q, st, acc) * (0.85 + 0.3 * Math.random()) })) // un peu de hasard pour varier l'ordre
    .sort((a, b) => b.r - a.r).slice(0, MARATHON_SIZE).map((x) => x.q);
}
function marathonStats(s) {
  const done = s.items.filter((x) => x.checked);
  let streak = 0; for (let i = done.length - 1; i >= 0 && isRight(done[i]); i--) streak++;
  return { done: done.length, ok: done.filter(isRight).length, streak, retries: s.items.slice(s.index + 1).filter((x) => x.retry).length };
}

function startSession(mode, theme) {
  const qs = mode === "exam" ? buildExam() : mode === "theme" ? buildTheme(theme) : mode === "notion" ? buildNotion(theme)
    : mode === "coverage" ? buildCoverage() : mode === "marathon" ? buildMarathon() : buildRevision();
  if (!qs.length) { alert("Rien à travailler ici pour l'instant."); return; }
  const st = questionStates();
  session = {
    mode, theme, startedAt: Date.now(), index: 0,
    items: qs.map((q) => ({ q, fresh: !st[q.id].seen, ...drawChoices(q), chosen: null, shownAt: 0, timeMs: 0, at: 0 })),
    revealed: false,
  };
  if (mode === "exam") {
    session.deadline = Date.now() + EXAM_SECONDS * 1000;
    timerHandle = setInterval(tick, 1000);
  }
  location.hash = "#/quiz";
  render();
}

function tick() {
  const left = Math.max(0, Math.round((session.deadline - Date.now()) / 1000));
  const el = document.querySelector(".timer");
  if (el) { el.textContent = "⏱ " + fmtTime(left); el.classList.toggle("low", left < 300); }
  if (left === 0) finishSession();
}

async function finishSession() {
  clearInterval(timerHandle);
  const s = session;
  const now = Date.now();
  const attempt = {
    id: "a" + now,
    mode: s.mode,
    theme: s.theme || null,
    startedAt: s.startedAt,
    finishedAt: now,
    durationSec: Math.round((now - s.startedAt) / 1000),
    // Marathon : on n'enregistre que les questions réellement corrigées (on peut s'arrêter n'importe quand).
    answers: (s.mode === "marathon" ? s.items.filter((it) => it.checked) : s.items).map((it) => ({
      qid: it.q.id,
      theme: it.q.t,
      notion: it.q.n,
      situation: !!it.q.s,
      chosen: it.chosen,
      correct: isRight(it),
      good: it.good,
      timeMs: it.timeMs,
      at: it.at || now,
    })),
  };
  attempt.score = attempt.answers.filter((a) => a.correct).length;
  attempt.total = attempt.answers.length;
  await saveAttempt(attempt);
  syncNow(); // en arrière-plan : la session part aussi vers les autres appareils
  session = null;
  location.hash = "#/resultat/" + attempt.id;
}

// ---------- Vues ----------
const EXAM_DATE = new Date(2026, 11, 21, 13, 30);
function daysLeftBanner() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = Math.round((new Date(EXAM_DATE).setHours(0, 0, 0, 0) - today) / DAY); // jours calendaires
  return d >= 0 ? `<p><b>Examen réel : lundi 21 décembre, 13 h 30</b> <span class="muted">· J-${d}</span></p>` : "";
}

function modeName(a) {
  return a.mode === "exam" ? "Examen blanc" : a.mode === "theme" ? "Thème : " + THEMES[a.theme].name
    : a.mode === "notion" ? "Notion : " + NOTIONS[a.theme].name : a.mode === "coverage" ? "Parcours complet" : a.mode === "marathon" ? "Marathon" : "Révision";
}

// Estimation grossière de la probabilité de réussir chaque question, d'après son historique.
const pCorrect = (s) => (!s.seen ? 0.5 : s.box === 0 ? 0.4 : s.box < MASTERED_BOX ? 0.8 : 0.95);
const notionExpected = (n, st) => NOTIONS[n].k * NOTION_POOL[n].reduce((t, q) => t + pCorrect(st[q.id]), 0) / NOTION_POOL[n].length;
const expectedScore = (st) => Object.keys(NOTIONS).reduce((t, n) => t + notionExpected(n, st), 0);

function viewProgramme() {
  const st = questionStates();
  const rows = Object.entries(THEMES).map(([t, th]) => {
    const ns = Object.entries(NOTIONS).filter(([, x]) => x.t === t);
    return `<h2>${th.name} <span class="muted" style="font-weight:400;font-size:.9rem">· ${th.exam} questions à l'examen</span></h2>
      <div class="card"><table class="prog"><tr><th>Notion</th><th>Tirées / liste</th><th>Chance par question</th><th>Vues</th><th>Maîtrisées</th><th>Points attendus</th><th></th></tr>
      ${ns.map(([n, x]) => {
        const qs = NOTION_POOL[n];
        const seen = qs.filter((q) => st[q.id].seen).length, mast = qs.filter((q) => st[q.id].box >= MASTERED_BOX).length;
        return `<tr><td>${x.name}</td><td>${x.k} / ${qs.length}</td><td>${qs.length ? Math.round((100 * x.k) / qs.length) : 0} %</td>
          <td>${seen}/${qs.length}</td><td>${mast}/${qs.length}</td><td>${notionExpected(n, st).toFixed(1)} / ${x.k}</td>
          <td style="white-space:nowrap"><button data-start="notion" data-notion="${n}">S'entraîner</button> <a href="#/fiche/${n}">questions</a>${LBYN[n] ? ` · <a href="#/cours/${n}">cours</a>` : ""}</td></tr>`;
      }).join("")}</table></div>`;
  }).join("");
  return `<h1>Programme officiel et tirage</h1>
    <p class="muted">L'arrêté du 10 octobre 2025 (art. 3) impose à chaque candidat un nombre fixe de questions par notion. Les questions officielles sont tirées dans la liste « naturalisation » du ministère (12/12/2025) ; les mises en situation ne sont pas publiées, celles-ci sont rédigées pour l'entraînement. Une question d'une notion à petite liste a plus de chances de tomber : la révision en tient compte.</p>
    <div class="kpis" style="margin:14px 0">
      <div class="card kpi"><div class="v">${POOL.filter((q) => st[q.id].seen).length}/${POOL.length}</div><div class="l">Questions déjà vues</div></div>
      <div class="card kpi"><div class="v">${POOL.filter((q) => st[q.id].box >= MASTERED_BOX).length}/${POOL.length}</div><div class="l">Maîtrisées</div></div>
      <div class="card kpi"><div class="v">${expectedScore(st).toFixed(1)}</div><div class="l">Score attendu estimé (seuil 32)</div></div>
    </div>
    <p class="muted" style="font-size:.85rem">Score attendu : jamais vue = 50 %, ratée la dernière fois = 40 %, en cours = 80 %, maîtrisée = 95 % de chances de réussite. C'est une estimation.</p>
    ${rows}`;
}

function viewFiche(n) {
  const x = NOTIONS[n];
  if (!x) return "<p>Notion inconnue.</p>";
  const st = questionStates();
  const badge = (s) => (!s.seen ? '<span class="tag">jamais vue</span>' : s.box >= MASTERED_BOX ? '<span class="tag off">maîtrisée</span>' : s.box === 0 ? '<span class="tag sit">à revoir</span>' : '<span class="tag">en cours</span>');
  return `<h1>Fiche : ${x.name}</h1>
    <p class="muted">${THEMES[x.t].name} · ${x.k} question(s) tirée(s) parmi ${NOTION_POOL[n].length}. Toutes les questions avec la bonne réponse.</p>
    <div class="actions"><button onclick="location.hash='#/programme'">← Programme</button><button class="primary" data-start="notion" data-notion="${n}">S'entraîner sur cette notion</button></div>
    <div class="card" style="margin-top:12px">${NOTION_POOL[n].map((q) => `<div class="review-item">${badge(st[q.id])}<b>${esc(q.q)}</b><br>
      <span class="pass">${goodList(q)}</span><div class="muted" style="font-size:.9rem">${esc(q.e)}</div></div>`).join("")}</div>`;
}

// ---------- Cours racontés et fiches ----------
const LBYN = Object.fromEntries(LESSONS.map((l) => [l.n, l]));
const READ_KEY = "examen-civique-cours-lus";
const readLessons = () => { try { return JSON.parse(localStorage.getItem(READ_KEY)) || {}; } catch { return {}; } };
const markRead = (n) => { const r = readLessons(); r[n] = Date.now(); try { localStorage.setItem(READ_KEY, JSON.stringify(r)); } catch {} };
// Mise en forme minimale : paragraphes séparés par une ligne vide, **gras**.
const inline = (txt) => esc(txt).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
// Paragraphes séparés par une ligne vide ; les lignes « - … » deviennent une liste à puces.
const md = (txt) => String(txt).split(/\n\s*\n/).map((p) => {
  const lines = p.split("\n"), out = [];
  let list = [];
  const flush = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`); list = []; };
  for (const l of lines) {
    const m = l.match(/^\s*[-•]\s+(.*)/);
    if (m) list.push(m[1]);
    else { flush(); if (l.trim()) out.push(`<p>${inline(l)}</p>`); }
  }
  flush();
  return out.join("");
}).join("");

function viewCours() {
  const st = questionStates(), lus = readLessons();
  if (!LESSONS.length) return "<h1>Cours</h1><p class='muted'>Les cours arrivent bientôt.</p>";
  return `<h1>Cours racontés</h1>
    <p class="muted">Un mini-cours par notion du programme : une histoire pour comprendre, une fiche en cartes pour retenir, puis un quiz.</p>
    <a class="card mode lesson-card flash-promo" href="#/fiches"><h3>🃏 Fiches éclair</h3><p>Les questions de tous les cours, une carte à la fois : tu réponds de tête, tu retournes, tu dis si tu savais. Parfait pour 5 minutes dans le métro.</p></a>
    ${Object.entries(THEMES).map(([t, th]) => `<h2>${th.name}</h2><div class="grid">${LESSONS.filter((l) => NOTIONS[l.n].t === t).map((l) => {
      const qs = NOTION_POOL[l.n] || [], mast = qs.filter((q) => st[q.id].box >= MASTERED_BOX).length;
      return `<a class="card mode lesson-card" href="#/cours/${l.n}"><div class="muted" style="font-size:.8rem">${NOTIONS[l.n].name} · ${NOTIONS[l.n].k} question(s) à l'examen</div>
        <h3>${esc(l.title)}</h3><p>${lus[l.n] ? "✅ lu" : "📖 à lire"} · ⏱ ${readMinutes(l)} min · ⭐ ${mast}/${qs.length}</p></a>`;
    }).join("")}</div>`).join("")}`;
}

// ---------- Médias des cours : photos et cartes (Wikimedia Commons), frises, schémas, tableaux ----------
const commonsUrl = (file, w = 960) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(String(file).replace(/^File:/, ""))}?width=${w}`;
const commonsPage = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(String(file).replace(/^File:/, ""))}`;
function mediaHtml(m) {
  if (!m) return "";
  if (m.type === "image") return `<figure class="media img ${m.wide ? "wide" : ""} ${m.map ? "map" : ""}">
      <a href="${commonsPage(m.file)}" target="_blank" rel="noopener"><img loading="lazy" src="${commonsUrl(m.file, m.map ? 900 : 640)}" alt="${esc(m.alt || m.caption || "")}"></a>
      <figcaption>${inline(m.caption || "")}${m.credit ? `<span class="credit">${esc(m.credit)}${m.license ? ` · ${esc(m.license)}` : ""} · Wikimedia Commons</span>` : ""}</figcaption></figure>`;
  if (m.type === "timeline") return `<div class="media timeline">${m.title ? `<div class="mtitle">${esc(m.title)}</div>` : ""}<ol>${(m.items || []).map((x) =>
      `<li><span class="tl-d">${esc(x.d)}</span><span class="tl-t">${inline(x.t)}</span>${x.x ? `<span class="tl-x">${inline(x.x)}</span>` : ""}</li>`).join("")}</ol></div>`;
  if (m.type === "boxes") return `<div class="media boxes-d">${m.title ? `<div class="mtitle">${esc(m.title)}</div>` : ""}<div class="bx ${m.flow ? "flow" : ""}">${(m.items || []).map((x) =>
      `<div class="bx-i"><div class="bx-h">${x.i ? `<span>${esc(x.i)}</span>` : ""}${esc(x.t)}</div>${(x.lines || []).map((l) => `<div class="bx-l">${inline(l)}</div>`).join("")}</div>`).join(m.flow ? '<div class="bx-arrow">→</div>' : "")}</div>${m.note ? `<div class="mnote">${inline(m.note)}</div>` : ""}</div>`;
  if (m.type === "table") return `<div class="media tbl">${m.title ? `<div class="mtitle">${esc(m.title)}</div>` : ""}<table><tr>${(m.head || []).map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${(m.rows || []).map((r) =>
      `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  return "";
}
// Corps d'une partie : un paragraphe « [[0]] » place le média n°0 à cet endroit ; les autres vont à la fin.
function sectionBody(x) {
  const media = x.media || [], placed = new Set();
  const html = String(x.body).split(/\n\s*\n/).map((p) => {
    const m = p.trim().match(/^\[\[(\d+)\]\]$/);
    if (m) { placed.add(+m[1]); return mediaHtml(media[+m[1]]); }
    return md(p);
  }).join("");
  return html + media.filter((_, k) => !placed.has(k)).map(mediaHtml).join("");
}

const readMinutes = (l) => Math.max(2, Math.round(l.sections.reduce((t, x) => t + x.body.split(/\s+/).length, 0) / 200));
let guessMode = false; // fiches : réponses cachées, un clic pour révéler

// Carte : une vraie question ; en mode devinette, la réponse est cachée jusqu'au clic.
const cardHtml = (c, i, note) => `<div class="qcard ${guessMode ? "hidden" : ""}" data-flip="${i}">
  <div class="qq"><span class="fi">${esc(c.i || "❓")}</span><span>${esc(c.q || c.k || "")}</span></div>
  <div class="qa"><b>${esc(c.a || c.v || "")}</b>${c.x ? `<span>${esc(c.x)}</span>` : ""}</div>
  <button class="reveal" data-flipbtn="${i}">Voir la réponse</button>${note ? `<div class="fn">${note}</div>` : ""}</div>`;

function guessBar(total) {
  return `<div class="guessbar"><label class="switch"><input type="checkbox" data-guess ${guessMode ? "checked" : ""}> 🙈 Mode devinette</label>
    ${guessMode ? `<span class="muted" id="guess-count">0/${total} révélées</span><button data-reveal-all>Tout révéler</button>` : '<span class="muted">Active-le pour cacher les réponses et te tester.</span>'}</div>`;
}

function viewLesson(n, tab) {
  const l = LBYN[n];
  if (!l) return "<p>Cours introuvable.</p>";
  const i = LESSONS.indexOf(l), prev = LESSONS[i - 1], next = LESSONS[i + 1];
  const st = questionStates(), qs = NOTION_POOL[n] || [], mast = qs.filter((q) => st[q.id].box >= MASTERED_BOX).length;
  const lu = readLessons()[n];
  tab = tab === "fiche" ? "fiche" : "histoire";
  const cards = l.cards || [];
  const story = `
    <nav class="toc">${l.sections.map((x, k) => `<a href="#/cours/${n}/histoire" data-toc="${k}">${esc(x.h)}</a>`).join("")}</nav>
    ${l.sections.map((x, k) => `<section class="lesson" id="sec-${k}"><div class="secnum">Partie ${k + 1} sur ${l.sections.length}</div><h2>${esc(x.h)}</h2>${sectionBody(x)}
      ${x.key ? `<div class="key">💡 <b>À retenir :</b> ${inline(x.key)}</div>` : ""}</section>`).join("")}
    <div class="card next-step"><b>Fini ?</b> Passe à la fiche : ${cards.length} questions pour vérifier que tu as retenu l'essentiel.
      <div class="actions"><button data-markread="${n}">${lu ? "✅ Lu" : "Marquer comme lu"}</button><a class="btn primary" href="#/cours/${n}/fiche">🃏 Voir la fiche →</a></div></div>`;
  const fiche = `
    ${guessBar(cards.length)}
    <div class="qgrid">${cards.map((c, k) => cardHtml(c, k)).join("")}</div>
    ${l.pieges && l.pieges.length ? `<div class="card tipbox warn-box"><h3>⚠️ Pièges</h3><ul>${l.pieges.map((x) => `<li>${inline(x)}</li>`).join("")}</ul></div>` : ""}
    ${l.memo && l.memo.length ? `<div class="card tipbox memo-box"><h3>🧠 Astuces</h3><ul>${l.memo.map((x) => `<li>${inline(x)}</li>`).join("")}</ul></div>` : ""}
    <div class="card next-step"><b>Prêt ?</b> ${qs.length} questions dans cette notion, ${mast} maîtrisées.
      <div class="actions"><a class="btn" href="#/fiche/${n}">Toutes les questions</a><button class="primary" data-start="notion" data-notion="${n}">✅ QCM sur cette notion</button></div></div>`;
  return `<p class="crumb"><a href="#/cours">← Tous les cours</a> · ${THEMES[NOTIONS[n].t].name}</p>
    <h1>${esc(l.title)}</h1>
    <p class="meta"><span>⏱ ${readMinutes(l)} min</span><span>🎯 ${NOTIONS[n].k} question(s) à l'examen</span><span>⭐ ${mast}/${qs.length} maîtrisées</span>${lu ? "<span>✅ lu</span>" : ""}</p>
    ${l.intro && tab === "histoire" ? `<p class="lesson-intro">${inline(l.intro)}</p>` : ""}
    ${l.goals && l.goals.length && tab === "histoire" ? `<div class="goals"><b>🎯 Dans ce cours, tu vas découvrir</b><ul>${l.goals.map((g) => `<li>${inline(g)}</li>`).join("")}</ul></div>` : ""}
    <div class="tabs"><a href="#/cours/${n}/histoire" class="${tab === "histoire" ? "on" : ""}">📖 Histoire</a><a href="#/cours/${n}/fiche" class="${tab === "fiche" ? "on" : ""}">🃏 Fiche</a>
      <button class="tab-quiz" data-start="notion" data-notion="${n}">✅ Quiz</button></div>
    ${tab === "histoire" ? story : fiche}
    <div class="pager">${prev ? `<a href="#/cours/${prev.n}">← ${esc(prev.title)}</a>` : "<span></span>"}${next ? `<a href="#/cours/${next.n}">${esc(next.title)} →</a>` : ""}</div>`;
}

// Fiches éclair : un paquet de cartes, une à la fois. « Je savais » ou « À revoir », puis on recommence avec les ratées.
let deck = null;
function newDeck(theme, only) {
  const all = LESSONS.flatMap((l) => (l.cards || []).map((c) => ({ ...c, n: l.n })));
  const pool = only || all.filter((c) => !theme || NOTIONS[c.n].t === theme);
  deck = { theme, cards: shuffle(pool), i: 0, shown: false, ok: [], ko: [] };
}
function viewFlash() {
  if (!deck) newDeck("");
  const d = deck, c = d.cards[d.i];
  const chips = `<div class="chips"><button class="${!d.theme ? "on" : ""}" data-flashtheme="">Tout</button>${Object.entries(THEMES).map(([t, th]) =>
    `<button class="${d.theme === t ? "on" : ""}" data-flashtheme="${t}">${th.name}</button>`).join("")}</div>`;
  if (!c) return `<h1>🃏 Fiches éclair</h1>${chips}
    <div class="card deck-end"><div class="result-score">${d.ok.length}/${d.cards.length}</div><p>cartes que tu savais déjà.</p>
      <div class="actions" style="justify-content:center">${d.ko.length ? `<button class="primary" data-deck-retry>🔁 Revoir les ${d.ko.length} à revoir</button>` : ""}<button data-flashtheme="${d.theme}">Nouveau paquet</button></div></div>`;
  return `<h1>🃏 Fiches éclair</h1>${chips}
    <div class="deck-progress"><span>Carte ${d.i + 1} / ${d.cards.length}</span><span>✅ ${d.ok.length} · 🔁 ${d.ko.length}</span></div>
    <div class="progress"><div style="width:${pct(d.i, d.cards.length)}%"></div></div>
    <div class="card deck-card">
      <div class="muted deck-notion">${esc(NOTIONS[c.n].name)}</div>
      <div class="deck-emoji">${esc(c.i || "❓")}</div>
      <div class="deck-q">${esc(c.q || c.k)}</div>
      ${d.shown ? `<div class="deck-a"><b>${esc(c.a || c.v)}</b>${c.x ? `<p>${esc(c.x)}</p>` : ""}<a href="#/cours/${c.n}/histoire">Revoir le cours →</a></div>
        <div class="deck-actions"><button class="ko" data-deck="ko">🔁 À revoir</button><button class="ok" data-deck="ok">✅ Je savais</button></div>`
      : `<div class="deck-actions"><button class="primary big" data-deck="show">Voir la réponse</button></div>`}
    </div>
    <p class="muted" style="text-align:center;font-size:.85rem">Réponds dans ta tête avant de retourner la carte.</p>`;
}

// ---------- Jeu des dates ----------
// Trois modes : « avant ou après », « quelle année », « remets dans l'ordre ». Données : content/dates.json.
const yr = (d) => Math.floor(d.y);
const GAME_KEY = "examen-civique-jeu-dates";
const readBest = () => { try { return JSON.parse(localStorage.getItem(GAME_KEY)) || {}; } catch { return {}; } };
const saveBest = (k, v) => { const b = readBest(); if (!(b[k] >= v)) { b[k] = v; try { localStorage.setItem(GAME_KEY, JSON.stringify(b)); } catch {} } };
let game = { mode: "vs", examOnly: false };
const gamePool = () => DATES.filter((d) => !game.examOnly || d.exam);
const pickDistinctYears = (n) => {
  const out = [], seen = new Set();
  for (const d of shuffle(gamePool())) if (!seen.has(yr(d))) { seen.add(yr(d)); out.push(d); if (out.length === n) break; }
  return out;
};
function newRound() {
  const g = game;
  g.feedback = null;
  if (g.mode === "vs") { g.pair = pickDistinctYears(2); }
  else if (g.mode === "year") {
    g.item = shuffle(gamePool())[0];
    const y = yr(g.item), opts = new Set([y]);
    const near = shuffle([-1, 1, -2, 2, -3, 3, -5, 5, -10, 10, -11, 11, -20, 20, -25, 25]);
    for (const k of near) { if (opts.size === 4) break; if (y + k <= 2026) opts.add(y + k); }
    g.opts = shuffle([...opts]);
  } else { g.items = pickDistinctYears(5); g.picked = []; }
}
function startGame(mode) { game.mode = mode; game.score = 0; game.total = 0; game.streak = 0; newRound(); render(); }

function viewDates() {
  const g = game, best = readBest();
  if (g.total === undefined) { g.score = 0; g.total = 0; g.streak = 0; newRound(); }
  const tabs = [["vs", "⚖️ Avant ou après ?"], ["year", "🔢 Quelle année ?"], ["order", "🧩 Remets dans l'ordre"]];
  const head = `<h1>🗓️ Jeu des dates</h1>
    <p class="muted">${DATES.length} événements du programme, dont ${DATES.filter((d) => d.exam).length} ⭐ demandés dans la liste officielle.</p>
    <div class="chips">${tabs.map(([m, l]) => `<button class="${g.mode === m ? "on" : ""}" data-game="${m}">${l}</button>`).join("")}</div>
    <div class="guessbar"><label class="switch"><input type="checkbox" data-examonly ${g.examOnly ? "checked" : ""}> ⭐ Seulement les dates de l'examen</label>
      <span class="muted">Score ${g.score}/${g.total}${g.mode === "vs" ? ` · série ${g.streak} · record ${best.vs || 0}` : ""}</span></div>`;
  const star = (d) => (d.exam ? ' <span title="Demandé à l\'examen">⭐</span>' : "");
  const fb = g.feedback ? `<div class="game-fb ${g.feedback.ok ? "ok" : "ko"}">${g.feedback.ok ? "✅ Bravo !" : "❌ Raté."} ${g.feedback.html}</div>
      <div class="deck-actions"><button class="primary big" data-game-next>Suivant →</button></div>` : "";
  let body = "";
  if (g.mode === "vs") {
    const [a, b] = g.pair;
    body = `<p class="game-q">Lequel s'est passé <b>en premier</b> ?</p>
      <div class="vs">${[a, b].map((d, k) => `<button class="vs-card ${g.feedback ? (d === g.feedback.first ? "right" : "wrong") : ""}" data-vs="${k}" ${g.feedback ? "disabled" : ""}>
        <span class="vs-t">${esc(d.t)}${star(d)}</span>${g.feedback ? `<span class="vs-d">${esc(d.d)}</span>` : ""}</button>`).join('<div class="vs-or">ou</div>')}</div>`;
  } else if (g.mode === "year") {
    const d = g.item;
    body = `<p class="game-q">En quelle année ?</p><div class="card game-event">${esc(d.t)}${star(d)}</div>
      <div class="year-opts">${g.opts.map((y) => `<button class="${g.feedback ? (y === yr(d) ? "right" : y === g.feedback.chosen ? "wrong" : "") : ""}" data-year="${y}" ${g.feedback ? "disabled" : ""}>${y}</button>`).join("")}</div>`;
  } else {
    const done = g.picked.length === g.items.length;
    body = `<p class="game-q">Touche les événements <b>du plus ancien au plus récent</b>.</p>
      <div class="order">${g.items.map((d, k) => {
        const pos = g.picked.indexOf(k);
        const right = done && [...g.items].sort((x, y) => x.y - y.y)[pos] === d;
        return `<button class="order-i ${pos >= 0 ? "picked" : ""} ${done ? (right ? "right" : "wrong") : ""}" data-order="${k}" ${pos >= 0 || done ? "disabled" : ""}>
          <span class="order-n">${pos >= 0 ? pos + 1 : ""}</span><span>${esc(d.t)}${star(d)}${done ? `<span class="vs-d">${esc(d.d)}</span>` : ""}</span></button>`;
      }).join("")}</div>
      ${g.picked.length && !done ? '<div class="deck-actions"><button data-order-undo>↩︎ Annuler le dernier</button></div>' : ""}`;
  }
  return head + `<div class="game">${body}${fb}</div>`;
}

function gameExplain(list) {
  return `<ul class="game-x">${list.map((d) => `<li><b>${esc(d.d)}</b> : ${esc(d.t)}${d.x ? ` <span class="muted">— ${esc(d.x)}</span>` : ""} <a href="#/cours/${d.n}/histoire">cours</a></li>`).join("")}</ul>`;
}

function gameClick(b) {
  const g = game;
  if (b.dataset.game) return startGame(b.dataset.game);
  if (b.dataset.gameNext !== undefined) { newRound(); return render(); }
  if (b.dataset.vs !== undefined) {
    const [a, c] = g.pair, first = a.y < c.y ? a : c, ok = g.pair[+b.dataset.vs] === first;
    g.total++; if (ok) { g.score++; g.streak++; saveBest("vs", g.streak); } else g.streak = 0;
    g.feedback = { ok, first, html: gameExplain([...g.pair].sort((x, y) => x.y - y.y)) };
  } else if (b.dataset.year) {
    const chosen = +b.dataset.year, ok = chosen === yr(g.item);
    g.total++; if (ok) g.score++;
    g.feedback = { ok, chosen, html: gameExplain([g.item]) };
  } else if (b.dataset.order !== undefined) {
    g.picked.push(+b.dataset.order);
    if (g.picked.length === g.items.length) {
      const sorted = [...g.items].sort((x, y) => x.y - y.y);
      const good = g.picked.filter((k, pos) => g.items[k] === sorted[pos]).length;
      g.total++; if (good === g.items.length) g.score++;
      g.feedback = { ok: good === g.items.length, html: `${good}/${g.items.length} bien placés.` + gameExplain(sorted) };
    }
  } else if (b.dataset.orderUndo !== undefined) g.picked.pop();
  else return false;
  render();
  return true;
}

// ---------- Export / import de l'historique (pour passer d'un appareil à l'autre) ----------
function exportHistory() {
  const blob = new Blob([JSON.stringify({ attempts: data.attempts }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `examen-civique-historique-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}

async function importHistory(file) {
  let incoming;
  try { incoming = JSON.parse(await file.text()).attempts; } catch { incoming = null; }
  if (!Array.isArray(incoming)) return alert("Fichier non reconnu.");
  const known = new Set(data.attempts.map((a) => a.id));
  const fresh = incoming.filter((a) => a && a.id && Array.isArray(a.answers) && !known.has(a.id));
  if (!fresh.length) return alert("Aucune nouvelle session dans ce fichier.");
  await addAttempts(fresh);
  alert(`${fresh.length} session(s) ajoutée(s).`);
  render();
  syncAndRefresh();
}

// Ajoute des sessions venues d'ailleurs (fichier, autre appareil) au stockage de ce site.
async function addAttempts(list) {
  if (STATIC) { data.attempts.push(...list); data.attempts.sort((a, b) => a.finishedAt - b.finishedAt); writeHistory(data); return; }
  writePending([...readPending(), ...list]);
  await loadData();
}

// ---------- Synchronisation entre appareils (Gist GitHub secret) ----------
// Chaque appareil fusionne son historique avec un Gist secret : à l'ouverture, après chaque session
// et quand on revient sur l'onglet. On ne fait qu'ajouter des sessions (union par id), jamais en retirer.
const SYNC_KEY = "examen-civique-sync"; // { token, gistId } propre à ce navigateur
const GIST_FILE = "examen-civique-historique.json";
const readSync = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || null; } catch { return null; } };
const writeSync = (s) => { try { s ? localStorage.setItem(SYNC_KEY, JSON.stringify(s)) : localStorage.removeItem(SYNC_KEY); } catch {} };
let syncState = { status: "idle", at: 0, error: "" };
let syncing = null;

async function gh(path, token, opts = {}) {
  const r = await fetch("https://api.github.com" + path, {
    ...opts, cache: "no-store",
    headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token, ...(opts.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (!r.ok) throw new Error(r.status === 401 ? "jeton refusé par GitHub" : r.status === 404 ? "Gist introuvable" : "GitHub " + r.status);
  return r.json();
}

async function gistRead(cfg) {
  const f = (await gh("/gists/" + cfg.gistId, cfg.token)).files[GIST_FILE];
  if (!f) return [];
  const text = f.truncated ? await (await fetch(f.raw_url, { cache: "no-store" })).text() : f.content;
  try { return JSON.parse(text).attempts || []; } catch { return []; }
}

const gistContent = (attempts) => ({ files: { [GIST_FILE]: { content: JSON.stringify({ attempts }) } } });

async function connectSync(token) {
  token = token.trim();
  if (!token) return alert("Collez d'abord le jeton GitHub.");
  try {
    const gists = await gh("/gists?per_page=100", token);
    // S'il en existe plusieurs (deux appareils reliés en même temps), prendre le plus récemment mis à jour.
    let gist = gists.filter((g) => g.files[GIST_FILE]).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    if (!gist) gist = await gh("/gists", token, { method: "POST", body: JSON.stringify({ public: false, description: "Examen civique : historique d'entraînement", ...gistContent(data.attempts) }) });
    writeSync({ token, gistId: gist.id });
  } catch (e) { return alert("Connexion impossible : " + e.message); }
  await syncAndRefresh(true);
}

function syncNow() {
  const cfg = readSync();
  if (!cfg) return Promise.resolve(false);
  if (syncing) return syncing;
  syncState = { ...syncState, status: "busy" };
  syncing = (async () => {
    try {
      const remote = (await gistRead(cfg)).filter((a) => a && a.id && Array.isArray(a.answers));
      const known = new Set(data.attempts.map((a) => a.id));
      const fromRemote = remote.filter((a) => !known.has(a.id));
      if (fromRemote.length) await addAttempts(fromRemote);
      // On écrit l'union, pour ne jamais retirer du Gist une session qu'on n'a pas ici (ex. serveur injoignable).
      const remoteIds = new Set(remote.map((a) => a.id));
      const missing = data.attempts.filter((a) => !remoteIds.has(a.id));
      if (missing.length) {
        const union = [...remote, ...missing].sort((a, b) => a.finishedAt - b.finishedAt);
        await gh("/gists/" + cfg.gistId, cfg.token, { method: "PATCH", body: JSON.stringify(gistContent(union)) });
      }
      syncState = { status: "ok", at: Date.now(), error: "", pulled: fromRemote.length, pushed: missing.length };
    } catch (e) {
      syncState = { status: "error", at: Date.now(), error: e.message };
    }
    syncing = null;
    return true;
  })();
  return syncing;
}

async function syncAndRefresh(force) {
  const before = data.attempts.length;
  const ran = await syncNow();
  if (ran && !session && (force || data.attempts.length !== before || location.hash === "#/bilan")) render();
}

function syncCard() {
  const cfg = readSync();
  if (!cfg) return `<div class="card"><p class="muted" style="margin-top:0">Pour retrouver le même historique sur france.local et sur la version en ligne (téléphone), reliez chaque appareil au même Gist GitHub secret.
      1) <a href="https://github.com/settings/tokens/new?scopes=gist&description=Examen%20civique%20sync" target="_blank" rel="noopener">Créer un jeton</a> avec seulement la case « gist » cochée.
      2) Collez-le ici, sur chaque appareil. Il reste dans ce navigateur et ne sert qu'à lire et écrire vos Gists.</p>
    <div class="actions" style="justify-content:flex-start"><input type="password" data-sync-token placeholder="ghp_…" autocomplete="off" style="flex:1;min-width:12rem;padding:.5rem">
      <button data-sync-connect>Relier cet appareil</button></div></div>`;
  const s = syncState;
  const line = s.status === "busy" ? "Synchronisation en cours…"
    : s.status === "error" ? `<span style="color:var(--danger,#c0392b)">Échec de la synchronisation : ${esc(s.error)}</span>`
    : s.status === "ok" ? `Synchronisé à ${new Date(s.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}${s.pulled ? ` · ${s.pulled} session(s) récupérée(s)` : ""}${s.pushed ? ` · ${s.pushed} envoyée(s)` : ""}.`
    : "Pas encore synchronisé.";
  return `<div class="card"><p style="margin-top:0">✅ Cet appareil est relié au Gist <a href="https://gist.github.com/${esc(cfg.gistId)}" target="_blank" rel="noopener">${esc(cfg.gistId.slice(0, 7))}</a>. ${line}</p>
    <div class="actions" style="justify-content:flex-start"><button data-sync-now>Synchroniser maintenant</button><button data-sync-off>Délier cet appareil</button></div></div>`;
}

// Une seule action conseillée en haut de l'accueil, pour ne pas avoir à choisir parmi six cartes.
function nextStepCard(st, due, exams) {
  const lastExamAt = exams.at(-1)?.finishedAt || 0;
  const unseen = POOL.filter((q) => !st[q.id].seen).length;
  const step = unseen === 0 && Date.now() - lastExamAt <= 2 * DAY
    ? { mode: "marathon", title: "Marathon des questions difficiles", why: "Toutes les questions sont vues : place à celles qui risquent le plus de vous coûter un point. Une erreur revient jusqu'à ce qu'elle soit corrigée.", btn: "Lancer le marathon" }
    : due >= 5
    ? { mode: "revision", title: "Réviser et découvrir", why: `${Math.min(due, REVISION_DUE_MAX)} question(s) à revoir parmi ${due}, complétées par des questions jamais vues (${POOL.filter((q) => !st[q.id].seen).length} restantes).`, btn: "Réviser maintenant" }
    : Date.now() - lastExamAt > 2 * DAY
      ? { mode: "exam", title: "Faire un examen blanc", why: "40 questions en 45 minutes, comme le jour J. Visez 1 minute par question.", btn: "Commencer l'examen blanc" }
      : { mode: "coverage", title: "Découvrir de nouvelles questions", why: `${POOL.filter((q) => st[q.id].box === 0).length} questions pas encore réussies, les plus probables d'abord.`, btn: "Continuer le parcours" };
  return `<div class="card next-card"><div class="next-k">Prochaine étape</div><h2>${step.title}</h2><p>${step.why}</p>
    <button class="primary block" data-start="${step.mode}">${step.btn}</button></div>`;
}

function viewHome() {
  const exams = data.attempts.filter((a) => a.mode === "exam");
  const st = questionStates();
  const due = POOL.filter((q) => isDue(st[q.id])).length;
  const mastered = POOL.filter((q) => st[q.id].box >= MASTERED_BOX).length;
  const last = exams.at(-1);
  return `
    ${readSync() ? "" : STATIC ? '<p class="muted">Version en ligne : vos résultats sont gardés sur cet appareil. Pour les retrouver aussi sur france.local, reliez vos appareils (<a href="#/bilan">Bilan</a>).</p>' : ""}
    ${data.offline ?'<div class="warn">Serveur injoignable : vos résultats sont gardés dans ce navigateur et seront enregistrés dès que le site sera de nouveau accessible.</div>' : ""}
    <h1>S'entraîner à l'examen civique</h1>
    <p class="muted hide-sm">40 questions · 45 minutes · réussite à ${PASS_MARK}/40 (80 %). ${OFFICIAL_QUESTIONS.length} questions de connaissance de la liste officielle « naturalisation » + ${POOL.length - OFFICIAL_QUESTIONS.length} mises en situation d'entraînement. Tirage comme le vrai examen : un nombre fixe de questions par notion (<a href="#/programme">programme</a>).</p>
    <div class="hide-sm">${daysLeftBanner()}</div>
    ${nextStepCard(st, due, exams)}
    <div class="kpis" style="margin:18px 0">
      <div class="card kpi"><div class="v">${last ? `${last.score}/40` : "—"}</div><div class="l">Dernier examen blanc</div></div>
      <div class="card kpi"><div class="v">${POOL.filter((q) => st[q.id].seen).length}/${POOL.length}</div><div class="l">Questions déjà vues · ${mastered} maîtrisées</div></div>
      <div class="card kpi"><div class="v">${due}</div><div class="l">Questions à revoir aujourd'hui</div></div>
      <div class="card kpi"><div class="v">${expectedScore(st).toFixed(1)}</div><div class="l">Score attendu estimé /40</div></div>
    </div>
    <h2 class="show-sm">Tous les entraînements</h2>
    <div class="grid modes">
      <div class="card mode"><h3>🏃 Marathon des questions difficiles</h3><p>Sans fin : vos questions les plus risquées d'abord (souvent ratées, notions faibles, probables à l'examen). Une erreur revient 4 questions plus loin. Arrêtez quand vous voulez.</p><button class="primary" data-start="marathon">Lancer</button></div>
      <div class="card mode"><h3>Examen blanc</h3><p>40 questions réparties comme l'examen officiel, jamais vues en priorité. Chronométré, correction à la fin.</p><button class="primary" data-start="exam">Commencer</button></div>
      <div class="card mode"><h3>Révision intelligente</h3><p>20 questions : jusqu'à ${REVISION_DUE_MAX} à revoir, le reste jamais vues. Correction immédiate.</p><button class="primary" data-start="revision">Réviser</button></div>
      <div class="card mode"><h3>Cours racontés</h3><p>Comprendre chaque notion par des histoires, avec fiche et pièges, puis un QCM dessus. ${Object.keys(readLessons()).length}/${LESSONS.length} lus.</p><button class="primary" onclick="location.hash='#/cours'">Lire</button></div>
      <div class="card mode"><h3>🗓️ Jeu des dates</h3><p>Avant ou après ? Quelle année ? Remets dans l'ordre. Pour fixer les dates sans effort.</p><button class="primary" onclick="location.hash='#/dates'">Jouer</button></div>
      <div class="card mode"><h3>Parcours complet</h3><p>20 questions jamais vues d'abord (${POOL.filter((q) => !st[q.id].seen).length} restantes), puis jamais réussies ; les plus probables à l'examen en premier.</p><button class="primary" data-start="coverage">Continuer</button></div>
      <div class="card mode theme-mode"><h3>Par thème</h3><p>12 questions d'un seul thème, avec explications.</p>
        <select id="theme">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join("")}</select>
        <button data-start="theme">S'entraîner</button></div>
    </div>`;
}

function viewQuiz() {
  if (!session) { location.hash = "#/"; return ""; }
  const s = session, it = s.items[s.index], q = it.q, exam = s.mode === "exam";
  if (!it.shownAt) it.shownAt = Date.now();
  const answered = s.items.filter((x) => x.chosen !== null).length;
  const reveal = !exam && s.revealed;
  const choiceClass = (c) => {
    if (reveal) return c === it.good ? "ok" : c === it.chosen ? "ko" : "";
    return c === it.chosen ? "sel" : "";
  };
  const left = exam ? Math.max(0, Math.round((s.deadline - Date.now()) / 1000)) : 0;
  if (s.ov === undefined) s.ov = window.innerWidth > 700; // vue d'ensemble ouverte d'office sur grand écran
  const mara = s.mode === "marathon", ms = mara ? marathonStats(s) : null;
  return `
    <div class="quiz-bar">
      <div class="quiz-head">
        <button class="quit" data-quit title="Quitter" aria-label="Quitter la session">✕</button>
        <div class="qh-main">${mara
          ? `<b>🏃 ${ms.done} faites</b> <span class="muted">· ${ms.done ? pct(ms.ok, ms.done) : 0} % justes${ms.retries ? ` · ${ms.retries} à refaire` : ""}</span>`
          : `<b>${s.index + 1}/${s.items.length}</b> <span class="muted">· ${modeName(s)}</span>`}</div>
        ${exam ? `<div class="timer">⏱ ${fmtTime(left)}</div>` : mara && ms.streak >= 3 ? `<div class="streak">🔥 ${ms.streak}</div>` : ""}
      </div>
      <div class="progress"><div style="width:${pct(exam ? answered : s.index, s.items.length)}%"></div></div>
    </div>
    <div class="card quiz-card">
      <span class="tag">${NOTIONS[q.n].name}</span>${q.s ? '<span class="tag sit">Mise en situation (rédigée pour l\'entraînement)</span>' : q.o ? '<span class="tag off">Question officielle</span>' : ""}${it.fresh ? '<span class="tag new">Nouvelle</span>' : ""}${it.retry ? '<span class="tag sit">À refaire</span>' : ""}
      <div class="question">${esc(q.q)}</div>
      <div class="choices">${it.choices.map((c, i) => `<button class="choice ${choiceClass(c)}" data-choice="${i}" ${reveal ? "disabled" : ""}>${String.fromCharCode(65 + i)}. ${esc(c)}</button>`).join("")}</div>
      ${reveal ? `<div class="expl">${isRight(it) ? "✅ Bonne réponse." : `❌ La bonne réponse : <b>${esc(it.good)}</b>.`}<br>${esc(q.e)}</div>` : ""}
      <div class="actions quiz-actions">
        ${exam ? `<button data-go="-1" ${s.index === 0 ? "disabled" : ""}>← Précédente</button>` : mara ? `<button data-finish>Terminer</button>` : "<span></span>"}
        ${exam
          ? s.index < s.items.length - 1
            ? `<button class="primary" data-go="1">Suivante →</button>`
            : `<button class="primary" data-finish>Terminer (${answered}/${s.items.length} répondues)</button>`
          : reveal
            ? `<button class="primary" data-next>${s.index < s.items.length - 1 ? "Question suivante →" : "Voir le résultat"}</button>`
            : `<button class="primary" data-check ${it.chosen === null ? "disabled" : ""}>Valider</button>`}
      </div>
    </div>
    ${exam ? `<details class="card overview" ${s.ov ? "open" : ""}><summary>Vue d'ensemble · ${answered}/${s.items.length} répondues</summary>
      <div class="dots">${s.items.map((x, i) => `<button class="${x.chosen !== null ? "done" : ""} ${i === s.index ? "cur" : ""}" data-jump="${i}">${i + 1}</button>`).join("")}</div>
      <div class="actions"><span></span><button data-finish>Rendre la copie</button></div></details>` : ""}`;
}

function themeBars(answers, withMastery) {
  const st = withMastery ? questionStates() : null;
  return Object.entries(THEMES).map(([k, t]) => {
    const xs = answers.filter((a) => a.theme === k);
    const ok = xs.filter((a) => a.correct).length;
    const p = pct(ok, xs.length);
    const color = !xs.length ? "var(--line)" : p >= 80 ? "var(--green)" : p >= 60 ? "var(--amber)" : "var(--red)";
    const m = withMastery ? ` · ${POOL.filter((q) => q.t === k && st[q.id].box >= MASTERED_BOX).length}/${POOL.filter((q) => q.t === k).length} maîtrisées` : "";
    return `<div class="bar"><div>${t.name}<div class="muted" style="font-size:.8rem">${ok}/${xs.length} justes${m}</div></div>
      <div class="track"><div class="fill" style="width:${p}%;background:${color}"></div></div><div class="num">${xs.length ? p + " %" : "—"}</div></div>`;
  }).join("");
}

function viewResult(id) {
  const a = data.attempts.find((x) => x.id === id);
  if (!a) return `<p>Résultat introuvable.</p>`;
  const exam = a.mode === "exam";
  const passed = a.score >= PASS_MARK;
  const wrong = a.answers.filter((x) => !x.correct);
  return `
    <h1>${exam ? "Résultat de l'examen blanc" : "Résultat de la session"}</h1>
    <div class="card" style="text-align:center">
      <div class="result-score ${exam ? (passed ? "pass" : "fail") : ""}">${a.score}/${a.total}</div>
      <div>${exam ? (passed ? "✅ Réussi : le seuil de 32/40 est atteint." : `❌ Pas encore : il manque ${PASS_MARK - a.score} bonne(s) réponse(s).`) : `${pct(a.score, a.total)} % de bonnes réponses`}</div>
      <div class="muted">Durée : ${fmtTime(a.durationSec)}</div>
    </div>
    <h2>Par thème</h2><div class="card">${themeBars(a.answers)}</div>
    <h2>Erreurs à retenir (${wrong.length})</h2>
    <div class="card">${wrong.length ? wrong.map((x) => {
      const q = QBYID[x.qid];
      return `<div class="review-item"><b>${esc(q.q)}</b><br>
        ${x.chosen ? `<span class="fail">Votre réponse : ${esc(x.chosen)}</span><br>` : '<span class="fail">Sans réponse</span><br>'}
        <span class="pass">Bonne réponse : ${esc(x.good || q.a[0])}</span><div class="muted" style="font-size:.9rem">${esc(q.e)}${LBYN[q.n] ? ` <a href="#/cours/${q.n}">→ revoir le cours</a>` : ""}</div></div>`;
    }).join("") : "Aucune erreur, bravo !"}</div>
    <div class="actions"><button onclick="location.hash='#/'">Accueil</button><button class="primary" onclick="location.hash='#/bilan'">Voir le bilan</button></div>`;
}

function scoreChart(points) {
  const W = 760, H = 220, L = 34, R = 10, T = 10, B = 28;
  const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + (1 - v / 40) * (H - T - B);
  const grid = [0, 10, 20, 30, 40].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("");
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.score)}`).join("");
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.score)}" r="4.5" fill="${p.score >= PASS_MARK ? "var(--green)" : "var(--red)"}"><title>${fmtDate(p.finishedAt)} : ${p.score}/40</title></circle>`).join("");
  const step = Math.ceil(points.length / 8);
  const labels = points.map((p, i) => (i % step === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${fmtDate(p.finishedAt)}</text>` : "")).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Scores des examens blancs">${grid}
    <line x1="${L}" x2="${W - R}" y1="${y(PASS_MARK)}" y2="${y(PASS_MARK)}" stroke="var(--green)" stroke-dasharray="5 4"/>
    <text x="${W - R}" y="${y(PASS_MARK) - 5}" text-anchor="end" style="fill:var(--green)">seuil 32</text>
    <path d="${path}" fill="none" stroke="var(--blue)" stroke-width="2"/>${dots}${labels}</svg>`;
}

function recommendations(all, st) {
  const recos = [];
  const recent = all.slice(-200);
  const byTheme = Object.keys(THEMES).map((k) => {
    const xs = recent.filter((a) => a.theme === k);
    return { k, n: xs.length, p: xs.length ? xs.filter((a) => a.correct).length / xs.length : null };
  });
  const unseenTheme = byTheme.find((t) => t.n === 0);
  const weakest = byTheme.filter((t) => t.n >= 5).sort((a, b) => a.p - b.p)[0];
  const due = POOL.filter((q) => isDue(st[q.id])).length;
  const exams = data.attempts.filter((a) => a.mode === "exam");
  const last3 = exams.slice(-3);
  const avg3 = last3.length ? last3.reduce((s, a) => s + a.score, 0) / last3.length : 0;
  const mastery = POOL.filter((q) => st[q.id].box >= MASTERED_BOX).length / POOL.length;

  if (!all.length) return ["Commencez par un examen blanc pour mesurer votre niveau de départ."];
  if (due) recos.push(`${due} question(s) arrivent à échéance : lancez une <b>révision intelligente</b> aujourd'hui.`);
  if (weakest && weakest.p < 0.8) recos.push(`Thème le plus fragile : <b>${THEMES[weakest.k].name}</b> (${Math.round(weakest.p * 100)} % récemment). Faites une session par thème.`);
  if (unseenTheme) recos.push(`Vous n'avez pas encore travaillé le thème <b>${THEMES[unseenTheme.k].name}</b>.`);
  const sit = recent.filter((a) => a.situation), conn = recent.filter((a) => !a.situation);
  if (sit.length >= 5 && conn.length >= 5) {
    const ps = pct(sit.filter((a) => a.correct).length, sit.length), pc = pct(conn.filter((a) => a.correct).length, conn.length);
    if (ps + 10 < pc) recos.push(`Les mises en situation (${ps} %) sont moins bien réussies que les connaissances (${pc} %) : relisez les explications sur la laïcité, l'égalité et les discriminations.`);
  }
  if (last3.length === 3 && avg3 >= 35 && mastery >= 0.8) recos.push("🎯 <b>Prêt pour l'examen</b> : moyenne ≥ 35/40 sur les 3 derniers examens blancs et plus de 80 % des questions maîtrisées.");
  else if (exams.length) recos.push(`Objectif « prêt » : moyenne ≥ 35/40 sur 3 examens blancs (actuellement ${last3.length ? avg3.toFixed(1) : "—"}) et 80 % de questions maîtrisées (actuellement ${Math.round(mastery * 100)} %).`);
  else recos.push("Faites un premier examen blanc chronométré pour vous situer.");
  return recos;
}

function viewBilan() {
  const st = questionStates();
  const all = data.attempts.flatMap((a) => a.answers);
  const exams = data.attempts.filter((a) => a.mode === "exam");
  const days = new Set(data.attempts.map((a) => new Date(a.finishedAt).toDateString())).size;
  const boxes = INTERVAL_DAYS.map((_, b) => POOL.filter((q) => st[q.id].seen > 0 && st[q.id].box === b).length);
  const unseen = POOL.filter((q) => st[q.id].seen === 0).length;
  const missed = POOL.filter((q) => st[q.id].wrong > 0).sort((a, b) => st[b.id].wrong / st[b.id].seen - st[a.id].wrong / st[a.id].seen || st[b.id].wrong - st[a.id].wrong).slice(0, 10);
  const passed = exams.filter((a) => a.score >= PASS_MARK).length;
  const avgTime = all.length ? Math.round(all.reduce((s, a) => s + (a.timeMs || 0), 0) / all.length / 1000) : 0;

  if (!data.attempts.length) return `<h1>Bilan</h1><p class="muted">Aucune session enregistrée pour l'instant.</p><button class="primary" onclick="location.hash='#/'">Commencer</button>
    <h2>Retrouver l'historique d'un autre appareil</h2>${syncCard()}`;
  return `
    <h1>Bilan d'apprentissage</h1>
    <p class="muted">${data.attempts.length} session(s) · ${all.length} réponses · ${days} jour(s) d'entraînement</p>
    <div class="reco"><b>Recommandations</b><ul>${recommendations(all, st).map((r) => `<li>${r}</li>`).join("")}</ul></div>
    <div class="kpis" style="margin-top:14px">
      <div class="card kpi"><div class="v">${exams.length}</div><div class="l">Examens blancs</div></div>
      <div class="card kpi"><div class="v">${exams.length ? `${passed}/${exams.length}` : "—"}</div><div class="l">Examens réussis (≥ 32)</div></div>
      <div class="card kpi"><div class="v">${pct(all.filter((a) => a.correct).length, all.length)} %</div><div class="l">Bonnes réponses (global)</div></div>
      <div class="card kpi"><div class="v">${avgTime} s</div><div class="l">Temps moyen par question</div></div>
    </div>
    <h2>Évolution des examens blancs</h2>
    <div class="card">${exams.length ? scoreChart(exams) : '<span class="muted">Pas encore d\'examen blanc.</span>'}</div>
    <h2>Réussite par thème <span class="muted" style="font-weight:400;font-size:.9rem">(200 dernières réponses)</span></h2>
    <div class="card">${themeBars(all.slice(-200), true)}</div>
    <h2>Mémorisation (révision espacée)</h2>
    <div class="card">
      <p class="muted" style="margin-top:0">Chaque bonne réponse fait monter la question d'une boîte et espace la prochaine révision (0, 1, 3, 7, 14, 30 jours). Une erreur la renvoie en boîte 0. Une question est « maîtrisée » à partir de la boîte ${MASTERED_BOX}.</p>
      <div class="boxes"><div><b>${unseen}</b>jamais vues</div>${boxes.map((n, b) => `<div><b>${n}</b>boîte ${b}</div>`).join("")}</div>
    </div>
    <h2>Questions les plus ratées</h2>
    <div class="card">${missed.length ? `<table><tr><th>Question</th><th>Bonne réponse</th><th>Erreurs</th></tr>${missed.map((q) => `<tr><td>${esc(q.q)}</td><td>${goodList(q)}</td><td>${st[q.id].wrong}/${st[q.id].seen}</td></tr>`).join("")}</table>` : "Aucune erreur enregistrée."}</div>
    <h2>Historique</h2>
    <div class="card"><table><tr><th>Date</th><th>Mode</th><th>Score</th><th></th></tr>
      ${data.attempts.slice().reverse().map((a) => `<tr><td>${new Date(a.finishedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</td>
        <td>${modeName(a)}</td>
        <td>${a.score}/${a.total}</td><td><a href="#/resultat/${a.id}">détail</a></td></tr>`).join("")}</table></div>
    <h2>Synchroniser entre appareils</h2>
    ${syncCard()}
    <h2>Changer d'appareil à la main</h2>
    <div class="card"><p class="muted" style="margin-top:0">${STATIC ? "Sur la version en ligne, l'historique reste dans ce navigateur." : "Ici, l'historique est enregistré sur le serveur de la maison."} Sans synchronisation, exportez-le en fichier pour le reprendre sur un autre appareil (téléphone, version en ligne ↔ france.local) : l'import ajoute les sessions sans créer de doublon.</p>
      <div class="actions" style="justify-content:flex-start"><button data-export>Exporter l'historique</button><label class="btn">Importer un fichier<input type="file" accept=".json,application/json" data-import hidden></label></div></div>`;
}

// ---------- Routage et événements ----------
function render() {
  const h = location.hash || "#/";
  if (h !== "#/quiz" && session) { clearInterval(timerHandle); session = null; }
  // Pendant un quiz : mode concentration (pas de menu, barre d'actions en bas sur téléphone).
  document.body.classList.toggle("quizzing", h === "#/quiz");
  const cd = document.getElementById("countdown");
  if (cd) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const d = Math.round((new Date(EXAM_DATE).setHours(0, 0, 0, 0) - today) / DAY);
    cd.textContent = d > 0 ? `Examen J-${d}` : d === 0 ? "Examen aujourd'hui" : "";
    cd.title = "Examen réel : lundi 21 décembre, 13 h 30";
  }
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === "home" ? h === "#/" : h.startsWith("#/" + a.dataset.nav)));
  if (h === "#/quiz") $app.innerHTML = viewQuiz();
  else if (h === "#/bilan") $app.innerHTML = viewBilan();
  else if (h === "#/programme") $app.innerHTML = viewProgramme();
  else if (h === "#/cours") $app.innerHTML = viewCours();
  else if (h === "#/fiches") $app.innerHTML = viewFlash();
  else if (h === "#/dates") $app.innerHTML = viewDates();
  else if (h.startsWith("#/cours/")) { const [n, tab] = h.slice(8).split("/"); $app.innerHTML = viewLesson(n, tab); window.scrollTo(0, 0); }
  else if (h.startsWith("#/fiche/")) $app.innerHTML = viewFiche(h.slice(8));
  else if (h.startsWith("#/resultat/")) $app.innerHTML = viewResult(h.slice(11));
  else $app.innerHTML = viewHome();
}

function recordTime(it) {
  if (it.shownAt) { it.timeMs += Date.now() - it.shownAt; it.shownAt = 0; }
}

$app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.start) return startSession(b.dataset.start, b.dataset.notion || document.getElementById("theme")?.value);
  if (b.dataset.export !== undefined) return exportHistory();
  if (b.dataset.syncConnect !== undefined) return connectSync(document.querySelector("[data-sync-token]")?.value || "");
  if (b.dataset.syncNow !== undefined) { syncAndRefresh(true); return render(); }
  if (b.dataset.syncOff !== undefined) {
    if (!confirm("Délier cet appareil ? Son historique reste ici, et le Gist reste sur GitHub.")) return;
    writeSync(null); syncState = { status: "idle", at: 0, error: "" }; return render();
  }
  if (b.dataset.markread) { markRead(b.dataset.markread); return render(); }
  if (location.hash === "#/dates" && gameClick(b)) return;
  if (b.dataset.flipbtn !== undefined) { b.closest(".qcard").classList.remove("hidden"); return updateGuessCount(); }
  if (b.dataset.revealAll !== undefined) { document.querySelectorAll(".qcard.hidden").forEach((x) => x.classList.remove("hidden")); return updateGuessCount(); }
  if (b.dataset.flashtheme !== undefined) { newDeck(b.dataset.flashtheme); return render(); }
  if (b.dataset.deckRetry !== undefined) { newDeck(deck.theme, deck.ko); return render(); }
  if (b.dataset.deck) {
    if (b.dataset.deck === "show") deck.shown = true;
    else { deck[b.dataset.deck].push(deck.cards[deck.i]); deck.i++; deck.shown = false; }
    return render();
  }
  if (!session) return;
  if (b.dataset.quit !== undefined) {
    if (!confirm("Quitter cette session ? Les réponses données ne seront pas enregistrées.")) return;
    clearInterval(timerHandle); session = null; location.hash = "#/"; return;
  }
  const it = session.items[session.index];
  const before = session.index;
  if (b.dataset.choice !== undefined) { it.chosen = it.choices[+b.dataset.choice]; it.at = Date.now(); }
  else if (b.dataset.check !== undefined) {
    recordTime(it); session.revealed = true; it.checked = true;
    // Marathon : une erreur revient quelques questions plus loin, jusqu'à 2 fois, pour la corriger tout de suite.
    if (session.mode === "marathon" && !isRight(it) && (it.tries || 0) < MARATHON_MAX_RETRIES) {
      const again = { q: it.q, retry: true, tries: (it.tries || 0) + 1, ...drawChoices(it.q), chosen: null, shownAt: 0, timeMs: 0, at: 0 };
      session.items.splice(Math.min(session.index + 1 + MARATHON_RETRY_GAP, session.items.length), 0, again);
    }
  }
  else if (b.dataset.next !== undefined) {
    if (session.index === session.items.length - 1) return finishSession();
    session.index++; session.revealed = false;
  }
  else if (b.dataset.go) { recordTime(it); session.index += +b.dataset.go; }
  else if (b.dataset.jump) { recordTime(it); session.index = +b.dataset.jump; }
  else if (b.dataset.finish !== undefined) {
    const missing = session.mode === "marathon" ? 0 : session.items.filter((x) => x.chosen === null).length;
    if (session.mode === "marathon" && !session.items.some((x) => x.checked)) { session = null; location.hash = "#/"; return; }
    if (missing && !confirm(`${missing} question(s) sans réponse. Rendre la copie quand même ?`)) return;
    recordTime(it);
    return finishSession();
  }
  render();
  // Nouvelle question : revenir en haut. Correction affichée : l'amener à l'écran.
  if (session && session.index !== before) window.scrollTo({ top: 0 });
  else if (b.dataset.check !== undefined) document.querySelector(".expl")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
});
// Garder la vue d'ensemble de l'examen ouverte ou fermée d'une question à l'autre.
$app.addEventListener("toggle", (e) => { if (session && e.target.matches("details.overview")) session.ov = e.target.open; }, true);

function updateGuessCount() {
  const el = document.getElementById("guess-count");
  const all = document.querySelectorAll(".qcard").length, hidden = document.querySelectorAll(".qcard.hidden").length;
  if (el) el.textContent = `${all - hidden}/${all} révélées`;
}
// Un clic n'importe où sur une carte cachée la retourne.
$app.addEventListener("click", (e) => {
  const c = e.target.closest(".qcard.hidden");
  if (c && !e.target.closest("a")) { c.classList.remove("hidden"); updateGuessCount(); }
});
// Sommaire du cours : défilement vers la section sans changer de page.
$app.addEventListener("click", (e) => {
  const t = e.target.closest("[data-toc]");
  if (!t) return;
  e.preventDefault();
  document.getElementById("sec-" + t.dataset.toc)?.scrollIntoView({ behavior: "smooth", block: "start" });
}, true);
$app.addEventListener("change", (e) => {
  if (e.target.matches("[data-examonly]")) { game.examOnly = e.target.checked; startGame(game.mode); return; }
  if (e.target.matches("[data-guess]")) { guessMode = e.target.checked; return render(); }
  if (e.target.matches("[data-import]") && e.target.files[0]) importHistory(e.target.files[0]);
});
window.addEventListener("hashchange", render);
window.addEventListener("beforeunload", (e) => { if (session) e.preventDefault(); });
loadData().then(render).then(() => syncAndRefresh());
// Retour sur l'onglet (ex. téléphone) : récupérer ce qui a été fait ailleurs entre-temps.
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !session) syncAndRefresh(); });
