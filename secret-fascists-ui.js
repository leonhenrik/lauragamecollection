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
    return `<div class="sf-board">${track('Liberale Gesetze', game.liberal, 5, 'liberal')}${track('Faschistische Gesetze', game.fascist, 6, 'fascist')}<div class="sf-board-footer"><span>Abgelehnte Regierungen: ${game.failures} / 3</span><span>${engine.livingPlayers().length} Spieler aktiv</span></div>${eliminated.length ? `<div class="sf-eliminated">Ausgeschieden: ${eliminated.join(', ')}</div>` : ''}</div>`;
  }

  function choices(values, labelFor, styleFor = () => '') {
    return `<div class="sf-choices">${values.map(value => `<button class="sf-choice ${styleFor(value)}" data-action="sf-choose" data-value="${value}" aria-pressed="false">${labelFor(value)}</button>`).join('')}</div>`;
  }

  function policyName(policy) {
    return policy === 'liberal' ? 'Liberales Gesetz' : 'Faschistisches Gesetz';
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
    return `${heading(`Nur ${name}`, title, description)}<div class="sf-private-card"><span>GEHEIME ÜBERGABE</span><strong>Gebt das Handy mit dem Bildschirm nach unten weiter.</strong><p>Nur ${escapeHtml(name)} darf den nächsten Bildschirm ansehen.</p></div><div class="sf-actions">${button(action, 'Ich bin bereit')}</div>`;
  }

  function render() {
    const game = engine.game;
    let content;
    switch (game.phase) {
      case 'role-pass':
      case 'role-reveal': {
        const role = engine.roleDetails(game.rolePlayer);
        content = `<div class="sf-role-content"><div class="player-pill">Nur ${escapeHtml(engine.playerName(game.rolePlayer))}</div><h1>Nur für dich.</h1><p>Gib deinen Namen ein und tippe dann, um deine Rolle aufzudecken. Halte sie geheim.</p>
          <label class="sf-name-label" for="sf-player-name">Dein Name</label>
          <input class="sf-name-input" id="sf-player-name" maxlength="24" autocomplete="off" value="${escapeHtml(game.names[game.rolePlayer])}" placeholder="Namen eingeben">
          <p class="sf-name-error" role="status" aria-live="polite"></p>
          ${flipCard({ action: 'sf-role-flip', label: 'Deine geheime Rolle', text: role.role, hint: role.detail, extraClass: 'sf-role-flip' })}
          <p class="sf-role-note">Verbündete, die ihren Namen noch nicht eingegeben haben, werden mit ihrer Spielernummer angezeigt.</p></div>`;
        break;
      }
      case 'nominate':
        content = `${heading('Wahl', `${engine.playerName(game.president)} ist Präsident.`, 'Wählt einen zulässigen Kanzlerkandidaten. Frühere Regierungsmitglieder können einer Amtszeitbeschränkung unterliegen.')}
          ${board()}<div class="sf-section-title">Kanzler nominieren</div>
          ${choices(engine.eligibleChancellors(), player => escapeHtml(engine.playerName(player)))}
          <div class="sf-actions">${button('confirm', 'Nominierung bestätigen', false, true)}</div>`;
        break;
      case 'vote': {
        const voters = engine.livingPlayers().length;
        content = `${heading('Wahl', 'Stimmt gemeinsam ab.', `Präsident: ${engine.playerName(game.president)}. Kanzlerkandidat: ${engine.playerName(game.chancellor)}. Alle ${voters} aktiven Spieler stimmen gleichzeitig öffentlich ab.`)}
          ${board()}<label class="sf-vote-label" for="sf-yes-votes">Wie viele haben mit Ja gestimmt?</label>
          <select class="sf-votes" id="sf-yes-votes"><option value="" selected disabled>Anzahl der Ja-Stimmen wählen</option>${Array.from({ length: voters + 1 }, (_, count) => `<option value="${count}">${count}</option>`).join('')}</select>
          <p class="sf-note">Mehr als die Hälfte muss mit Ja stimmen. Bei Gleichstand wird die Regierung abgelehnt.</p>
          <div class="sf-actions">${button('confirm', 'Abstimmung bestätigen', false, true)}</div>`;
        break;
      }
      case 'result':
        content = `${heading('Ergebnis', 'Der nächste Schritt.', game.message)}${board()}<div class="sf-actions">${button('continue', 'Weiter')}</div>`;
        break;
      case 'president-pass':
        content = pass(game.president, 'Der Präsident zieht.', 'Der Präsident wirft geheim eines von drei Gesetzen ab.');
        break;
      case 'president-hand':
        content = `${heading(`Präsident · ${engine.playerName(game.president)}`, 'Wähle ein Gesetz zum Ablegen.', 'Halte alle drei Gesetze geheim. Die anderen beiden gehen an den Kanzler.')}
          <div class="sf-policy-grid">${game.hand.map((policy, index) => policyCard(policy, index)).join('')}</div>
          <div class="sf-actions">${button('confirm', 'Ausgewähltes Gesetz ablegen', false, true)}</div>`;
        break;
      case 'chancellor-pass':
        content = pass(game.chancellor, 'Weiter an den Kanzler.', game.vetoDenied ? 'Das Veto wurde abgelehnt. Wähle ein Gesetz zur Verabschiedung.' : 'Der Kanzler wählt geheim ein Gesetz zur Verabschiedung.');
        break;
      case 'chancellor-hand':
        content = `${heading(`Kanzler · ${engine.playerName(game.chancellor)}`, 'Wähle ein Gesetz zur Verabschiedung.', 'Das andere Gesetz wird geheim abgelegt. Nur das verabschiedete Gesetz wird öffentlich.')}
          <div class="sf-policy-grid">${game.hand.map((policy, index) => policyCard(policy, index)).join('')}</div>
          <div class="sf-actions">${button('confirm', 'Ausgewähltes Gesetz verabschieden', false, true)}${game.fascist >= 5 && !game.vetoDenied ? button('veto', 'Veto beantragen', true) : ''}</div>`;
        break;
      case 'veto-pass':
        content = pass(game.president, 'Ein Veto wurde beantragt.', 'Gebt das Handy an den Präsidenten weiter, damit er den Antrag annimmt oder ablehnt.');
        break;
      case 'veto-decision':
        content = `${heading(`Präsident · ${engine.playerName(game.president)}`, 'Veto annehmen?', 'Bei Annahme werden beide übrigen Gesetze abgelegt und die Wahlleiste rückt weiter. Bei Ablehnung geht die Wahl zurück an den Kanzler.')}
          <div class="sf-actions">${button('veto-accept', 'Veto annehmen')}${button('veto-reject', 'Veto ablehnen', true)}</div>`;
        break;
      case 'power-select': {
        const description = {
          investigate: 'Wähle einen Spieler, dessen Parteizugehörigkeit du geheim überprüfen möchtest. Jeder Spieler kann nur einmal überprüft werden.',
          special: 'Wähle einen anderen aktiven Spieler als nächsten Präsidentschaftskandidaten. Nach dieser Wahl gilt wieder die normale Reihenfolge.',
          execute: 'Wähle einen anderen aktiven Spieler aus, der ausgeschaltet werden soll. Seine Parteizugehörigkeit bleibt geheim, sofern er nicht der Anführer ist.'
        }[game.power];
        const title = { investigate: 'Loyalität überprüfen.', special: 'Sonderwahl ausrufen.', execute: 'Spieler ausschalten.' }[game.power];
        content = `${heading(`Präsident · ${engine.playerName(game.president)}`, title, description)}${board()}<div class="sf-section-title">Spieler auswählen</div>
          ${choices(engine.eligibleTargets(), player => escapeHtml(engine.playerName(player)))}
          <div class="sf-actions">${button('confirm', 'Auswahl bestätigen', false, true)}</div>`;
        break;
      }
      case 'investigate-pass':
        content = pass(game.president, 'Geheime Überprüfung.', `Nur der Präsident darf die Parteizugehörigkeit von ${engine.playerName(game.target)} sehen.`);
        break;
      case 'investigate-reveal': {
        const party = game.roles[game.target] === 'liberal' ? 'Liberal' : 'Faschist';
        content = `${heading(`Präsident · ${engine.playerName(game.president)}`, 'Parteizugehörigkeit.', 'Du kannst der Gruppe erzählen, was du gesehen hast, oder es für dich behalten.')}
          <div class="sf-private-card"><span>${escapeHtml(engine.playerName(game.target))}</span><strong>${party}</strong><p>Das ist die Parteizugehörigkeit, nicht die genaue Rolle.</p></div>
          <div class="sf-actions">${button('power-done', 'Verbergen und fortfahren')}</div>`;
        break;
      }
      case 'peek-pass':
        content = pass(game.president, 'Blick in die Zukunft.', 'Nur der Präsident darf die nächsten drei Gesetze ansehen.');
        break;
      case 'peek-reveal':
        content = `${heading(`Präsident · ${engine.playerName(game.president)}`, 'Die nächsten drei Gesetze.', 'Die Reihenfolge von links nach rechts bleibt bestehen. Halte sie geheim.')}
          <div class="sf-policy-grid">${game.deck.slice(-3).reverse().map(policy => policyCard(policy)).join('')}</div>
          <div class="sf-actions">${button('power-done', 'Verbergen und fortfahren')}</div>`;
        break;
      case 'end':
        content = `${heading('Spielende', `${game.winner} gewinnen.`, game.winReason)}${board()}
          <div class="sf-section-title">Die Rollen</div><div class="sf-role-list">${game.roles.map((role, player) => `<div><span>${escapeHtml(engine.playerName(player))}</span><strong>${role === 'leader' ? 'Der Anführer' : role === 'fascist' ? 'Faschist' : 'Liberal'}</strong></div>`).join('')}</div>
          <div class="sf-actions">${button('restart', 'Noch einmal spielen')}${button('exit', 'Zurück zu den Spielen', true)}</div>`;
        break;
      default:
        throw new Error(`Unknown Secret Fascists phase: ${game.phase}`);
    }

    app.innerHTML = `<main class="app-shell"><div class="screen sf-screen theme-secretFascists">${topbar('GEHEIME FASCHISTEN', 'sf-exit')}${content}</div></main>`;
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
        setFlipVisibility(element, true, `Karte verbergen. Deine Rolle: ${role.role}. ${role.detail}`);
        app.querySelector('.sf-role-content h1').textContent = 'Halte sie geheim.';
      } else if (engine.game.phase === 'role-reveal') {
        setFlipVisibility(element, false, 'Karte wird geschlossen');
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
      if (engine.game.phase === 'end' || window.confirm('Spiel beenden und zum Menü zurückkehren?')) {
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
