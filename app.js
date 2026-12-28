// ?profil=2 gives a second, separate set of data in the same browser, to try a group out.
const profile = new URLSearchParams(location.search).get("profil");
const KEY = "flop7-state-v1" + (profile ? "-" + profile : ""), MAX_PLAYERS = 18;
const app = document.getElementById("app"), tabs = document.getElementById("tabs");
const fresh = { view: "play", roster: [], picked: [], teams: [], editing: false, type: "flop7", goals: {}, game: null, paused: [], undo: [], history: [], group: null, device: null };
let state = load();
let doc = loadDoc();
let panel = null;       // "group" or "join": a page over the others, not saved
let invited = "";       // the code of the link that opened the app
let wakeLock = null;
const ending = document.getElementById("ending");

function load() {
  try {
    const { goal, ...saved } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const all = { ...fresh, ...saved };
    if (goal && !saved.goals) all.goals = { flop7: goal };   // from when Flop 7 was the only game
    if (!GAMES[all.type]) all.type = fresh.type;
    // From before groups: games had no id, and undo kept whole games.
    all.device ??= newId();
    if (all.game && !all.game.id) all.game = { ...all.game, id: newId(), type: all.game.type ?? "flop7" };
    all.history = all.history.map(h => ({ ...h, id: h.id ?? "h" + h.at.toString(36), type: h.type ?? "flop7" }));
    all.undo = all.undo.filter(u => u.now || u.fine);
    return all;
  } catch { return { ...fresh, device: newId() }; }
}
function loadDoc() {
  try { return state.group ? JSON.parse(localStorage.getItem(KEY + "-doc")) ?? {} : {}; } catch { return {}; }
}
function store() {
  if (state.group) broadcast(commit(doc, toRecords(state), state.device));
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem(KEY + "-doc", JSON.stringify(doc));
  } catch { /* private mode: the game lives until the page closes */ }
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
const same = sameName;
// A team is its players in their order of play.
const teamOf = ids => state.teams.find(t => t.ids.join() === ids.join());
const playerName = id => state.roster.find(p => p.id === id).name;
function renamePlayer(id, name) {
  const fix = g => g && { ...g, players: g.players.map((n, i) => (g.ids[i] === id ? name : n)) };
  state.roster = state.roster.map(p => (p.id === id ? { ...p, name } : p));
  state.game = fix(state.game); state.paused = state.paused.map(fix);
}
function askName(question, old, others) {
  const name = prompt(question, old)?.trim().slice(0, 24);
  if (!name) return null;
  if (others.some(o => same(o, name))) { alert(`${name} findes allerede.`); return null; }
  return name;
}
const goalOf = type => state.goals[type] ?? GAMES[type].goal;
const signed = n => (n > 0 ? "+" : "") + n;
// Undo takes back only what this phone wrote, so it never removes the scores of others.
function writeEntry(entry) {
  const { id, sel: { p, r }, hand, rounds, fixing } = state.game;
  state.undo = [...state.undo, { id, p, r, old: rounds[r][p], now: entry, hand, fixing }].slice(-30);
  state.game = { ...saveEntry(state.game, entry), fixing: false };
}
function openGame(game) {
  if (state.game) state.paused = [state.game, ...state.paused];
  state.paused = state.paused.filter(g => g.id !== game?.id);
  state.game = game; state.undo = []; state.view = "play"; state.editing = false;
}

