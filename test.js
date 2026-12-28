// Run: node test.js
const assert = require("node:assert");
const { GAMES, tapCard, newGame, totals, winner, saveEntry, select } = require("./game.js");
assert.equal(GAMES.flop7.points(["5", "7", "12", "x2", "+4"]), 52);
assert.equal(GAMES.flop7.points(["x2", "+10"]), 10);
assert.equal(GAMES.flop7.points(["0", "1", "2", "3", "4", "5", "6"]), 36);
assert.equal(GAMES.flop7.points(["12", "11", "10", "9", "8", "7", "6", "x2", "+2", "+4", "+6", "+8", "+10"]), 171);
assert.equal(GAMES.flop7.tap(["0", "1", "2", "3", "4", "5", "6"], "7").length, 7);
const hand = (...cards) => ({ hand: cards, bust: false }), bust = { hand: [], bust: true };
let g = newGame("flop7", ["A", "B"], 20);
g = saveEntry(g, hand("12")); assert.deepEqual(g.sel, { p: 1, r: 0 });
g = saveEntry(g, bust); assert.deepEqual(g.sel, { p: 0, r: 1 });
g = saveEntry(g, hand("8")); assert.equal(winner(g), -1);           // the round must end first
g = saveEntry(g, hand("12", "8")); assert.equal(winner(g), -1);     // 20 to 20: play on
assert.equal(g.rounds.length, 3);
g = saveEntry(select(g, 0, 0), hand("11")); assert.equal(winner(g), 1);   // a correction settles it
assert.equal(g.rounds.length, 2);
g = saveEntry(select(g, 0, 0), hand("12")); assert.equal(g.rounds.length, 3); // and opens it again
assert.deepEqual(totals(g), [20, 20]);
// 500: the table counts up, the hand counts down, and a total can go below 0
let f = newGame("rummy500", ["A", "B"], 500);
for (const tap of ["+25", "+15", "+10", "+5", "+5"]) f = tapCard(f, tap);
f = saveEntry(f, { hand: f.hand, bust: false });
f = saveEntry(f, { hand: ["+15", "-25", "-15"], bust: false });
assert.deepEqual(totals(f), [60, -25]); assert.equal(winner(f), -1);
// a game saved before the types came is Flop 7
const old = { ...newGame("flop7", ["A", "B"], 200), type: undefined };
assert.deepEqual(totals(saveEntry(old, hand("x2", "12"))), [24, 0]);

