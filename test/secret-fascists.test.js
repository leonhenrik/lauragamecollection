const test = require('node:test');
const assert = require('node:assert/strict');
const createGame = require('../secret-fascists');

function gameFor(count = 5) {
  const engine = createGame(count, () => 0.37);
  engine.game.phase = 'nominate';
  return engine;
}

test('roles and private knowledge match each player count', () => {
  for (let count = 5; count <= 10; count++) {
    const engine = createGame(count, () => 0.37);
    const { roles } = engine.game;
    const fascists = count <= 6 ? 1 : count <= 8 ? 2 : 3;
    assert.equal(roles.filter(role => role === 'leader').length, 1);
    assert.equal(roles.filter(role => role === 'fascist').length, fascists);
    assert.equal(engine.game.deck.filter(policy => policy === 'liberal').length, 6);
    assert.equal(engine.game.deck.filter(policy => policy === 'fascist').length, 11);
    const leader = roles.indexOf('leader');
    assert.match(engine.roleDetails(leader).detail, count <= 6 ? /Verbündeter ist Spieler/ : /kennst deine faschistischen Verbündeten nicht/);
    assert.match(engine.roleDetails(roles.indexOf('fascist')).detail, new RegExp(`Anführer ist Spieler ${leader + 1}`));
  }
  assert.throws(() => createGame(4), /5 bis 10/);
  assert.throws(() => createGame(11), /5 bis 10/);
});

test('custom Fascist team includes the Leader and stays a minority', () => {
  for (let count = 5; count <= 10; count++) {
    const max = Math.floor((count - 1) / 2);
    for (let size = 1; size <= max; size++) {
      const { game, roleDetails } = createGame(count, () => 0.37, size);
      assert.equal(game.teamSize, size);
      assert.equal(game.roles.filter(role => role === 'leader').length, 1);
      assert.equal(game.roles.filter(role => role === 'fascist').length, size - 1);
      assert.equal(game.roles.filter(role => role === 'liberal').length, count - size);
      if (size === 1) assert.match(roleDetails(game.roles.indexOf('leader')).detail, /keine faschistischen Verbündeten/i);
    }
    assert.throws(() => createGame(count, () => 0.37, 0), /Minderheit/);
    assert.throws(() => createGame(count, () => 0.37, max + 1), /Minderheit/);
  }
});

test('player names are validated, retained, and used in role knowledge and results', () => {
  const engine = createGame(5, () => 0.37);
  assert.throws(() => engine.setPlayerName('   '), /Gib einen Namen/);
  assert.throws(() => engine.setPlayerName('x'.repeat(25)), /Gib einen Namen/);
  engine.setPlayerName('  Alex  ');
  assert.equal(engine.playerName(0), 'Alex');
  engine.revealRole();
  engine.concealPrivate();
  assert.equal(engine.game.names[0], 'Alex');
  engine.revealRole();
  engine.finishRole();
  assert.throws(() => engine.setPlayerName('alex'), /bereits vergeben/);
  engine.setPlayerName('Robin');
  assert.equal(engine.playerName(1), 'Robin');
  const fascist = engine.game.roles.indexOf('fascist');
  const leader = engine.game.roles.indexOf('leader');
  engine.game.names[leader] = 'Sam';
  assert.match(engine.roleDetails(fascist).detail, /Sam/);
  engine.game.president = (leader + 1) % 5;
  engine.game.phase = 'power-select';
  engine.game.power = 'execute';
  engine.chooseTarget(leader);
  assert.equal(engine.game.winReason, 'Sam war der Anführer.');
});