// How each game takes in a round: hint is the line under the name, keys are the buttons.
const PADS = {
  flop7: {
    hint(g) { const count = numberCards(g.hand).length; return count === 7 ? "7 kort giver +15" : count ? `${count} af 7 kort` : ""; },
    keys(g) {
      const full = numberCards(g.hand).length >= 7;
      const card = c => { const on = g.hand.includes(c); return `<button data-do="card" data-card="${c}" aria-pressed="${on}" ${!on && full && NUMBERS.includes(c) ? "disabled" : ""}>${c}</button>`; };
      return `<div class="pad">${[...NUMBERS, ...MODIFIERS].map(card).join("")}
        <button class="word" data-do="clear" aria-label="Ryd kort" ${g.hand.length ? "" : "disabled"}>Ryd</button><button class="word" data-do="bust">Bust</button></div>`;
    },
  },
  rummy500: {
    hint(g) { const fine = finePoints(g, g.sel.p, g.sel.r); return [g.hand.length ? `${g.hand.length} kort talt` : "", fine ? `straf ${fine}` : ""].filter(Boolean).join(" · "); },
    keys(g) {
      const side = (sign, title) => {
        const sum = g.hand.filter(t => t[0] === sign).reduce((a, t) => a + Number(t), 0);
        return `<div class="side ${sign === "-" ? "minus" : ""}"><p><span class="grow">${title}</span><b>${signed(sum)}</b></p>${CARDS_500.map(({ value, name }) => { const count = g.hand.filter(t => t === sign + value).length;
          return `<button data-do="card" data-card="${sign}${value}" aria-label="${name} ${title.toLowerCase()}, ${sign}${value}. ${count} talt"><span class="grow">${name}<small>${sign}${value}</small></span>${count ? `<b class="count">${count}</b>` : ""}</button>`; }).join("")}</div>`;
      };
      const fines = finesOf(g, g.sel.p, g.sel.r);
      return `<div class="row fine"><button class="grow" data-do="fine" data-by="1" aria-label="Straf: tog bunken uden at kunne lægge ned, -50. ${fines} givet"><span class="grow">Tog bunken forgæves<small>-50 i denne runde</small></span>${fines ? `<b class="count">${fines}</b>` : ""}</button>${fines ? `<button data-do="fine" data-by="-1" aria-label="Fjern en straf">Fjern</button>` : ""}</div>
        <div class="sides">${side("+", "På bordet")}${side("-", "På hånden")}</div>
        <div class="row even"><button data-do="untap" ${g.hand.length ? "" : "disabled"} aria-label="Fjern sidste kort">Fjern sidste</button><button data-do="clear" ${g.hand.length ? "" : "disabled"}>Ryd kort</button></div>`;
    },
  },
};

const groupStatus = () => (net.peers ? `${net.peers} ${net.peers === 1 ? "anden" : "andre"} forbundet` : net.blocked ? "Ingen direkte forbindelse. Prøv samme Wi-Fi" : "Ingen andre forbundet lige nu");

