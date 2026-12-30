const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('changing players keeps all hidden role counts within the new limit', () => {
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const context = {
    minPlayers: 3,
    maxPlayers: 12,
    settings: { players: 8, spies: 7, imposters: 6, undercover: 5, fakeArtists: 1, secretFascistsCount: 3 },
    games: {
      spy: { countKey: 'spies' },
      imposter: { countKey: 'imposters' },
      undercover: { countKey: 'undercover' },
      artist: { countKey: 'fakeArtists' },
      charades: {}
    }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function setPlayers('), source.indexOf('function randomItem(')), context);
  context.setPlayers(3);
  assert.deepEqual(context.settings, { players: 3, spies: 2, imposters: 2, undercover: 2, fakeArtists: 1, secretFascistsCount: 1 });
  context.setPlayers(20);
  assert.equal(context.settings.players, 12);
  context.setPlayers(0);
  assert.equal(context.settings.players, 3);
});

test('default Fascist team follows the player count until customized', () => {
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const context = {
    minPlayers: 3, maxPlayers: 12,
    settings: { players: 6, secretFascistsCount: null },
    games: {}
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function setPlayers('), source.indexOf('function randomItem(')), context);
  assert.equal(context.secretFascistsCount(), 2);
  context.setPlayers(7);
  assert.equal(context.secretFascistsCount(), 3);
  context.settings.secretFascistsCount = 1;
  context.setPlayers(9);
  assert.equal(context.secretFascistsCount(), 1);
});

test('Undercover role assignment gives each player the same odds with one hidden role', () => {
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const start = source.indexOf('function shuffle(');
  const end = source.indexOf('const artworkPaths', start);
  const context = { Math: Object.create(Math) };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end), context);

  const roleCounts = Array(4).fill(0);
  const ranges = [4, 3, 2];
  for (let first = 0; first < 4; first++) {
    for (let second = 0; second < 3; second++) {
      for (let third = 0; third < 2; third++) {
        const choices = [first, second, third];
        let choiceIndex = 0;
        context.Math.random = () => (choices[choiceIndex] + 0.5) / ranges[choiceIndex++];
        const roles = context.assignRoles(4, 1, 'common', 'different');
        roles.forEach((role, player) => {
          if (role.odd) roleCounts[player]++;
        });
      }
    }
  }

  assert.deepEqual(roleCounts, [6, 6, 6, 6]);
});
