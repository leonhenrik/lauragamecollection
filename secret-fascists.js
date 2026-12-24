function createSecretFascists(playerCount, random = Math.random, teamSize = playerCount <= 6 ? 2 : playerCount <= 8 ? 3 : 4) {
  if (!Number.isInteger(playerCount) || playerCount < 5 || playerCount > 10) {
    throw new Error('Geheime Faschisten erfordert 5 bis 10 Spieler.');
  }
  if (!Number.isInteger(teamSize) || teamSize < 1 || teamSize > Math.floor((playerCount - 1) / 2)) {
    throw new Error('Das faschistische Team muss den Anführer umfassen und eine Minderheit bleiben.');
  }

  function shuffleCards(cards) {
    const result = [...cards];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  const roles = shuffleCards([
    'leader',
    ...Array(teamSize - 1).fill('fascist'),
    ...Array(playerCount - teamSize).fill('liberal')
  ]);
  const game = {
    playerCount,
    teamSize,
    roles,
    names: Array(playerCount).fill(''),
    alive: Array(playerCount).fill(true),
    president: Math.floor(random() * playerCount),
    chancellor: null,
    lastPresident: null,
    lastChancellor: null,
    specialReturn: null,
    investigated: [],
    deck: shuffleCards([...Array(6).fill('liberal'), ...Array(11).fill('fascist')]),
    discard: [],
    hand: [],
    liberal: 0,
    fascist: 0,
    failures: 0,
    rolePlayer: 0,
    phase: 'role-pass',
    message: '',
    resultNext: '',
    power: null,
    target: null,
    vetoDenied: false,
    winner: null,
    winReason: ''
  };

  function requirePhase(...phases) {
    if (!phases.includes(game.phase)) throw new Error(`Action is unavailable during ${game.phase}.`);
  }

  function livingPlayers() {
    return game.alive.reduce((players, alive, index) => {
      if (alive) players.push(index);
      return players;
    }, []);
  }

  function playerName(player) {
    const name = game.names[player];
    return name || `Spieler ${player + 1}`;
  }

  function playerNameError(name) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 24 || /[\u0000-\u001f\u007f]/.test(name)) {
      return 'Gib einen Namen mit höchstens 24 Zeichen ein.';
    }
    if (game.names.some((existing, player) => player !== game.rolePlayer && existing.toLowerCase() === name.trim().toLowerCase())) {
      return 'Dieser Name ist bereits vergeben. Wähle einen anderen.';
    }
    return '';
  }

  function setPlayerName(name) {
    requirePhase('role-pass');
    const error = playerNameError(name);
    if (error) throw new Error(error);
    game.names[game.rolePlayer] = name.trim();
  }

  function eligibleChancellors() {
    return livingPlayers().filter(player =>
      player !== game.president &&
      player !== game.lastChancellor &&
      (livingPlayers().length <= 5 || player !== game.lastPresident)
    );
  }

  function prepareDeck() {
    if (game.deck.length < 3) {
      game.deck = shuffleCards([...game.deck, ...game.discard]);
      game.discard = [];
    }
    if (game.deck.length < 3) throw new Error('Es sind nicht genügend Gesetze im Stapel.');
  }

  function nextLivingPlayer(player) {
    do { player = (player + 1) % playerCount; } while (!game.alive[player]);
    return player;
  }

  function nextPresident() {
    const previous = game.specialReturn === null ? game.president : game.specialReturn;
    game.specialReturn = null;
    game.president = nextLivingPlayer(previous);
    game.chancellor = null;
  }

  function announce(message, next) {
    game.message = message;
    game.resultNext = next;
    game.phase = 'result';
  }

  function win(team, reason) {
    game.winner = team;
    game.winReason = reason;
    game.phase = 'end';
  }

  function executivePower() {
    const track = playerCount <= 6
      ? [null, null, 'peek', 'execute', 'execute']
      : playerCount <= 8
        ? [null, 'investigate', 'special', 'execute', 'execute']
        : ['investigate', 'investigate', 'special', 'execute', 'execute'];
    return track[game.fascist - 1];
  }

  function enact(policy, allowPower, prefix = '') {
    if (policy !== 'liberal' && policy !== 'fascist') throw new Error('Invalid policy.');
    game[policy]++;
    game.failures = 0;
    const message = `${prefix}${policy === 'liberal' ? 'Ein liberales' : 'Ein faschistisches'} Gesetz wurde verabschiedet.`;
    if (game.liberal === 5) return win('Die Liberalen', 'Fünf liberale Gesetze wurden verabschiedet.');
    if (game.fascist === 6) return win('Die Faschisten', 'Sechs faschistische Gesetze wurden verabschiedet.');

    prepareDeck();
    game.power = policy === 'fascist' && allowPower ? executivePower() : null;
    if (game.power) {
      announce(message, game.power === 'peek' ? 'peek-pass' : 'power-select');
    } else {
      nextPresident();
      announce(message, 'nominate');
    }
  }

  function failedGovernment(message) {
    game.failures++;
    if (game.failures === 3) {
      prepareDeck();
      game.lastPresident = null;
      game.lastChancellor = null;
      enact(game.deck.pop(), false, `${message} Drei gescheiterte Regierungen haben ein automatisches Gesetz ausgelöst. `);
    } else {
      nextPresident();
      announce(`${message} Wahlleiste: ${game.failures} von 3.`, 'nominate');
    }
  }

  function roleDetails(player) {
    if (game.roles[player] === 'liberal') return { role: 'Liberal', detail: 'Du kennst die Rollen der anderen nicht.' };
    const leader = game.roles.indexOf('leader');
    const allies = game.roles.map((role, index) => role === 'fascist' ? index : -1).filter(index => index !== -1 && index !== player);
    if (game.roles[player] === 'leader') {
      return {
        role: 'Der Anführer',
        detail: allies.length === 0
          ? 'Du hast keine faschistischen Verbündeten.'
          : playerCount <= 6
          ? `Dein faschistischer Verbündeter ist ${playerName(allies[0])}.`
          : 'Du kennst deine faschistischen Verbündeten nicht.'
      };
    }
    const otherAllies = allies.length ? ` Weitere faschistische Verbündete: ${allies.map(playerName).join(', ')}.` : '';
    return { role: 'Faschist', detail: `Der Anführer ist ${playerName(leader)}.${otherAllies}` };
  }

  function revealRole() {
    requirePhase('role-pass');
    game.phase = 'role-reveal';
  }

  function finishRole() {
    requirePhase('role-reveal');
    game.rolePlayer++;
    game.phase = game.rolePlayer < playerCount ? 'role-pass' : 'nominate';
  }

  function nominate(player) {
    requirePhase('nominate');
    if (!eligibleChancellors().includes(player)) throw new Error('Dieser Spieler kann nicht nominiert werden.');
    game.chancellor = player;
    game.phase = 'vote';
  }

  function vote(yesVotes) {
    requirePhase('vote');
    const voters = livingPlayers().length;
    if (!Number.isInteger(yesVotes) || yesVotes < 0 || yesVotes > voters) throw new Error('Gib eine gültige Anzahl an Stimmen ein.');
    if (yesVotes <= voters / 2) {
      failedGovernment(`Die Regierung wurde abgelehnt (${yesVotes} Ja, ${voters - yesVotes} Nein).`);
      return;
    }
    game.failures = 0;
    game.lastPresident = game.president;
    game.lastChancellor = game.chancellor;
    if (game.fascist >= 3 && game.roles[game.chancellor] === 'leader') {
      win('Die Faschisten', `${playerName(game.chancellor)} ist der Anführer und wurde nach drei faschistischen Gesetzen zum Kanzler gewählt.`);
      return;
    }
    prepareDeck();
    game.hand = [game.deck.pop(), game.deck.pop(), game.deck.pop()];
    game.vetoDenied = false;
    const leaderCheck = game.fascist >= 3 ? ' Der Kanzler ist nicht der Anführer.' : '';
    announce(`Die Regierung wurde gewählt (${yesVotes} Ja, ${voters - yesVotes} Nein).${leaderCheck}`, 'president-pass');
  }

  function continueResult() {
    requirePhase('result');
    game.phase = game.resultNext;
    game.resultNext = '';
  }

  function revealPrivate() {
    const next = {
      'president-pass': 'president-hand',
      'chancellor-pass': 'chancellor-hand',
      'veto-pass': 'veto-decision',
      'investigate-pass': 'investigate-reveal',
      'peek-pass': 'peek-reveal'
    };
    if (!next[game.phase]) throw new Error(`Nothing private to reveal during ${game.phase}.`);
    game.phase = next[game.phase];
  }

  function concealPrivate() {
    const previous = {
      'role-reveal': 'role-pass',
      'president-hand': 'president-pass',
      'chancellor-hand': 'chancellor-pass',
      'veto-decision': 'veto-pass',
      'investigate-reveal': 'investigate-pass',
      'peek-reveal': 'peek-pass'
    };
    if (previous[game.phase]) game.phase = previous[game.phase];
  }

  function discardPolicy(index) {
    requirePhase('president-hand');
    if (!Number.isInteger(index) || index < 0 || index >= game.hand.length) throw new Error('Wähle ein Gesetz zum Ablegen.');
    game.discard.push(game.hand.splice(index, 1)[0]);
    game.phase = 'chancellor-pass';
  }

  function enactPolicy(index) {
    requirePhase('chancellor-hand');
    if (!Number.isInteger(index) || index < 0 || index >= game.hand.length) throw new Error('Wähle ein Gesetz zur Verabschiedung.');
    const policy = game.hand[index];
    game.discard.push(game.hand[1 - index]);
    game.hand = [];
    enact(policy, true);
  }

  function requestVeto() {
    requirePhase('chancellor-hand');
    if (game.fascist < 5 || game.vetoDenied) throw new Error('Ein Veto ist nicht verfügbar.');
    game.phase = 'veto-pass';
  }

  function respondVeto(accept) {
    requirePhase('veto-decision');
    if (typeof accept !== 'boolean') throw new Error('Wähle, ob das Veto angenommen wird.');
    if (accept) {
      game.discard.push(...game.hand);
      game.hand = [];
      prepareDeck();
      failedGovernment('Der Präsident hat das Veto angenommen.');
    } else {
      game.vetoDenied = true;
      game.phase = 'chancellor-pass';
    }
  }

  function eligibleTargets() {
    return livingPlayers().filter(player =>
      player !== game.president &&
      (game.power !== 'investigate' || !game.investigated.includes(player))
    );
  }

  function chooseTarget(player) {
    requirePhase('power-select');
    if (!eligibleTargets().includes(player)) throw new Error('Wähle einen zulässigen Spieler.');
    game.target = player;
    if (game.power === 'investigate') {
      game.investigated.push(player);
      game.phase = 'investigate-pass';
    } else if (game.power === 'special') {
      game.specialReturn = game.president;
      game.president = player;
      game.chancellor = null;
      announce(`${playerName(player)} leitet die Sonderwahl.`, 'nominate');
    } else if (game.power === 'execute') {
      game.alive[player] = false;
      if (game.roles[player] === 'leader') {
        win('Die Liberalen', `${playerName(player)} war der Anführer.`);
      } else {
        nextPresident();
        announce(`${playerName(player)} wurde ausgeschaltet und ist nicht der Anführer. Die Parteizugehörigkeit bleibt geheim.`, 'nominate');
      }
    } else {
      throw new Error('Es ist keine Spielerwahl-Aktion aktiv.');
    }
  }

  function finishPrivatePower() {
    requirePhase('investigate-reveal', 'peek-reveal');
    nextPresident();
    announce('Die Aktion des Präsidenten ist abgeschlossen.', 'nominate');
  }

  return {
    game, livingPlayers, eligibleChancellors, eligibleTargets, roleDetails, playerName, playerNameError, setPlayerName,
    revealRole, finishRole, nominate, vote, continueResult, revealPrivate, concealPrivate,
    discardPolicy, enactPolicy, requestVeto, respondVeto, chooseTarget, finishPrivatePower
  };
}

if (typeof module !== 'undefined') module.exports = createSecretFascists;