test('elected government privately passes three then two policies', () => {
  const engine = gameFor();
  const state = engine.game;
  const candidate = engine.eligibleChancellors()[0];
  engine.nominate(candidate);
  engine.vote(3);
  assert.equal(state.phase, 'result');
  engine.continueResult();
  assert.equal(state.phase, 'president-pass');
  assert.throws(() => engine.discardPolicy(0), /unavailable/);
  engine.revealPrivate();
  assert.equal(state.hand.length, 3);
  engine.discardPolicy(1);
  assert.equal(state.hand.length, 2);
  assert.equal(state.phase, 'chancellor-pass');
  assert.throws(() => engine.enactPolicy(0), /unavailable/);
  engine.revealPrivate();
  engine.enactPolicy(0);
  assert.equal(state.liberal + state.fascist, 1);
  assert.equal(state.discard.length, 2);
  assert.equal(state.hand.length, 0);
  assert.equal(state.phase, 'result');
});

test('term limits and three rejected governments work with chaos', () => {
  const engine = gameFor(6);
  const state = engine.game;
  state.lastPresident = 1;
  state.lastChancellor = 2;
  state.president = 0;
  assert(!engine.eligibleChancellors().includes(1));
  assert(!engine.eligibleChancellors().includes(2));
  state.alive[5] = false;
  assert(engine.eligibleChancellors().includes(1));
  state.alive[5] = true;
  state.deck = ['fascist', 'liberal', 'liberal', 'fascist'];
  for (let i = 0; i < 3; i++) {
    engine.nominate(engine.eligibleChancellors()[0]);
    engine.vote(3);
    assert.equal(state.phase, 'result');
    if (i < 2) engine.continueResult();
  }
  assert.equal(state.fascist, 1);
  assert.equal(state.failures, 0);
  assert.equal(state.lastPresident, null);
  assert.equal(state.lastChancellor, null);
  assert.equal(state.resultNext, 'nominate');
  assert.equal(state.power, null);
});

test('Leader elected after three Fascist policies ends the game immediately', () => {
  const engine = gameFor();
  const state = engine.game;
  const leader = state.roles.indexOf('leader');
  state.president = (leader + 1) % state.playerCount;
  state.fascist = 3;
  engine.nominate(leader);
  engine.vote(3);
  assert.equal(state.phase, 'end');
  assert.equal(state.winner, 'Die Faschisten');
  assert.equal(state.hand.length, 0);
});

test('veto rejection returns the same hand, acceptance advances the tracker', () => {
  const engine = gameFor();
  const state = engine.game;
  state.fascist = 5;
  state.hand = ['liberal', 'fascist'];
  state.phase = 'chancellor-hand';
  engine.requestVeto();
  engine.revealPrivate();
  engine.respondVeto(false);
  assert.equal(state.phase, 'chancellor-pass');
  engine.revealPrivate();
  assert.deepEqual(state.hand, ['liberal', 'fascist']);
  assert.throws(() => engine.requestVeto(), /nicht verfügbar/);
  state.vetoDenied = false;
  engine.requestVeto();
  engine.revealPrivate();
  engine.respondVeto(true);
  assert.equal(state.failures, 1);
  assert.equal(state.hand.length, 0);
  assert.equal(state.phase, 'result');
});

test('executive powers preserve secrecy and special-election order', () => {
  const engine = gameFor(7);
  const state = engine.game;
  state.president = 1;
  state.phase = 'power-select';
  state.power = 'investigate';
  const target = state.roles.indexOf('leader') === 1 ? 2 : state.roles.indexOf('leader');
  engine.chooseTarget(target);
  assert.equal(state.phase, 'investigate-pass');
  engine.revealPrivate();
  engine.finishPrivatePower();
  assert.equal(state.president, 2);
  state.phase = 'power-select';
  state.power = 'investigate';
  assert(!engine.eligibleTargets().includes(target));
  state.power = 'special';
  const special = engine.eligibleTargets().find(player => player !== 3);
  engine.chooseTarget(special);
  engine.continueResult();
  assert.equal(state.president, special);
  engine.nominate(engine.eligibleChancellors()[0]);
  engine.vote(0);
  assert.equal(state.president, 3);
});

