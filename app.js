const KEY = "flop7-state-v1", MAX_PLAYERS = 18;
const app = document.getElementById("app"), tabs = document.getElementById("tabs");
const fresh = { view: "play", roster: [], picked: [], teams: [], editing: false, type: "flop7", goals: {}, game: null, undo: [], history: [] };
let state = load();
let wakeLock = null;

function load() {
  try {
    const { goal, ...saved } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const all = { ...fresh, ...saved };
    if (goal && !saved.goals) all.goals = { flop7: goal };   // from when Flop 7 was the only game
    if (!GAMES[all.type]) all.type = fresh.type;
    return all;
  } catch { return { ...fresh }; }
}
function store() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: the game lives until the page closes */ }
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const same = (a, b) => a.trim().toLocaleLowerCase("da") === b.trim().toLocaleLowerCase("da");
// A team is its players in their order of play.
const teamOf = ids => state.teams.find(t => t.ids.join() === ids.join());
const playerName = id => state.roster.find(p => p.id === id).name;
function renamePlayer(id, name) {
  const fix = g => g && { ...g, players: g.players.map((n, i) => (g.ids[i] === id ? name : n)) };
  state.roster = state.roster.map(p => (p.id === id ? { ...p, name } : p));
  state.game = fix(state.game); state.undo = state.undo.map(fix);
}
function askName(question, old, others) {
  const name = prompt(question, old)?.trim().slice(0, 24);
  if (!name) return null;
  if (others.some(o => same(o, name))) { alert(`${name} findes allerede.`); return null; }
  return name;
}
const goalOf = type => state.goals[type] ?? GAMES[type].goal;
const signed = n => (n > 0 ? "+" : "") + n;
const setGame = (game, undoable) => {
  if (undoable) state.undo = [...state.undo, { ...state.game, hand: state.game.hand }].slice(-30);
  state.game = game;
};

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
    hint(g) { return g.hand.length ? `${g.hand.length} kort talt` : ""; },
    keys(g) {
      const side = (sign, title) => {
        const sum = g.hand.filter(t => t[0] === sign).reduce((a, t) => a + Number(t), 0);
        return `<div class="side ${sign === "-" ? "minus" : ""}"><p><span class="grow">${title}</span><b>${signed(sum)}</b></p>${CARDS_500.map(({ value, name }) => { const count = g.hand.filter(t => t === sign + value).length;
          return `<button data-do="card" data-card="${sign}${value}" aria-label="${name} ${title.toLowerCase()}, ${sign}${value}. ${count} talt"><span class="grow">${name}<small>${sign}${value}</small></span>${count ? `<b class="count">${count}</b>` : ""}</button>`; }).join("")}</div>`;
      };
      return `<div class="sides">${side("+", "På bordet")}${side("-", "På hånden")}</div>
        <div class="row even"><button data-do="untap" ${g.hand.length ? "" : "disabled"} aria-label="Fjern sidste kort">Fjern sidste</button><button data-do="clear" ${g.hand.length ? "" : "disabled"}>Ryd kort</button></div>`;
    },
  },
};

