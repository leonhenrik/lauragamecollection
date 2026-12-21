function createSecretFascistsUI({ app, topbar, home }) {
  let engine;
  let selected = null;

  function button(action, label, secondary = false, disabled = false) {
    return `<button class="${secondary ? 'secondary-button' : 'primary-button'}" data-action="sf-${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  }

  function heading(kicker, title, description) {
    return `<header class="page-heading"><div class="overline">${kicker}</div><h1>${title}</h1><p>${description}</p></header>`;
  }

  function board() {
    const game = engine.game;
    const eliminated = game.alive.map((alive, index) => alive ? null : `Player ${index + 1}`).filter(Boolean);
    function track(name, count, total, color) {
      return `<div class="sf-track"><div class="sf-track-label"><strong>${name}</strong><span>${count} / ${total}</span></div><div class="sf-track-slots">${Array.from({ length: total }, (_, index) => `<span class="sf-slot ${index < count ? color : ''}"></span>`).join('')}</div></div>`;
    }
    return `<div class="sf-board">${track('Liberal policies', game.liberal, 5, 'liberal')}${track('Fascist policies', game.fascist, 6, 'fascist')}<div class="sf-board-footer"><span>Failed governments: ${game.failures} / 3</span><span>${engine.livingPlayers().length} players active</span></div>${eliminated.length ? `<div class="sf-eliminated">Eliminated: ${eliminated.join(', ')}</div>` : ''}</div>`;
  }

  function choices(values, labelFor, styleFor = () => '') {
    return `<div class="sf-choices">${values.map(value => `<button class="sf-choice ${styleFor(value)}" data-action="sf-choose" data-value="${value}" aria-pressed="false">${labelFor(value)}</button>`).join('')}</div>`;
  }

  function policyName(policy) {
    return policy === 'liberal' ? 'Liberal policy' : 'Fascist policy';
  }

  function pass(player, title, description, action = 'reveal') {
    return `${heading(`Player ${player + 1} only`, title, description)}<div class="sf-private-card"><span>PRIVATE HANDOFF</span><strong>Pass the phone face down.</strong><p>Only Player ${player + 1} should look at the next screen.</p></div><div class="sf-actions">${button(action, 'I am ready to reveal')}</div>`;
  }

  function render() {
    const game = engine.game;
    let content;
    switch (game.phase) {
      case 'role-pass':
        content = pass(game.rolePlayer, 'Your secret role.', `Hand the phone to Player ${game.rolePlayer + 1}.`, 'role-reveal');
        break;
      case 'role-reveal': {
        const role = engine.roleDetails(game.rolePlayer);
        content = `${heading(`Player ${game.rolePlayer + 1} only`, 'Keep it secret.', 'Remember your role and any allies before passing the phone.')}<div class="sf-private-card"><span>YOUR ROLE</span><strong>${role.role}</strong><p>${role.detail}</p></div><div class="sf-actions">${button('role-done', 'Hide and pass the phone')}</div>`;
        break;
      }
      case 'nominate':
        content = `${heading('Election', `Player ${game.president + 1} is President.`, 'Choose an eligible Chancellor candidate. Previous government members may be term-limited.')}
          ${board()}<div class="sf-section-title">Nominate a Chancellor</div>
          ${choices(engine.eligibleChancellors(), player => `Player ${player + 1}`)}
          <div class="sf-actions">${button('confirm', 'Confirm nomination', false, true)}</div>`;
        break;
      case 'vote': {
        const voters = engine.livingPlayers().length;
        content = `${heading('Election', 'Vote together.', `President: Player ${game.president + 1}. Chancellor candidate: Player ${game.chancellor + 1}. All ${voters} active players vote publicly at the same time.`)}
          ${board()}<label class="sf-vote-label" for="sf-yes-votes">How many voted yes?</label>
          <select class="sf-votes" id="sf-yes-votes"><option value="" selected disabled>Choose the number of yes votes</option>${Array.from({ length: voters + 1 }, (_, count) => `<option value="${count}">${count}</option>`).join('')}</select>
          <p class="sf-note">More than half must vote yes. A tie rejects the government.</p>
          <div class="sf-actions">${button('confirm', 'Confirm the vote', false, true)}</div>`;
        break;
      }
      case 'result':
        content = `${heading('The result', 'The next step.', game.message)}${board()}<div class="sf-actions">${button('continue', 'Continue')}</div>`;
        break;
      case 'president-pass':
        content = pass(game.president, 'The President draws.', 'The President will privately discard one of three policies.');
        break;
      case 'president-hand':
        content = `${heading(`President · Player ${game.president + 1}`, 'Choose one to discard.', 'Keep all three policies secret. The other two go to the Chancellor.')}
          ${choices(game.hand.map((_, index) => index), index => policyName(game.hand[index]), index => game.hand[index])}
          <div class="sf-actions">${button('confirm', 'Discard selected policy', false, true)}</div>`;
        break;
      case 'chancellor-pass':
        content = pass(game.chancellor, 'Pass to the Chancellor.', game.vetoDenied ? 'The veto was rejected. Choose one policy to enact.' : 'The Chancellor will privately choose one policy to enact.');
        break;
      case 'chancellor-hand':
        content = `${heading(`Chancellor · Player ${game.chancellor + 1}`, 'Choose one to enact.', 'The other policy will be discarded secretly. Only the enacted policy becomes public.')}
          ${choices(game.hand.map((_, index) => index), index => policyName(game.hand[index]), index => game.hand[index])}
          <div class="sf-actions">${button('confirm', 'Enact selected policy', false, true)}${game.fascist >= 5 && !game.vetoDenied ? button('veto', 'Request a veto', true) : ''}</div>`;
        break;
      case 'veto-pass':
        content = pass(game.president, 'A veto was requested.', 'Pass the phone to the President to accept or reject the request.');
        break;
      case 'veto-decision':
        content = `${heading(`President · Player ${game.president + 1}`, 'Accept the veto?', 'Accepting discards both remaining policies and advances the election tracker. Rejecting returns the choice to the Chancellor.')}
          <div class="sf-actions">${button('veto-accept', 'Accept the veto')}${button('veto-reject', 'Reject the veto', true)}</div>`;
        break;
      case 'power-select': {
        const description = {
          investigate: 'Choose a player whose party membership you will view privately. A player can only be investigated once.',
          special: 'Choose another active player to be the next presidential candidate. The usual order resumes after that election.',
          execute: 'Choose another active player to eliminate. Their party remains secret unless they are the Leader.'
        }[game.power];
        const title = { investigate: 'Investigate loyalty.', special: 'Call a special election.', execute: 'Eliminate a player.' }[game.power];
        content = `${heading(`President · Player ${game.president + 1}`, title, description)}${board()}<div class="sf-section-title">Choose a player</div>
          ${choices(engine.eligibleTargets(), player => `Player ${player + 1}`)}
          <div class="sf-actions">${button('confirm', 'Confirm choice', false, true)}</div>`;
        break;
      }
      case 'investigate-pass':
        content = pass(game.president, 'Private investigation.', `Only the President may see Player ${game.target + 1}'s party membership.`);
        break;
      case 'investigate-reveal': {
        const party = game.roles[game.target] === 'liberal' ? 'Liberal' : 'Fascist';
        content = `${heading(`President · Player ${game.president + 1}`, 'Party membership.', 'You may tell the group what you saw, or keep it to yourself.')}
          <div class="sf-private-card"><span>PLAYER ${game.target + 1}</span><strong>${party}</strong><p>This is their party, not their specific role.</p></div>
          <div class="sf-actions">${button('power-done', 'Hide and continue')}</div>`;
        break;
      }
      case 'peek-pass':
        content = pass(game.president, 'Look ahead.', 'Only the President may view the next three policies.');
        break;
      case 'peek-reveal':
        content = `${heading(`President · Player ${game.president + 1}`, 'Next three policies.', 'They remain in this order, from top to bottom. Keep them private.')}
          <div class="sf-choices">${game.deck.slice(-3).reverse().map(policy => `<div class="sf-choice ${policy}">${policyName(policy)}</div>`).join('')}</div>
          <div class="sf-actions">${button('power-done', 'Hide and continue')}</div>`;
        break;
      case 'end':
        content = `${heading('Game over', `${game.winner} win.`, game.winReason)}${board()}
          <div class="sf-section-title">The roles</div><div class="sf-role-list">${game.roles.map((role, player) => `<div><span>Player ${player + 1}</span><strong>${role === 'leader' ? 'The Leader' : role === 'fascist' ? 'Fascist' : 'Liberal'}</strong></div>`).join('')}</div>
          <div class="sf-actions">${button('restart', 'Play again')}${button('exit', 'Back to games', true)}</div>`;
        break;
      default:
        throw new Error(`Unknown Secret Fascists phase: ${game.phase}`);
    }

    app.innerHTML = `<main class="app-shell"><div class="screen sf-screen theme-secretFascists">${topbar('SECRET FASCISTS', 'sf-exit')}${content}</div></main>`;
    const voteInput = app.querySelector('.sf-votes');
    if (voteInput) voteInput.addEventListener('change', () => {
      app.querySelector('[data-action="sf-confirm"]').disabled = voteInput.value === '';
    });
  }

  function start(count) {
    engine = createSecretFascists(count);
    selected = null;
    render();
  }

  function handle(action, element) {
    if (action === 'sf-choose') {
      selected = Number(element.dataset.value);
      app.querySelectorAll('[data-action="sf-choose"]').forEach(choice => {
        const active = Number(choice.dataset.value) === selected;
        choice.classList.toggle('selected', active);
        choice.setAttribute('aria-pressed', String(active));
      });
      app.querySelector('[data-action="sf-confirm"]').disabled = false;
      return;
    }
    if (action === 'sf-exit') {
      if (engine.game.phase === 'end' || window.confirm('End this game and return to the menu?')) home();
      return;
    }
    if (action === 'sf-restart') {
      start(engine.game.playerCount);
      return;
    }
    if (action === 'sf-confirm') {
      switch (engine.game.phase) {
        case 'nominate': engine.nominate(selected); break;
        case 'vote': engine.vote(Number(app.querySelector('.sf-votes').value)); break;
        case 'president-hand': engine.discardPolicy(selected); break;
        case 'chancellor-hand': engine.enactPolicy(selected); break;
        case 'power-select': engine.chooseTarget(selected); break;
        default: throw new Error('Nothing to confirm in this phase.');
      }
    } else if (action === 'sf-role-reveal') engine.revealRole();
    else if (action === 'sf-role-done') engine.finishRole();
    else if (action === 'sf-continue') engine.continueResult();
    else if (action === 'sf-reveal') engine.revealPrivate();
    else if (action === 'sf-veto') engine.requestVeto();
    else if (action === 'sf-veto-accept') engine.respondVeto(true);
    else if (action === 'sf-veto-reject') engine.respondVeto(false);
    else if (action === 'sf-power-done') engine.finishPrivatePower();
    else throw new Error(`Unknown Secret Fascists action: ${action}`);
    selected = null;
    render();
  }

  function hidePrivate() {
    engine.concealPrivate();
    selected = null;
    render();
  }

  return { start, handle, hidePrivate };
}