test('policy victory and Leader execution end the game', () => {
  const engine = gameFor();
  const state = engine.game;
  state.liberal = 4;
  state.hand = ['liberal', 'fascist'];
  state.phase = 'chancellor-hand';
  engine.enactPolicy(0);
  assert.equal(state.winner, 'Die Liberalen');

  const other = gameFor();
  const leader = other.game.roles.indexOf('leader');
  other.game.president = (leader + 1) % 5;
  other.game.phase = 'power-select';
  other.game.power = 'execute';
  other.chooseTarget(leader);
  assert.equal(other.game.winner, 'Die Liberalen');
});

test('Fascist policy tracks grant the correct powers for each player count', () => {
  for (const [players, expected] of [
    [5, [null, null, 'peek', 'execute', 'execute']],
    [7, [null, 'investigate', 'special', 'execute', 'execute']],
    [9, ['investigate', 'investigate', 'special', 'execute', 'execute']]
  ]) {
    expected.forEach((power, index) => {
      const engine = gameFor(players);
      engine.game.fascist = index;
      engine.game.hand = ['fascist', 'liberal'];
      engine.game.phase = 'chancellor-hand';
      engine.enactPolicy(0);
      assert.equal(engine.game.power, power);
      assert.equal(engine.game.resultNext, power === null ? 'nominate' : power === 'peek' ? 'peek-pass' : 'power-select');
    });
  }
});

test('private screens can be concealed without losing their contents', () => {
  const engine = createGame(5, () => 0.37);
  engine.revealRole();
  engine.concealPrivate();
  assert.equal(engine.game.phase, 'role-pass');
  engine.revealRole();
  assert.equal(engine.game.rolePlayer, 0);
  engine.game.phase = 'president-hand';
  engine.game.hand = ['liberal', 'fascist', 'fascist'];
  engine.concealPrivate();
  assert.equal(engine.game.phase, 'president-pass');
  engine.revealPrivate();
  assert.deepEqual(engine.game.hand, ['liberal', 'fascist', 'fascist']);
});

test('a short deck is reshuffled before the President peeks without consuming cards', () => {
  const engine = gameFor();
  const state = engine.game;
  state.fascist = 2;
  state.deck = ['liberal', 'fascist'];
  state.discard = ['liberal', 'fascist', 'fascist'];
  state.hand = ['fascist', 'liberal'];
  state.phase = 'chancellor-hand';
  engine.enactPolicy(0);
  assert.equal(state.resultNext, 'peek-pass');
  assert.equal(state.deck.length, 6);
  assert.equal(state.discard.length, 0);
  const deck = [...state.deck];
  engine.continueResult();
  engine.revealPrivate();
  engine.finishPrivatePower();
  assert.deepEqual(state.deck, deck);
});

test('complete games preserve all policies through draws, discards and reshuffles', () => {
  for (let count = 5; count <= 10; count++) {
    let seed = count;
    const engine = createGame(count, () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    });
    const state = engine.game;
    let steps = 0;
    while (state.phase !== 'end' && steps++ < 250) {
      const policies = state.deck.length + state.discard.length + state.hand.length + state.liberal + state.fascist;
      assert.equal(policies, 17);
      switch (state.phase) {
        case 'role-pass': engine.revealRole(); break;
        case 'role-reveal': engine.finishRole(); break;
        case 'nominate': engine.nominate(engine.eligibleChancellors()[0]); break;
        case 'vote': engine.vote(steps % 4 === 0 ? 0 : engine.livingPlayers().length); break;
        case 'result': engine.continueResult(); break;
        case 'president-pass':
        case 'chancellor-pass':
        case 'investigate-pass':
        case 'peek-pass': engine.revealPrivate(); break;
        case 'president-hand': engine.discardPolicy(0); break;
        case 'chancellor-hand': engine.enactPolicy(0); break;
        case 'power-select': engine.chooseTarget(engine.eligibleTargets()[0]); break;
        case 'investigate-reveal':
        case 'peek-reveal': engine.finishPrivatePower(); break;
        default: throw new Error(`Unexpected phase ${state.phase}`);
      }
    }
    assert.equal(state.phase, 'end', `Game with ${count} players did not finish.`);
    assert.equal(state.deck.length + state.discard.length + state.hand.length + state.liberal + state.fascist, 17);
  }
});
