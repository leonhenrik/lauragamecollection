function createSecretFascistsUI({ app, topbar, flipCard, setFlipVisibility, escapeHtml, home }) {
  let engine;
  let selected = null;
  let roleTimer;

  function button(action, label, secondary = false, disabled = false) {
    return `<button class="${secondary ? 'secondary-button' : 'primary-button'}" data-action="sf-${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  }

  function heading(kicker, title, description) {
    return `<header class="page-heading"><div class="overline">${escapeHtml(kicker)}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></header>`;
  }

  function board() {
    const game = engine.game;
    const eliminated = game.alive.map((alive, index) => alive ? null : escapeHtml(engine.playerName(index))).filter(Boolean);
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

  function policyCard(policy, index) {
    const icon = policy === 'liberal'
      ? '<path d="M12 3v18M6 8h12M6 8l-3 6h6L6 8zm12 0l-3 6h6l-3-6zM8 21h8" />'
      : '<path d="M12 3l8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6l8-3zm-3 9 2 2 4-5" />';
    const art = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
    const body = `<span class="sf-policy-icon">${art}</span><strong>${policyName(policy)}</strong>`;
    return index === undefined
      ? `<div class="sf-policy ${policy}">${body}</div>`
      : `<button class="sf-policy ${policy}" data-action="sf-choose" data-value="${index}" aria-pressed="false">${body}</button>`;
  }

  function pass(player, title, description, action = 'reveal') {
    const name = engine.playerName(player);
    return `${heading(`${name} only`, title, description)}<div class="sf-private-card"><span>PRIVATE HANDOFF</span><strong>Pass the phone face down.</strong><p>Only ${escapeHtml(name)} should look at the next screen.</p></div><div class="sf-actions">${button(action, 'I am ready to reveal')}</div>`;
  }

  function render() {
    const game = engine.game;
    let content;
    switch (game.phase) {
      case 'role-pass':
      case 'role-reveal': {
        const role = engine.roleDetails(game.rolePlayer);
        content = `<div class="sf-role-content"><div class="player-pill">${escapeHtml(engine.playerName(game.rolePlayer))}</div><h1>Your eyes only.</h1><p>Enter your name, then tap to reveal your role. Keep it secret.</p>
          <label class="sf-name-label" for="sf-player-name">Your name</label>
          <input class="sf-name-input" id="sf-player-name" maxlength="24" autocomplete="off" value="${escapeHtml(game.names[game.rolePlayer])}" placeholder="Enter your name">
          <p class="sf-name-error" role="status" aria-live="polite"></p>
          ${flipCard({ action: 'sf-role-flip', label: 'Your secret role', text: role.role, hint: role.detail, extraClass: 'sf-role-flip' })}
          <p class="sf-role-note">Allies who have not entered their names yet are shown by player number.</p></div>`;
        break;
      }
      case 'nominate':
        content = `${heading('Election', `${engine.playerName(game.president)} is President.`, 'Choose an eligible Chancellor candidate. Previous government members may be term-limited.')}
          ${board()}<div class="sf-section-title">Nominate a Chancellor</div>
          ${choices(engine.eligibleChancellors(), player => escapeHtml(engine.playerName(player)))}
          <div class="sf-actions">${button('confirm', 'Confirm nomination', false, true)}</div>`;
        break;
      case 'vote': {
        const voters = engine.livingPlayers().length;
        content = `${heading('Election', 'Vote together.', `President: ${engine.playerName(game.president)}. Chancellor candidate: ${engine.playerName(game.chancellor)}. All ${voters} active players vote publicly at the same time.`)}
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
        content = `${heading(`President · ${engine.playerName(game.president)}`, 'Choose one to discard.', 'Keep all three policies secret. The other two go to the Chancellor.')}
          <div class="sf-policy-grid">${game.hand.map((policy, index) => policyCard(policy, index)).join('')}</div>
          <div class="sf-actions">${button('confirm', 'Discard selected policy', false, true)}</div>`;
        break;
      case 'chancellor-pass':
        content = pass(game.chancellor, 'Pass to the Chancellor.', game.vetoDenied ? 'The veto was rejected. Choose one policy to enact.' : 'The Chancellor will privately choose one policy to enact.');
        break;
      case 'chancellor-hand':
        content = `${heading(`Chancellor · ${engine.playerName(game.chancellor)}`, 'Choose one to enact.', 'The other policy will be discarded secretly. Only the enacted policy becomes public.')}
          <div class="sf-policy-grid">${game.hand.map((policy, index) => policyCard(policy, index)).join('')}</div>
          <div class="sf-actions">${button('confirm', 'Enact selected policy', false, true)}${game.fascist >= 5 && !game.vetoDenied ? button('veto', 'Request a veto', true) : ''}</div>`;
        break;
      case 'veto-pass':
        content = pass(game.president, 'A veto was requested.', 'Pass the phone to the President to accept or reject the request.');
        break;
      case 'veto-decision':
        content = `${heading(`President · ${engine.playerName(game.president)}`, 'Accept the veto?', 'Accepting discards both remaining policies and advances the election tracker. Rejecting returns the choice to the Chancellor.')}
          <div class="sf-actions">${button('veto-accept', 'Accept the veto')}${button('veto-reject', 'Reject the veto', true)}</div>`;
        break;
      case 'power-select': {
        const description = {
          investigate: 'Choose a player whose party membership you will view privately. A player can only be investigated once.',
          special: 'Choose another active player to be the next presidential candidate. The usual order resumes after that election.',
          execute: 'Choose another active player to eliminate. Their party remains secret unless they are the Leader.'
        }[game.power];
        const title = { investigate: 'Investigate loyalty.', special: 'Call a special election.', execute: 'Eliminate a player.' }[game.power];
        content = `${heading(`President · ${engine.playerName(game.president)}`, title, description)}${board()}<div class="sf-section-title">Choose a player</div>
          ${choices(engine.eligibleTargets(), player => escapeHtml(engine.playerName(player)))}
          <div class="sf-actions">${button('confirm', 'Confirm choice', false, true)}</div>`;
        break;
      }
      case 'investigate-pass':
        content = pass(game.president, 'Private investigation.', `Only the President may see ${engine.playerName(game.target)}'s party membership.`);
        break;
      case 'investigate-reveal': {
        const party = game.roles[game.target] === 'liberal' ? 'Liberal' : 'Fascist';
        content = `${heading(`President · ${engine.playerName(game.president)}`, 'Party membership.', 'You may tell the group what you saw, or keep it to yourself.')}
          <div class="sf-private-card"><span>${escapeHtml(engine.playerName(game.target))}</span><strong>${party}</strong><p>This is their party, not their specific role.</p></div>
          <div class="sf-actions">${button('power-done', 'Hide and continue')}</div>`;
        break;
      }
      case 'peek-pass':
        content = pass(game.president, 'Look ahead.', 'Only the President may view the next three policies.');
        break;
      case 'peek-reveal':
        content = `${heading(`President · ${engine.playerName(game.president)}`, 'Next three policies.', 'They remain in this order, from left to right. Keep them private.')}
          <div class="sf-policy-grid">${game.deck.slice(-3).reverse().map(policy => policyCard(policy)).join('')}</div>
          <div class="sf-actions">${button('power-done', 'Hide and continue')}</div>`;
        break;
      case 'end':
        content = `${heading('Game over', `${game.winner} win.`, game.winReason)}${board()}
          <div class="sf-section-title">The roles</div><div class="sf-role-list">${game.roles.map((role, player) => `<div><span>${escapeHtml(engine.playerName(player))}</span><strong>${role === 'leader' ? 'The Leader' : role === 'fascist' ? 'Fascist' : 'Liberal'}</strong></div>`).join('')}</div>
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

  function start(count, teamSize) {
    clearTimeout(roleTimer);
    engine = createSecretFascists(count, Math.random, teamSize);
    selected = null;
    render();
  }

  function handle(action, element) {
    if (action === 'sf-role-flip') {
      if (engine.game.phase === 'role-pass') {
        const input = app.querySelector('.sf-name-input');
        const error = app.querySelector('.sf-name-error');
        const name = input.value.trim();
        const nameError = engine.playerNameError(name);
        if (nameError) {
          error.textContent = nameError;
          input.focus();
          return;
        }
        engine.setPlayerName(name);
        engine.revealRole();
        app.querySelector('.sf-role-content .player-pill').textContent = engine.playerName(engine.game.rolePlayer);
        input.disabled = true;
        error.textContent = '';
        const role = engine.roleDetails(engine.game.rolePlayer);
        setFlipVisibility(element, true, `Hide your card. Your role: ${role.role}. ${role.detail}`);
        app.querySelector('.sf-role-content h1').textContent = 'Keep it secret.';
      } else if (engine.game.phase === 'role-reveal') {
        setFlipVisibility(element, false, 'Card closing');
        element.disabled = true;
        roleTimer = setTimeout(() => {
          engine.finishRole();
          render();
        }, 600);
      }
      return;
    }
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
      if (engine.game.phase === 'end' || window.confirm('End this game and return to the menu?')) {
        clearTimeout(roleTimer);
        home();
      }
      return;
    }
    if (action === 'sf-restart') {
      start(engine.game.playerCount, engine.game.teamSize);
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
    } else if (action === 'sf-continue') engine.continueResult();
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
    clearTimeout(roleTimer);
    const phase = engine.game.phase;
    engine.concealPrivate();
    if (phase !== engine.game.phase) {
      selected = null;
      render();
    }
  }

  return { start, handle, hidePrivate };
}