const views = {
  setup() {
    const { roster, picked, teams, editing } = state, team = teamOf(picked);
    const tools = (kind, id, name) => `<button class="icon" data-do="rename${kind}" data-id="${id}" aria-label="Omdøb ${esc(name)}">✎</button><button class="icon" data-do="delete${kind}" data-id="${id}" aria-label="Slet ${esc(name)}">✕</button>`;
    return `<div class="row"><h1 class="grow">Nyt spil</h1>${roster.length ? `<button data-do="editMode" aria-pressed="${editing}">${editing ? "Færdig" : "Rediger"}</button>` : ""}</div>
      ${editing ? "" : `<div class="games" role="group" aria-label="Vælg spil">${Object.entries(GAMES).map(([type, { name, about, mark }]) => `<button data-do="chooseGame" data-type="${type}" data-game="${type}" aria-pressed="${type === state.type}"><span class="mark" aria-hidden="true">${mark}</span><span class="name">${name}<small>${about}</small></span></button>`).join("")}</div>`}
      ${teams.length ? `<h2>Hold</h2>${editing ? `<ul class="list">${teams.map(t => `<li class="row"><span class="grow name">${esc(t.name)}</span>${tools("Team", t.id, t.name)}</li>`).join("")}</ul>`
        : `<div class="chips">${teams.map(t => `<button data-do="pickTeam" data-id="${t.id}" aria-pressed="${t === team}">${esc(t.name)}</button>`).join("")}</div>`}` : ""}
      <h2>Spillere</h2>
      ${roster.length ? `<ul class="list">${roster.map(({ id, name }) => { const place = picked.indexOf(id) + 1; return editing ? `<li class="row"><span class="grow name">${esc(name)}</span>${tools("Player", id, name)}</li>`
        : `<li><button class="player" data-do="togglePlayer" data-id="${id}" aria-pressed="${place > 0}" ${!place && picked.length >= MAX_PLAYERS ? "disabled" : ""}><span class="place">${place || ""}</span><span class="grow name">${esc(name)}</span></button></li>`; }).join("")}</ul>` : `<p class="gray">Tilføj dem, du spiller med. De bliver husket til næste gang.</p>`}
      <form class="row" id="add"><input class="grow" name="name" placeholder="Ny spiller" aria-label="Ny spiller" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done"><button>Tilføj</button></form>
      ${picked.length >= 2 && !team && !editing ? `<button data-do="saveTeam">Gem de ${picked.length} valgte som hold</button>` : ""}
      <label class="row"><span class="grow">Der spilles til</span><input type="number" inputmode="numeric" data-goal min="1" max="9999" value="${goalOf(state.type)}"></label>
      ${state.history.length ? `<h2>Tidligere spil</h2>${historyList()}` : ""}
      <div class="bottom startbar"><button class="main" data-do="start" ${picked.length < 2 ? "disabled" : ""}>${picked.length < 2 ? "Vælg mindst 2 spillere" : `Start ${GAMES[state.type].name} med ${picked.length}`}</button></div>`;
  },
  play() {
    const g = state.game, sums = totals(g), won = winner(g), last = g.rounds.length - 1, { p, r } = g.sel;
    const editing = r < last || !!g.rounds[r][p];
    if (won >= 0 && !g.fixing) return `<div class="hero"><div class="bigcard"><b>${sums[won]}</b><span>point</span></div><div class="grow"><h1>${esc(g.players[won])} vandt</h1><p class="gray">Efter ${g.rounds.length} ${g.rounds.length === 1 ? "runde" : "runder"}</p></div></div>
      ${ranking(g.players, sums)}
      <div class="bottom"><div class="row actions"><button data-do="undo" ${state.undo.length ? "" : "disabled"}>Fortryd</button><button class="main" data-do="finish">Nyt spil</button></div></div>`;
    const pad = PADS[g.type ?? "flop7"];
    return `<div class="hero"><div class="bigcard" aria-live="polite"><b>${handPoints(g)}</b><span>point</span></div>
        <div class="grow"><h1>${esc(g.players[p])}</h1><p class="gray">${editing ? "Retter runde" : "Runde"} ${r + 1} · ${pad.hint(g) || `først til ${g.goal}`}</p></div></div>
      <div class="players">${g.players.map((name, i) => { const e = g.rounds[last][i]; return `<button data-do="pick" data-p="${i}" class="${e ? "done" : ""}" aria-pressed="${i === p}"><span>${esc(name)}</span><b>${sums[i]}</b><small>${!e ? "" : e.bust ? "Bust" : signed(entryPoints(g, e))}</small></button>`; }).join("")}</div>
      <div class="bottom">${pad.keys(g)}
        <div class="row actions"><button data-do="undo" ${state.undo.length ? "" : "disabled"}>Fortryd</button><button class="main" data-do="save">${editing ? "Gem rettelse" : "Gem point"}</button></div></div>`;
  },
  rounds() {
    const g = state.game, sums = totals(g);
    return `<h1>${rulesOf(g).name}, runder</h1><p class="gray">Tryk på et tal for at rette det, eller på et navn for at omdøbe.</p>
      <div class="scroll"><table><thead><tr><th><span aria-label="Runde">#</span></th>${g.players.map((name, p) => `<th><button data-do="rename" data-p="${p}">${esc(name)}</button></th>`).join("")}</tr></thead>
      <tbody>${g.rounds.map((round, r) => `<tr><td>${r + 1}</td>${round.map((e, p) => `<td><button data-do="edit" data-p="${p}" data-r="${r}" aria-label="${esc(g.players[p])}, runde ${r + 1}: ${e ? (e.bust ? "bust" : entryPoints(g, e)) : "mangler"}">${!e ? "·" : e.bust ? "Bust" : entryPoints(g, e)}</button></td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr><td></td>${sums.map(s => `<td>${s}</td>`).join("")}</tr></tfoot></table></div>
      <h2>Stilling</h2>${ranking(g.players, sums)}`;
  },
  history() {
    return `<h1>Tidligere spil</h1>${state.history.length ? historyList() : `<p class="gray">Færdige spil bliver gemt her.</p>`}
      <div class="bottom"><button data-do="quit">Afslut dette spil</button></div>`;
  },
};

function ranking(players, sums) {
  const best = Math.max(1, ...sums), order = players.map((_, p) => p).sort((a, b) => sums[b] - sums[a]);
  return `<ol class="list">${order.map(p => { const place = 1 + sums.filter(s => s > sums[p]).length; return `<li class="rank ${place === 1 && sums[p] > 0 ? "first" : ""}"><span>${place}.</span><span>${esc(players[p])}</span><div class="bar" style="width:${Math.max(0, sums[p] / best * 100)}%"></div><b>${sums[p]}</b></li>`; }).join("")}</ol>`;
}
function historyList() {
  return state.history.map((h, i) => `<section class="game"><div class="row"><p class="grow gray"><b>${rulesOf(h).name}</b> · ${new Date(h.at).toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" })}</p><button class="icon" data-do="forget" data-i="${i}" aria-label="Slet spillet">✕</button></div>${ranking(h.players, h.totals)}</section>`).join("");
}

function render() {
  const view = state.game ? state.view : "setup";
  const active = document.activeElement, focus = active?.dataset?.do ? { ...active.dataset } : null;
  document.documentElement.dataset.game = state.game ? state.game.type ?? "flop7" : state.type;
  app.innerHTML = views[view]();
  tabs.innerHTML = state.game ? [["play", "Spil"], ["rounds", "Runder"], ["history", "Tidligere"]].map(([id, label]) => `<button data-do="view" data-view="${id}" ${id === view ? 'aria-current="page"' : ""}>${label}</button>`).join("") : "";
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
    state.game = { ...newGame(state.type, state.picked.map(playerName), goalOf(state.type)), ids: [...state.picked] };
    state.undo = []; state.view = "play"; state.editing = false;
  },
  card({ card }) { state.game = tapCard(state.game, card); },
  untap() { state.game = { ...state.game, hand: state.game.hand.slice(0, -1) }; },
  clear() { state.game = { ...state.game, hand: [] }; },
  pick({ p }) { state.game = select(state.game, +p, state.game.rounds.length - 1); },
  save() { setGame({ ...saveEntry(state.game, { hand: state.game.hand, bust: false }), fixing: false }, true); },
  bust() { setGame({ ...saveEntry(state.game, { hand: [], bust: true }), fixing: false }, true); },
  undo() { if (state.undo.length) { state.game = state.undo.at(-1); state.undo = state.undo.slice(0, -1); } },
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
    if (winner(g) >= 0) state.history = [{ at: Date.now(), type: g.type, players: g.players, totals: totals(g) }, ...state.history].slice(0, 100);
    state.game = null; state.undo = [];
  },
  quit() { if (winner(state.game) >= 0 || confirm("Afslut spillet uden at gemme det?")) actions.finish(); },
  forget({ i }) { if (confirm("Slet dette spil?")) state.history = state.history.filter((_, j) => j !== +i); },
};

document.addEventListener("click", event => {
  const button = event.target.closest("[data-do]");
  if (!button || button.disabled) return;
  const { do: name, ...args } = button.dataset, before = state.view + !!state.game;
  actions[name](args);
  render();
  if (before !== state.view + !!state.game) scrollTo(0, 0);
});
document.addEventListener("submit", event => {
  event.preventDefault();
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
render();
