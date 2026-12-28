// Sharing between phones, with no DOM and no network. Used by app.js and test.js.
// All that a group shares is a flat set of records, and the newest write of each record wins:
//   p/<id> a player, t/<id> a team, h/<id> a finished game, g/<id> a game in progress, e/<game id>/<round>/<player> 1 score,
//   x/<game id>/<round>/<player> the fines of that player in that round.
// The document keeps each record as [value, time, device]. A deleted record stays as null, so that it cannot come back.
const CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", CODE_LENGTH = 12;   // 60 bits, with no 0, 1, I and O
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), n => CODE_CHARS[n % CODE_CHARS.length]).join("");
const showCode = code => code.match(/.{4}/g).join("-");
// Takes the code as typed, or the invitation link around it.
function readCode(text) {
  const code = String(text).trim().replace(/^.*[#&?]gruppe=/s, "").toUpperCase().replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every(c => CODE_CHARS.includes(c)) ? code : null;
}

const rules = typeof module === "undefined" ? { GAMES, tidy, openRound, selectNext, CARD_NAMES } : require("./game.js");
const sameName = (a, b) => a.trim().toLocaleLowerCase("da") === b.trim().toLocaleLowerCase("da");
const isId = id => typeof id === "string" && /^[\w-]{1,40}$/.test(id);
const isList = (list, max, ok) => Array.isArray(list) && list.length <= max && list.every(ok);
const isName = name => typeof name === "string" && name.trim() !== "" && name.length <= 24;

// The value as it must look, with its fields in 1 order, or undefined. What other phones send goes through here.
const SHAPES = {
  p: v => isName(v.name) ? { name: v.name } : undefined,
  t: v => isName(v.name) && isList(v.ids, 18, isId) ? { name: v.name, ids: v.ids } : undefined,
  h: v => Number.isFinite(v.at) && rules.GAMES[v.type] && isList(v.players, 18, isName) && isList(v.totals, 18, Number.isFinite) && v.totals.length === v.players.length
    ? { at: v.at, type: v.type, players: v.players, totals: v.totals } : undefined,
  g: v => rules.GAMES[v.type] && isList(v.players, 18, isName) && isList(v.ids, 18, isId) && v.ids.length === v.players.length && v.ids.length > 1 && Number.isFinite(v.goal) && Number.isFinite(v.startedAt)
    ? { type: v.type, players: v.players, ids: v.ids, goal: v.goal, startedAt: v.startedAt } : undefined,
  x: v => Number.isInteger(v.count) && v.count > 0 && v.count <= 20 ? { count: v.count } : undefined,
  e: v => isList(v.hand, 200, c => rules.CARD_NAMES.includes(c)) ? { hand: v.hand, bust: !!v.bust } : undefined,
};
const isKey = key => /^([pthg]\/[\w-]{1,40}|[ex]\/[\w-]{1,40}\/\d{1,3}\/\d{1,2})$/.test(key);
function clean(key, value) {
  if (!isKey(key)) return undefined;
  return value === null ? null : typeof value === "object" ? SHAPES[key[0]](value) : undefined;
}

const openGames = state => [state.game, ...state.paused].filter(Boolean);
function toRecords(state) {
  const records = {};
  for (const { id, ...player } of state.roster) records["p/" + id] = player;
  for (const { id, ...team } of state.teams) records["t/" + id] = team;
  for (const { id, ...game } of state.history) records["h/" + id] = game;
  for (const game of openGames(state)) {
    records["g/" + game.id] = game;
    game.rounds.forEach((round, r) => round.forEach((entry, p) => { if (entry) records[`e/${game.id}/${r}/${p}`] = entry; }));
    for (const [place, count] of Object.entries(game.fines ?? {})) records[`x/${game.id}/${place}`] = { count };
  }
  return Object.fromEntries(Object.entries(records).map(([key, value]) => [key, clean(key, value)]).filter(([, value]) => value));
}

// Writes what the person changed into the document, and returns only that.
function commit(doc, records, device, now = Date.now()) {
  const changes = {};
  const time = Math.max(now, ...Object.values(doc).map(record => record[1] + 1));
  const put = (key, value) => { doc[key] = changes[key] = [value, time, device]; };
  for (const [key, value] of Object.entries(records)) if (JSON.stringify(doc[key]?.[0]) !== JSON.stringify(value)) put(key, value);
  for (const key of Object.keys(doc)) if (doc[key][0] !== null && !records[key]) put(key, null);
  sweep(doc);
  return changes;
}

// Takes in records from another phone, and returns those that were news.
function merge(doc, incoming) {
  const news = {};
  for (const [key, record] of Object.entries(incoming ?? {})) {
    if (!Array.isArray(record)) continue;
    const [raw, time, device] = record, value = clean(key, raw), mine = doc[key];
    if (value === undefined || !Number.isFinite(time) || typeof device !== "string") continue;
    if ("ex".includes(key[0]) && doc["g/" + key.split("/")[1]]?.[0] === null) continue;
    if (!mine || time > mine[1] || (time === mine[1] && device > mine[2])) doc[key] = news[key] = [value, time, device];
  }
  sweep(doc);
  return news;
}

// A game that is over needs none of its scores.
function sweep(doc) {
  for (const key of Object.keys(doc)) if ("ex".includes(key[0]) && doc["g/" + key.split("/")[1]]?.[0] === null) delete doc[key];
}

// The state of the app after a merge. What belongs to this phone alone (who is picked, the cards being tapped) stays.
function fromRecords(doc, state) {
  const all = kind => Object.keys(doc).filter(key => key.startsWith(kind + "/") && doc[key][0]).sort().map(key => ({ id: key.slice(2), ...doc[key][0] }));
  // 2 phones that both know "Ida" have 2 ids for her. The first id stays, on all phones alike.
  const roster = [], alias = {};
  for (const player of all("p")) {
    const known = roster.find(p => sameName(p.name, player.name));
    if (known) alias[player.id] = known.id; else roster.push(player);
  }
  const real = ids => [...new Set(ids.map(id => alias[id] ?? id))].filter(id => roster.some(p => p.id === id));
  const teams = [];
  for (const team of all("t").map(t => ({ ...t, ids: real(t.ids) }))) {
    if (team.ids.length > 1 && !teams.some(t => sameName(t.name, team.name) && t.ids.join() === team.ids.join())) teams.push(team);
  }
  const scores = {}, fines = {};
  for (const key of Object.keys(doc)) if (key[0] === "x" && doc[key][0]) { const [, id, r, p] = key.split("/"); (fines[id] ??= {})[`${r}/${p}`] = doc[key][0].count; }
  for (const key of Object.keys(doc)) if (key[0] === "e" && doc[key][0]) { const [, id, r, p] = key.split("/"); (scores[id] ??= []).push([+r, +p, doc[key][0]]); }
  const games = all("g").map(({ id, ...g }) => {
    const mine = scores[id] ?? [], rounds = Array.from({ length: 1 + Math.max(0, ...mine.map(([r]) => r)) }, () => g.players.map(() => null));
    for (const [r, p, entry] of mine) if (p < g.players.length) rounds[r][p] = entry;
    const old = openGames(state).find(o => o.id === id);
    const game = rules.tidy({ ...g, id, ids: g.ids.map(i => alias[i] ?? i), rounds, fines: fines[id] ?? {}, sel: { p: 0, r: 0 }, hand: [] });
    if (!old) return rules.selectNext(game);
    const { p, r } = old.sel, there = !!game.rounds[r], next = { ...game, sel: old.sel, hand: old.hand, fixing: !!old.fixing && there };
    // Somebody else has just given this player a score, so go on to the next one.
    const taken = there && !old.rounds[r]?.[p] && game.rounds[r][p] && !old.hand.length;
    return !there || taken ? rules.selectNext(next, r === rules.openRound(game) ? p : -1) : next;
  });
  return { ...state, roster, teams, picked: real(state.picked), history: all("h").sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1)),
    game: games.find(g => g.id === state.game?.id) ?? null, paused: games.filter(g => g.id !== state.game?.id).sort((a, b) => b.startedAt - a.startedAt) };
}

if (typeof module !== "undefined") module.exports = { newCode, showCode, readCode, toRecords, commit, merge, fromRecords };
