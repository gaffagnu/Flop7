// Run: node test.js
const assert = require("node:assert");
const { handPoints, toggleCard, newGame, totals, winner, saveEntry, select } = require("./game.js");
assert.equal(handPoints(["5", "7", "12", "x2", "+4"]), 52);
assert.equal(handPoints(["x2", "+10"]), 10);
assert.equal(handPoints(["0", "1", "2", "3", "4", "5", "6"]), 36);
assert.equal(handPoints(["12", "11", "10", "9", "8", "7", "6", "x2", "+2", "+4", "+6", "+8", "+10"]), 171);
assert.equal(toggleCard(["0", "1", "2", "3", "4", "5", "6"], "7").length, 7);
const hand = (...cards) => ({ hand: cards, bust: false }), bust = { hand: [], bust: true };
let g = newGame(["A", "B"], 20);
g = saveEntry(g, hand("12")); assert.deepEqual(g.sel, { p: 1, r: 0 });
g = saveEntry(g, bust); assert.deepEqual(g.sel, { p: 0, r: 1 });
g = saveEntry(g, hand("8")); assert.equal(winner(g), -1);           // the round must end first
g = saveEntry(g, hand("12", "8")); assert.equal(winner(g), -1);     // 20 to 20: play on
assert.equal(g.rounds.length, 3);
g = saveEntry(select(g, 0, 0), hand("11")); assert.equal(winner(g), 1);   // a correction settles it
assert.equal(g.rounds.length, 2);
g = saveEntry(select(g, 0, 0), hand("12")); assert.equal(g.rounds.length, 3); // and opens it again
assert.deepEqual(totals(g), [20, 20]);
console.log("ok");
