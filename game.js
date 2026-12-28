// The rules, with no DOM. Used by app.js and test.js.
// A new game needs 1 entry in GAMES here, 1 pad in PADS (app.js) and its colors in style.css.

// FLOP 7
const NUMBERS = Array.from({ length: 13 }, (_, i) => String(i));
const MODIFIERS = ["x2", "+2", "+4", "+6", "+8", "+10"];
const SEVEN_BONUS = 15;

const numberCards = hand => hand.filter(card => NUMBERS.includes(card));

// x2 doubles the number cards only. The + cards and the 7 card bonus are added after.
function flopPoints(hand) {
  const numbers = numberCards(hand);
  const sum = numbers.reduce((total, card) => total + Number(card), 0) * (hand.includes("x2") ? 2 : 1);
  const plus = hand.filter(card => card.startsWith("+")).reduce((total, card) => total + Number(card), 0);
  return sum + plus + (numbers.length === 7 ? SEVEN_BONUS : 0);
}

function flopTap(hand, card) {
  if (hand.includes(card)) return hand.filter(c => c !== card);
  if (NUMBERS.includes(card) && numberCards(hand).length >= 7) return hand;
  return [...hand, card];
}

// 500 (Danish rummy). The hand is the list of taps: "+25" is a joker on the table, "-25" one left in the hand.
const CARDS_500 = [{ value: 25, name: "Joker" }, { value: 15, name: "Es" }, { value: 10, name: "10, B, D, K" }, { value: 5, name: "2 til 9" }];

// All cards of all games, by the names that a hand holds.
const CARD_NAMES = [...NUMBERS, ...MODIFIERS, ...CARDS_500.flatMap(({ value }) => ["+" + value, "-" + value])];

const GAMES = {
  flop7: { name: "Flop 7", about: "Saml 7 kort", mark: "7", goal: 200, points: flopPoints, tap: flopTap },
  rummy500: { name: "500", about: "Dansk rommy", mark: "A", goal: 500, fine: 50, points: hand => hand.reduce((sum, tap) => sum + Number(tap), 0), tap: (hand, tap) => [...hand, tap] },
};

// THE SCORE SHEET, the same for all games. An entry is {hand, bust}, or null while the player has no score in that round.
const rulesOf = game => GAMES[game.type] ?? GAMES.flop7;   // games saved before 500 came have no type
const handPoints = game => rulesOf(game).points(game.hand);
const entryPoints = (game, entry) => (!entry || entry.bust ? 0 : rulesOf(game).points(entry.hand));
// A fine (500: taking the pile without being able to meld) is noted during the round, in game.fines["round/player"] as a count.
// It goes into the total together with the player's cards, when they are counted.
const finesOf = (game, p, r) => game.fines?.[`${r}/${p}`] ?? 0;
const finePoints = (game, p, r) => -finesOf(game, p, r) * (rulesOf(game).fine ?? 0) || 0;
const roundPoints = (game, p, r) => (game.rounds[r]?.[p] ? entryPoints(game, game.rounds[r][p]) + finePoints(game, p, r) : 0);
function addFine(game, p, r, by) {
  const { [`${r}/${p}`]: old = 0, ...fines } = game.fines ?? {}, count = Math.max(0, Math.min(20, old + by));
  return tidy({ ...game, fines: count ? { ...fines, [`${r}/${p}`]: count } : fines });
}
const tapCard = (game, card) => ({ ...game, hand: rulesOf(game).tap(game.hand, card) });

const newGame = (type, players, goal) => ({ type, players, goal, rounds: [players.map(() => null)], sel: { p: 0, r: 0 }, hand: [], startedAt: Date.now() });

const totals = game => game.players.map((_, p) => game.rounds.reduce((sum, _, r) => sum + roundPoints(game, p, r), 0));

// The game ends after a full round when 1 player leads with the goal or more. A tie plays on.
function winner(game) {
  if (!game.rounds.every(round => round.every(Boolean))) return -1;
  const sums = totals(game), best = Math.max(...sums);
  return best >= game.goal && sums.filter(s => s === best).length === 1 ? sums.indexOf(best) : -1;
}

// The last round is the open one: a new round starts when all have a score and nobody has won.
// A correction can end the game early or open it again, so this is worked out anew after each change.
function tidy(game) {
  const rounds = [...game.rounds];
  while (rounds.length > 1 && rounds.at(-1).every(e => !e)) rounds.pop();
  const next = { ...game, rounds };
  return rounds.every(round => round.every(Boolean)) && winner(next) < 0 ? { ...next, rounds: [...rounds, game.players.map(() => null)] } : next;
}

const setEntry = (game, p, r, entry) => tidy({ ...game, rounds: game.rounds.map((round, i) => (i === r ? round.map((old, j) => (j === p ? entry : old)) : round)) });

// With more phones a score can be missing in a round before the last one, so that round comes first.
function openRound(game) {
  const r = game.rounds.findIndex(round => !round.every(Boolean));
  return r < 0 ? game.rounds.length - 1 : r;
}

function saveEntry(game, entry) {
  const { p, r } = game.sel, next = setEntry(game, p, r, entry);
  return selectNext(next, r === openRound(next) ? p : -1);
}

function selectNext(game, after = -1) {
  const r = openRound(game), n = game.players.length;
  for (let i = 1; i <= n; i++) {
    const p = (after + i + n) % n;
    if (!game.rounds[r][p]) return { ...game, sel: { p, r }, hand: [] };
  }
  return { ...game, sel: { p: 0, r }, hand: [] };
}

function select(game, p, r) {
  const entry = game.rounds[r][p];
  return { ...game, sel: { p, r }, hand: entry && !entry.bust ? entry.hand : [] };
}

if (typeof module !== "undefined") module.exports = { GAMES, CARD_NAMES, tidy, addFine, finePoints, setEntry, openRound, handPoints, tapCard, newGame, totals, winner, saveEntry, select, selectNext, entryPoints };
