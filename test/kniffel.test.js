const test = require('node:test');
const assert = require('node:assert/strict');
const { createKniffel, kniffelCategories, kniffelScore } = require('../kniffel');

test('scores matching dice, combinations, and scratches', () => {
  assert.equal(kniffelScore('threes', [3, 3, 3, 4, 4]), 9);
  assert.equal(kniffelScore('threeKind', [3, 3, 3, 4, 4]), 17);
  assert.equal(kniffelScore('fourKind', [3, 3, 3, 4, 4]), 0);
  assert.equal(kniffelScore('fullHouse', [3, 3, 3, 4, 4]), 25);
  assert.equal(kniffelScore('fullHouse', [3, 3, 3, 3, 3]), 0);
  assert.equal(kniffelScore('fourKind', [3, 3, 3, 3, 3]), 15);
  assert.equal(kniffelScore('kniffel', [3, 3, 3, 3, 3]), 50);
  assert.equal(kniffelScore('smallStraight', [2, 3, 4, 5, 5]), 30);
  assert.equal(kniffelScore('largeStraight', [2, 3, 4, 5, 5]), 0);
  assert.equal(kniffelScore('largeStraight', [6, 2, 5, 4, 3]), 40);
  assert.equal(kniffelScore('chance', [1, 2, 3, 4, 6]), 16);
  assert.throws(() => kniffelScore('chance', [1, 2, 3, 4, 7]), /ungültig/i);
  assert.throws(() => kniffelScore('chance', Array(5)), /ungültig/i);
});

test('tracks turns, occupied categories, upper bonus, and game completion', () => {
  const engine = createKniffel(2);
  const { game } = engine;
  for (const [index, category] of kniffelCategories.entries()) {
    const dice = category.number ? Array(5).fill(category.number) : [1, 2, 3, 4, 5];
    engine.record(category.key, dice);
    assert.equal(game.player, 1);
    engine.record(category.key, dice);
    assert.equal(game.player, 0);
    assert.equal(game.round, Math.min(index + 2, 13));
    if (index === 0) assert.throws(() => engine.record(category.key, dice), /bereits ausgefüllt/);
  }
  assert.equal(game.complete, true);
  assert.deepEqual(engine.totals(0), { upper: 105, bonus: 35, lower: 85, total: 225 });
  assert.throws(() => engine.record('chance', [1, 2, 3, 4, 5]), /bereits beendet/);
});

test('awards the upper bonus at 63 points, but not below', () => {
  const engine = createKniffel(1);
  for (const category of kniffelCategories.slice(0, 5)) {
    engine.record(category.key, [category.number, category.number, category.number, 6, 6]);
  }
  assert.equal(engine.totals(0).bonus, 0);
  engine.record('sixes', [6, 6, 6, 6, 6]);
  assert.equal(engine.totals(0).upper, 75);
  assert.equal(engine.totals(0).bonus, 35);

  const exact = createKniffel(1);
  for (const category of kniffelCategories.slice(0, 6)) {
    const other = category.number === 1 ? 2 : 1;
    exact.record(category.key, [category.number, category.number, category.number, other, other]);
  }
  assert.equal(exact.totals(0).upper, 63);
  assert.equal(exact.totals(0).bonus, 35);

  const below = createKniffel(1);
  for (const category of kniffelCategories.slice(0, 6)) {
    const other = category.number === 1 ? 2 : 1;
    const dice = [category.number, category.number, category.number, other, other];
    if (category.number === 1) dice[2] = 2;
    below.record(category.key, dice);
  }
  assert.equal(below.totals(0).upper, 62);
  assert.equal(below.totals(0).bonus, 0);
});