const views = {
  setup() {
    const { roster, picked, teams, editing } = state, team = teamOf(picked);
    const tools = (kind, id, name) => `<button class="icon" data-do="rename${kind}" data-id="${id}" aria-label="Omdøb ${esc(name)}">✎</button><button class="icon" data-do="delete${kind}" data-id="${id}" aria-label="Slet ${esc(name)}">✕</button>`;
    return `<div class="row"><h1 class="grow">Nyt spil</h1>${roster.length ? `<button data-do="editMode" aria-pressed="${editing}">${editing ? "Færdig" : "Rediger"}</button>` : ""}</div>
      ${editing ? "" : `<div class="games" role="group" aria-label="Vælg spil">${Object.entries(GAMES).map(([type, { name, about, mark }]) => `<button data-do="chooseGame" data-type="${type}" data-game="${type}" aria-pressed="${type === state.type}"><span class="mark" aria-hidden="true">${mark}</span><span class="name">${name}<small>${about}</small></span></button>`).join("")}</div>`}
      ${teams.length ? `<h2>Hold</h2>${editing ? `<ul class="list">${teams.map(t => `<li class="row"><span class="grow name">${esc(t.name)}</span>${tools("Team", t.id, t.name)}</li>`).join("")}</ul>`
        : `<div class="chips">${teams.map(t => `<button data-do="pickTeam" data-id="${t.id}" aria-pressed="${t === team}">${esc(t.name)}</button>`).join("")}</div>`}` : ""}
      ${state.paused.length && !editing ? `<h2>I gang</h2><ul class="list">${state.paused.map(g => `<li><button class="player" data-do="resume" data-id="${g.id}"><span class="grow name">${rulesOf(g).name}<small>${esc(g.players.join(", "))}</small></span><span>Fortsæt</span></button></li>`).join("")}</ul>` : ""}
      <h2>Spillere</h2>
      ${roster.length ? `<ul class="list">${roster.map(({ id, name }) => { const place = picked.indexOf(id) + 1; return editing ? `<li class="row"><span class="grow name">${esc(name)}</span>${tools("Player", id, name)}</li>`
        : `<li><button class="player" data-do="togglePlayer" data-id="${id}" aria-pressed="${place > 0}" ${!place && picked.length >= MAX_PLAYERS ? "disabled" : ""}><span class="place">${place || ""}</span><span class="grow name">${esc(name)}</span></button></li>`; }).join("")}</ul>` : `<p class="gray">Tilføj dem, du spiller med. De bliver husket til næste gang.</p>`}
      <form class="row" id="add"><input class="grow" id="new-player" name="name" placeholder="Ny spiller" aria-label="Ny spiller" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done"><button>Tilføj</button></form>
      ${picked.length >= 2 && !team && !editing ? `<button data-do="saveTeam">Gem de ${picked.length} valgte som hold</button>` : ""}
      <label class="row"><span class="grow">Der spilles til</span><input type="number" id="goal" inputmode="numeric" data-goal min="1" max="9999" value="${goalOf(state.type)}"></label>
      <h2>Gruppe</h2>
      ${state.group ? `<button class="player" data-do="showPanel" data-panel="group"><span class="grow name">${showCode(state.group)}<small>${groupStatus()}</small></span><span>Vis</span></button>`
        : `<p class="gray">Del spillere, hold og point live mellem jeres telefoner.</p><div class="row even"><button data-do="createGroup">Opret gruppe</button><button data-do="showPanel" data-panel="join">Deltag</button></div>`}
      ${state.history.length ? `<h2>Tidligere spil</h2>${historyList()}` : ""}
      <div class="bottom startbar"><button class="main" data-do="start" ${picked.length < 2 ? "disabled" : ""}>${picked.length < 2 ? "Vælg mindst 2 spillere" : `Start ${GAMES[state.type].name} med ${picked.length}`}</button></div>`;
  },
  play() {
    const g = state.game, sums = totals(g), won = winner(g), open = openRound(g), { p, r } = g.sel;
    const editing = !!g.rounds[r][p];
    if (won >= 0 && !g.fixing) return `<div class="hero"><div class="bigcard"><b>${sums[won]}</b><span>point</span></div><div class="grow"><h1>${esc(g.players[won])} vandt</h1><p class="gray">Efter ${g.rounds.length} ${g.rounds.length === 1 ? "runde" : "runder"}</p></div></div>
      ${ranking(g.players, sums)}
      <div class="bottom"><div class="row actions"><button data-do="undo" ${state.undo.length ? "" : "disabled"}>Fortryd</button><button class="main" data-do="finish">Nyt spil</button></div></div>`;
    const pad = PADS[g.type ?? "flop7"];
    return `<div class="hero"><div class="bigcard" aria-live="polite"><b>${handPoints(g) + finePoints(g, p, r)}</b><span>point</span></div>
        <div class="grow"><h1>${esc(g.players[p])}</h1><p class="gray">${editing ? "Retter runde" : "Runde"} ${r + 1} · ${pad.hint(g) || `først til ${g.goal}`}</p></div><button class="end" data-do="askEnd">Afslut</button></div>
      <div class="players">${g.players.map((name, i) => { const e = g.rounds[open][i]; return `<button data-do="pick" data-p="${i}" class="${e ? "done" : ""}" aria-pressed="${i === p}"><span>${esc(name)}</span><b>${sums[i]}</b><small>${!e ? (finePoints(g, i, open) ? `straf ${finePoints(g, i, open)}` : "") : e.bust ? "Bust" : signed(roundPoints(g, i, open))}</small></button>`; }).join("")}</div>
      <div class="bottom">${pad.keys(g)}
        <div class="row actions"><button data-do="undo" ${state.undo.length ? "" : "disabled"}>Fortryd</button><button class="main" data-do="save">${editing ? "Gem rettelse" : "Gem point"}</button></div></div>`;
  },
  rounds() {
    const g = state.game, sums = totals(g);
    return `<h1>${rulesOf(g).name}, runder</h1><p class="gray">Tryk på et tal for at rette det, eller på et navn for at omdøbe.</p>
      <div class="scroll"><table><thead><tr><th><span aria-label="Runde">#</span></th>${g.players.map((name, p) => `<th><button data-do="rename" data-p="${p}">${esc(name)}</button></th>`).join("")}</tr></thead>
      <tbody>${g.rounds.map((round, r) => `<tr><td>${r + 1}</td>${round.map((e, p) => `<td><button data-do="edit" data-p="${p}" data-r="${r}" aria-label="${esc(g.players[p])}, runde ${r + 1}: ${e ? (e.bust ? "bust" : roundPoints(g, p, r)) : "mangler"}">${!e ? (finePoints(g, p, r) ? `(${finePoints(g, p, r)})` : "·") : e.bust ? "Bust" : roundPoints(g, p, r)}</button></td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr><td></td>${sums.map(s => `<td>${s}</td>`).join("")}</tr></tfoot></table></div>
      <h2>Stilling</h2>${ranking(g.players, sums)}`;
  },
  history() {
    return `<h1>Tidligere spil</h1>${state.history.length ? historyList() : `<p class="gray">Færdige spil bliver gemt her.</p>`}`;
  },
  group() {
    return `<div class="row"><h1 class="grow">Gruppe</h1><button data-do="showPanel" data-panel="">Tilbage</button></div>
      <p>${groupStatus()}</p>
      <div class="qr" id="qr" role="img" aria-label="QR-kode med invitationen"></div>
      <p class="code">${showCode(state.group)}</p>
      <button class="main" data-do="invite">Send invitation</button>
      <p class="gray">Den anden åbner Flop 7, trykker på <b>Deltag</b> og scanner QR-koden eller skriver koden.</p>
      <p class="gray">Point sendes direkte mellem telefonerne, mens appen er åben på begge. Ellers følger de med, næste gang I har appen åben samtidig. Alle med koden kan se og rette alt.</p>
      <div class="bottom"><button data-do="leaveGroup">Forlad gruppen</button></div>`;
  },
  join() {
    return `<div class="row"><h1 class="grow">Deltag i gruppe</h1><button data-do="showPanel" data-panel="">Tilbage</button></div>
      ${invited && !navigator.standalone && /iPhone|iPad/.test(navigator.userAgent) ? `<p><b>Har du Flop 7 på din Home Screen?</b> Så åbn den dér, og scan eller skriv koden. Appen og Safari deler ikke data.</p>` : ""}
      <button class="main" data-do="scan">Scan QR-kode</button>
      <form id="join"><label for="code">Eller skriv koden</label><div class="row"><input class="grow" id="code" name="code" value="${invited ? showCode(invited) : ""}" placeholder="ABCD-EFGH-JKLM" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button>Deltag</button></div></form>
      <p class="gray">Dine egne spillere, hold og spil bliver lagt sammen med gruppens. Alle i gruppen kan se dem.</p>`;
  },
};

function ranking(players, sums) {
  const best = Math.max(1, ...sums), order = players.map((_, p) => p).sort((a, b) => sums[b] - sums[a]);
  return `<ol class="list">${order.map(p => { const place = 1 + sums.filter(s => s > sums[p]).length; return `<li class="rank ${place === 1 && sums[p] > 0 ? "first" : ""}"><span>${place}.</span><span>${esc(players[p])}</span><div class="bar" style="width:${Math.max(0, sums[p] / best * 100)}%"></div><b>${sums[p]}</b></li>`; }).join("")}</ol>`;
}
function historyList() {
  return state.history.map((h, i) => `<section class="game"><div class="row"><p class="grow gray"><b>${rulesOf(h).name}</b> · ${new Date(h.at).toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" })}</p><button class="icon" data-do="forget" data-i="${i}" aria-label="Slet spillet">✕</button></div>${ranking(h.players, h.totals)}</section>`).join("");
}

function render(keepInput = false) {
  if (panel === "group" && !state.group) panel = null;
  if (!state.game) ending.close();   // paused or ended, here or on another phone
  const view = panel ?? (state.game ? state.view : "setup");
  const active = document.activeElement, focus = active?.dataset?.do ? { ...active.dataset } : null;
  document.documentElement.dataset.game = state.game ? state.game.type ?? "flop7" : state.type;
  // What the person is typing outlives a new drawing, since others can change the page at any time.
  const typed = keepInput ? [...app.querySelectorAll("input[id]")].map(({ id, value, selectionStart, type }) => ({ id, value, at: type === "text" ? selectionStart : null, on: active?.id === id })) : [];
  app.innerHTML = views[view]();
  for (const { id, value, at, on } of typed) {
    const input = document.getElementById(id);
    if (!input) continue;
    input.value = value;
    if (on) { input.focus({ preventScroll: true }); if (at !== null) input.setSelectionRange(at, at); }
  }
  if (view === "group") drawQr();
  tabs.innerHTML = panel || !state.game ? "" : (state.group ? `<button class="sync ${net.peers ? "live" : ""}" data-do="showPanel" data-panel="group">${groupStatus()}</button>` : "") + [["play", "Spil"], ["rounds", "Runder"], ["history", "Tidligere"]].map(([id, label]) => `<button data-do="view" data-view="${id}" ${id === view ? 'aria-current="page"' : ""}>${label}</button>`).join("");
  // The page is drawn anew, so a keyboard keeps its place by the same data attributes.
  if (focus) [...document.querySelectorAll("[data-do]")].find(b => Object.keys(focus).every(k => b.dataset[k] === focus[k]))?.focus({ preventScroll: true });
  store();
  tintBar();
  keepAwake();
}
// The bar around the page takes the color of the game.
function tintBar() {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--ground").trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => { meta.content = color; });
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", tintBar);

const actions = {
  chooseGame({ type }) { state.type = type; },
  editMode() { state.editing = !state.editing; },
  togglePlayer({ id }) { state.picked = state.picked.includes(id) ? state.picked.filter(p => p !== id) : [...state.picked, id]; },
  pickTeam({ id }) { const team = state.teams.find(t => t.id === id); state.picked = team === teamOf(state.picked) ? [] : [...team.ids]; },
  saveTeam() {
    const name = prompt("Navn på holdet", state.teams.length ? "" : "Familien")?.trim().slice(0, 24);
    if (!name) return;
    const old = state.teams.find(t => same(t.name, name));
    if (old && !confirm(`Erstat holdet ${old.name}?`)) return;
    state.teams = old ? state.teams.map(t => (t === old ? { ...t, ids: [...state.picked] } : t)) : [...state.teams, { id: newId(), name, ids: [...state.picked] }];
  },
  renameTeam({ id }) {
    const team = state.teams.find(t => t.id === id), name = askName("Nyt navn", team.name, state.teams.filter(t => t !== team).map(t => t.name));
    if (name) state.teams = state.teams.map(t => (t === team ? { ...t, name } : t));
  },
  deleteTeam({ id }) { if (confirm(`Slet holdet ${state.teams.find(t => t.id === id).name}? Spillerne bliver.`)) state.teams = state.teams.filter(t => t.id !== id); },
  renamePlayer({ id }) { const name = askName("Nyt navn", playerName(id), state.roster.filter(p => p.id !== id).map(p => p.name)); if (name) renamePlayer(id, name); },
  deletePlayer({ id }) {
    if (!confirm(`Slet ${playerName(id)}? Spilleren fjernes også fra hold.`)) return;
    state.roster = state.roster.filter(p => p.id !== id); state.picked = state.picked.filter(p => p !== id);
    state.teams = state.teams.map(t => ({ ...t, ids: t.ids.filter(p => p !== id) })).filter(t => t.ids.length >= 2);
    if (!state.roster.length) state.editing = false;
  },
  start() {
    openGame({ ...newGame(state.type, state.picked.map(playerName), goalOf(state.type)), id: newId(), ids: [...state.picked] });
  },
  resume({ id }) { openGame(state.paused.find(g => g.id === id)); },
  askEnd() {
    ending.querySelector("#end-note").textContent = state.group ? "Pointene bliver ikke gemt, og spillet forsvinder for alle i gruppen" : "Pointene bliver ikke gemt";
    ending.showModal();
  },
  pause() { putAside = state.game.id; openGame(null); },
  card({ card }) { state.game = tapCard(state.game, card); },
  untap() { state.game = { ...state.game, hand: state.game.hand.slice(0, -1) }; },
  clear() { state.game = { ...state.game, hand: [] }; },
  pick({ p }) { state.game = select(state.game, +p, openRound(state.game)); },
  save() { writeEntry({ hand: state.game.hand, bust: false }); },
  bust() { writeEntry({ hand: [], bust: true }); },
  fine({ by }) {
    const { id, sel: { p, r } } = state.game;
    state.undo = [...state.undo, { id, p, r, fine: +by }].slice(-30);
    state.game = addFine(state.game, p, r, +by);
  },
  undo() {
    const u = state.undo.at(-1), g = state.game;
    state.undo = state.undo.slice(0, -1);
    if (!u || u.id !== g.id) return;
    if (u.fine) { state.game = addFine(g, u.p, u.r, -u.fine); return; }
    if (JSON.stringify(g.rounds[u.r]?.[u.p]) !== JSON.stringify(u.now)) { alert(`En anden har siden rettet ${g.players[u.p]}, runde ${u.r + 1}.`); return; }
    const next = setEntry(g, u.p, u.r, u.old);
    state.game = next.rounds[u.r] ? { ...next, sel: { p: u.p, r: u.r }, hand: u.hand, fixing: !!u.fixing } : { ...selectNext(next), fixing: false };
  },
  edit({ p, r }) { state.game = { ...select(state.game, +p, +r), fixing: true }; state.view = "play"; },
  rename({ p }) {
    const id = state.game.ids[p], name = askName("Nyt navn", state.game.players[p], state.roster.filter(o => o.id !== id).map(o => o.name));
    if (name) renamePlayer(id, name);
  },
  view({ view }) {
    if (view === "play" && state.game.fixing) state.game = { ...selectNext(state.game), fixing: false };
    state.view = view;
  },
  finish() {
    const g = state.game;
    if (winner(g) >= 0) state.history = [{ id: g.id, at: Date.now(), type: g.type, players: g.players, totals: totals(g) }, ...state.history].slice(0, 100);
    state.game = null; state.undo = [];
  },
  quit() { actions.finish(); },
  forget({ i }) { if (confirm(state.group ? "Slet dette spil for alle i gruppen?" : "Slet dette spil?")) state.history = state.history.filter((_, j) => j !== +i); },
  showPanel({ panel: next }) { panel = next || null; if (!panel) invited = ""; },
  createGroup() { enterGroup(newCode()); },
  leaveGroup() {
    if (!confirm("Forlad gruppen? Du beholder det, du har nu, men får ikke flere opdateringer.")) return;
    state.group = null; doc = {}; panel = null;
    disconnect();
  },
  async invite() {
    const url = inviteLink(), text = `Vær med i vores Flop 7-gruppe. Åbn Flop 7, tryk på Deltag, og skriv koden ${showCode(state.group)}`;
    try {
      if (navigator.share) await navigator.share({ title: "Flop 7", text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); alert("Invitationen er kopieret."); }
    } catch { /* the person closed the share sheet */ }
  },
  scan() { startScan(); },
};

// GROUP
let putAside = null;   // a game that this phone left on purpose does not open again by itself
const inviteLink = () => `${location.origin}${location.pathname}#gruppe=${state.group}`;
const handlers = {
  fullDocument: () => doc,
  receive(records, from) {
    const news = merge(doc, records);
    if (!Object.keys(news).length) return;
    broadcast(news, from);
    state = fromRecords(doc, state);
    // A game that somebody has just started opens on the other phones too.
    const started = state.paused.find(g => g.startedAt > Date.now() - 120000 && g.id !== putAside);
    if (!state.game && !panel && !state.editing && started) { openGame(started); }
    render(true);
  },
  changed: () => render(true),
};
function enterGroup(code) {
  if (code === state.group) { panel = "group"; return; }
  // The oldest possible stamp: where the group already has a record, the group's own is the one that counts.
  doc = {};
  commit(doc, toRecords(state), state.device, 1);
  state.group = code; panel = "group"; invited = "";
  connect(code, handlers);
}
const joinWith = text => {
  const code = readCode(text);
  if (!code) { alert("Koden skal være på 12 tegn, fx ABCD-EFGH-JKLM."); return false; }
  if (state.group && state.group !== code && !confirm("Du er allerede i en gruppe. Vil du skifte?")) return false;
  enterGroup(code); render(); scrollTo(0, 0);
  return true;
};
async function drawQr() {
  try {
    const { qrcode } = await import("./vendor/qr.js");
    const box = document.getElementById("qr"), qr = qrcode(0, "M");
    if (!box) return;
    qr.addData(inviteLink()); qr.make();
    box.innerHTML = qr.createSvgTag({ scalable: true, margin: 8 });
  } catch { /* offline: the code in letters still stands there */ }
}

ending.querySelector("[data-close]").addEventListener("click", () => ending.close());

// The scanner is in the app because the iPhone's camera opens links in Safari, which has its own data.
const scanner = document.getElementById("scanner");
async function startScan() {
  const video = scanner.querySelector("video"), canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true });
  scanner.showModal();
  let stream;
  const stop = () => { stream?.getTracks().forEach(track => track.stop()); video.srcObject = null; };
  scanner.addEventListener("close", stop, { once: true });
  try {
    const { jsQR } = await import("./vendor/qr.js");
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    if (!scanner.open) return stop();
    video.srcObject = stream;
    await video.play();
    while (scanner.open) {
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight, 1));
      canvas.width = video.videoWidth * scale; canvas.height = video.videoHeight * scale;
      if (canvas.width && canvas.height) {
        pen.drawImage(video, 0, 0, canvas.width, canvas.height);
        const found = jsQR(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        if (found && readCode(found.data)) { scanner.close(); joinWith(found.data); return; }
      }
      await new Promise(done => setTimeout(done, 120));
    }
  } catch {
    if (!scanner.open) return;
    scanner.close();
    alert("Kameraet kunne ikke åbnes. Giv adgang til kameraet, eller skriv koden i stedet.");
  }
}
scanner.querySelector("button").addEventListener("click", () => scanner.close());