// SHARING: 2 phones with a document each
const { newCode, showCode, readCode, toRecords, commit, merge, fromRecords } = require("./sync.js");
const code = newCode();
assert.equal(readCode(showCode(code).toLowerCase()), code);
assert.equal(readCode(`https://example.com/Flop7/#gruppe=${code}`), code);
assert.equal(readCode("ABC"), null);
const phone = (device, more) => ({ device, doc: {}, state: { roster: [], teams: [], picked: [], history: [], paused: [], game: null, ...more } });
let clock = 1000;
const save = a => commit(a.doc, toRecords(a.state), a.device, ++clock);
const give = (records, b) => { if (Object.keys(merge(b.doc, JSON.parse(JSON.stringify(records)))).length) { b.state = fromRecords(b.doc, b.state); save(b); } };
const meet = (a, b) => { for (let i = 0; i < 3; i++) { give(a.doc, b); give(b.doc, a); } };
const alike = (a, b) => assert.deepEqual(toRecords(a.state), toRecords(b.state));
const one = phone("one", { roster: [{ id: "a1", name: "Ida" }, { id: "a2", name: "Bo" }], teams: [{ id: "t1", name: "Familien", ids: ["a1", "a2"] }] });
const two = phone("two", { roster: [{ id: "b1", name: "ida" }, { id: "b2", name: "Liv" }], teams: [{ id: "t2", name: "Familien", ids: ["b1", "b2"] }], picked: ["b2", "b1"] });
save(one); save(two); meet(one, two); alike(one, two);
assert.deepEqual(two.state.roster.map(p => p.id), ["a1", "a2", "b2"]);            // 1 Ida, not 2
assert.deepEqual(two.state.picked, ["b2", "a1"]);
one.state.game = { ...newGame("flop7", ["Ida", "Bo", "Liv"], 200), id: "g1", ids: ["a1", "a2", "b2"] };
give(save(one), two); assert.equal(two.state.paused.length, 1);
two.state.game = two.state.paused.pop();
// both write at once, for 2 players
one.state.game = saveEntry(one.state.game, hand("12"));
two.state.game = saveEntry(select(two.state.game, 2, 0), hand("7"));
const from1 = save(one), from2 = save(two);
give(from2, one); give(from1, two); alike(one, two);
assert.deepEqual(totals(one.state.game), [12, 0, 7]);
assert.deepEqual(one.state.game.sel, { p: 1, r: 0 }); assert.deepEqual(two.state.game.sel, { p: 1, r: 0 });
// cards that are being tapped stay, also when somebody else gives that player a score
two.state.game = tapCard(two.state.game, "5");
one.state.game = saveEntry(one.state.game, bust); give(save(one), two); alike(one, two);
assert.deepEqual(two.state.game.hand, ["5"]); assert.equal(two.state.game.rounds.length, 2);
// a game that ends goes for both, also for one that was away and kept writing
two.state.game = saveEntry(select(two.state.game, 0, 1), hand("1")); save(two);
one.state.history = [{ id: "g1", at: 5, type: "flop7", players: ["Ida", "Bo", "Liv"], totals: [12, 0, 7] }]; one.state.game = null; save(one);
meet(one, two); alike(one, two);
assert.equal(two.state.game, null); assert.equal(two.state.history.length, 1); assert.ok(!Object.keys(two.doc).some(k => k.startsWith("e/")));
// what is deleted stays deleted, and nonsense is left out
one.state.roster = one.state.roster.filter(p => p.id !== "a2"); save(one); meet(two, one); alike(one, two); assert.equal(two.state.roster.length, 2);
const before = JSON.stringify(one.doc);
merge(one.doc, { "p/x": [{ name: 5 }, 9e9, "z"], "q/x": [{}, 9e9, "z"], 'p/"><b>': [{ name: "A" }, 9e9, "z"], "g/y": [{ type: "none" }, 9e9, "z"], "p/y": 3, "p/z": [{ name: "A" }, "9", "z"], "e/k/0/0": [{ hand: ["<b>"] }, 9e9, "z"] });
assert.equal(JSON.stringify(one.doc), before);
// 500: a fine waits for the count, follows to the other phone, and can be taken back
const { addFine } = require("./game.js");
const three = phone("three", {}), four = phone("four", {});
three.state.roster = [{ id: "a1", name: "Ida" }, { id: "a2", name: "Bo" }];
three.state.game = { ...newGame("rummy500", ["Ida", "Bo"], 500), id: "g2", ids: ["a1", "a2"] };
three.state.game = addFine(three.state.game, 1, 0, 1);
give(save(three), four);
let h = four.state.paused[0];
assert.deepEqual(totals(h), [0, 0]); assert.deepEqual(h.fines, { "0/1": 1 });
h = saveEntry(h, { hand: ["+25"], bust: false }); h = saveEntry(h, { hand: ["+15", "+10"], bust: false });
assert.deepEqual(totals(h), [25, -25]); assert.equal(h.rounds.length, 2);
assert.deepEqual(totals(addFine(h, 1, 0, -1)), [25, 25]); assert.deepEqual(addFine(h, 1, 0, -1).fines, {});
four.state.paused = []; four.state.game = addFine(h, 1, 0, -1); save(four); meet(three, four); alike(three, four);
assert.deepEqual(totals(three.state.game), [25, 25]);
console.log("ok");
