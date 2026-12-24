const kniffelCategories = [
  { key: 'ones', label: 'Einser', number: 1 },
  { key: 'twos', label: 'Zweier', number: 2 },
  { key: 'threes', label: 'Dreier', number: 3 },
  { key: 'fours', label: 'Vierer', number: 4 },
  { key: 'fives', label: 'Fünfer', number: 5 },
  { key: 'sixes', label: 'Sechser', number: 6 },
  { key: 'threeKind', label: 'Dreierpasch' },
  { key: 'fourKind', label: 'Viererpasch' },
  { key: 'fullHouse', label: 'Full House' },
  { key: 'smallStraight', label: 'Kleine Straße' },
  { key: 'largeStraight', label: 'Große Straße' },
  { key: 'kniffel', label: 'Kniffel' },
  { key: 'chance', label: 'Chance' }
];

function kniffelScore(key, dice) {
  const category = kniffelCategories.find(item => item.key === key);
  if (!category || !Array.isArray(dice) || dice.length !== 5 || !Array.from(dice).every(value => Number.isInteger(value) && value >= 1 && value <= 6)) {
    throw new Error('Ungültige Kategorie oder ungültiger Wurf.');
  }
  const counts = Array(7).fill(0);
  dice.forEach(value => counts[value]++);
  const total = dice.reduce((sum, value) => sum + value, 0);
  if (category.number) return counts[category.number] * category.number;
  if (key === 'threeKind') return counts.some(count => count >= 3) ? total : 0;
  if (key === 'fourKind') return counts.some(count => count >= 4) ? total : 0;
  if (key === 'fullHouse') return counts.includes(3) && counts.includes(2) ? 25 : 0;
  if (key === 'smallStraight') return [[1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6]].some(straight => straight.every(value => counts[value])) ? 30 : 0;
  if (key === 'largeStraight') return [[1, 2, 3, 4, 5], [2, 3, 4, 5, 6]].some(straight => straight.every(value => counts[value])) ? 40 : 0;
  if (key === 'kniffel') return counts.includes(5) ? 50 : 0;
  return total;
}

function createKniffel(playerCount) {
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > 12) {
    throw new Error('Kniffel benötigt 1 bis 12 Spieler.');
  }
  const game = {
    playerCount,
    player: 0,
    round: 1,
    complete: false,
    scores: Array.from({ length: playerCount }, () => Object.fromEntries(kniffelCategories.map(category => [category.key, null])))
  };

  function totals(player) {
    const scores = game.scores[player];
    if (!scores) throw new Error('Ungültiger Spieler.');
    const upper = kniffelCategories.filter(category => category.number).reduce((sum, category) => sum + (scores[category.key] ?? 0), 0);
    const bonus = upper >= 63 ? 35 : 0;
    const lower = kniffelCategories.filter(category => !category.number).reduce((sum, category) => sum + (scores[category.key] ?? 0), 0);
    return { upper, bonus, lower, total: upper + bonus + lower };
  }

  function record(key, dice) {
    if (game.complete) throw new Error('Das Spiel ist bereits beendet.');
    const score = kniffelScore(key, dice);
    if (game.scores[game.player][key] !== null) throw new Error('Dieses Feld wurde bereits ausgefüllt.');
    game.scores[game.player][key] = score;
    game.player++;
    if (game.player === game.playerCount) {
      game.player = 0;
      if (game.round === kniffelCategories.length) game.complete = true;
      else game.round++;
    }
    return score;
  }

  return { game, totals, record };
}

if (typeof module !== 'undefined') module.exports = { createKniffel, kniffelCategories, kniffelScore };