// A phone drops its connections while the app is in the background, so it calls the others again.
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (state.group && (Date.now() - hiddenAt > 5000 || !net.peers)) connect(state.group, handlers);
});
addEventListener("online", () => { if (state.group) connect(state.group, handlers); });
function readInvite() {
  const code = location.hash.includes("gruppe=") ? readCode(location.hash) : null;
  if (!code) return;
  history.replaceState(null, "", location.pathname + location.search);
  if (code === state.group) panel = "group"; else { invited = code; panel = "join"; }
}
addEventListener("hashchange", () => { readInvite(); render(); });

document.addEventListener("click", event => {
  const button = event.target.closest("[data-do]");
  if (!button || button.disabled) return;
  const { do: name, ...args } = button.dataset, before = panel + state.view + state.game?.id;
  actions[name](args);
  render();
  if (before !== panel + state.view + state.game?.id) scrollTo(0, 0);
});
document.addEventListener("submit", event => {
  event.preventDefault();
  if (event.target.id === "join") return void joinWith(event.target.elements.code.value);
  const name = event.target.elements.name.value.trim();
  if (!name) return;
  let player = state.roster.find(p => same(p.name, name));   // a known name is ticked, not added twice
  if (!player) state.roster = [...state.roster, player = { id: newId(), name }];
  if (!state.picked.includes(player.id) && state.picked.length < MAX_PLAYERS) state.picked = [...state.picked, player.id];
  render();
  app.querySelector("#add input").focus();
});
document.addEventListener("input", ({ target }) => {
  if (target.dataset.goal !== undefined) {
    const goal = Math.min(9999, Math.round(+target.value));
    state.goals = { ...state.goals, [state.type]: goal > 0 ? goal : undefined };   // empty: the game's own goal
  }
  store();
});

// Keeps the screen on during a game, where the browser can.
async function keepAwake() {
  if (!state.game || wakeLock || document.hidden || !navigator.wakeLock) return;
  try { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); } catch { wakeLock = null; }
}
document.addEventListener("visibilitychange", keepAwake);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
readInvite();
render();
if (state.group) connect(state.group, handlers);
