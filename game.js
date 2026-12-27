// The rules, with no DOM. Used by app.js and test.js.
const NUMBERS = Array.from({ length: 13 }, (_, i) => String(i));
const MODIFIERS = ["x2", "+2", "+4", "+6", "+8", "+10"];
const SEVEN_BONUS = 15;

const numberCards = hand => hand.filter(card => NUMBERS.includes(card));

// x2 doubles the number cards only. The + cards and the 7 card bonus are added after.
function handPoints(hand) {
  const numbers = numberCards(hand);
  const sum = numbers.reduce((total, card) => total + Number(card), 0) * (hand.includes("x2") ? 2 : 1);
  const plus = hand.filter(card => card.startsWith("+")).reduce((total, card) => total + Number(card), 0);
  return sum + plus + (numbers.length === 7 ? SEVEN_BONUS : 0);
}

function toggleCard(hand, card) {
  if (hand.includes(card)) return hand.filter(c => c !== card);
  if (NUMBERS.includes(card) && numberCards(hand).length >= 7) return hand;
  return [...hand, card];
}

// An entry is {hand, bust}, or null while the player has no score in that round.
const entryPoints = entry => (!entry || entry.bust ? 0 : handPoints(entry.hand));

const newGame = (players, goal) => ({ players, goal, rounds: [players.map(() => null)], sel: { p: 0, r: 0 }, hand: [], startedAt: Date.now() });

const totals = game => game.players.map((_, p) => game.rounds.reduce((sum, round) => sum + entryPoints(round[p]), 0));

// The game ends after a full round when 1 player leads with the goal or more. A tie plays on.
function winner(game) {
  if (!game.rounds.every(round => round.every(Boolean))) return -1;
  const sums = totals(game), best = Math.max(...sums);
  return best >= game.goal && sums.filter(s => s === best).length === 1 ? sums.indexOf(best) : -1;
}

function saveEntry(game, entry) {
  const { p, r } = game.sel;
  let rounds = game.rounds.map((round, i) => (i === r ? round.map((old, j) => (j === p ? entry : old)) : round));
  // A correction can end the game early or open it again, so the open round is worked out anew.
  if (rounds.length > 1 && rounds.at(-1).every(e => !e)) rounds = rounds.slice(0, -1);
  let next = { ...game, rounds, hand: [] };
  if (rounds.at(-1).every(Boolean) && winner(next) < 0) next = { ...next, rounds: [...rounds, game.players.map(() => null)] };
  return selectNext(next, r === next.rounds.length - 1 ? p : -1);
}

function selectNext(game, after = -1) {
  const r = game.rounds.length - 1, n = game.players.length;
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

if (typeof module !== "undefined") module.exports = { handPoints, toggleCard, newGame, totals, winner, saveEntry, select, selectNext, entryPoints };
