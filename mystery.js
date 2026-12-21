function createMysteryUI({ app, topbar, flipCard, setFlipVisibility, escapeHtml, home }) {
  const traits = [
    { name: 'badge', values: ['a sun badge', 'a moon badge', 'a star badge'], lead: 'Inspect the security sketch', clue: 'The masked culprit wore' },
    { name: 'ribbon', values: ['a red ribbon', 'a blue ribbon', 'a green ribbon'], lead: 'Examine the torn ribbon', clue: 'A witness saw the culprit wearing' },
    { name: 'invitation', values: ['a gold invitation', 'a silver invitation', 'a copper invitation'], lead: 'Check the entry register', clue: 'The culprit used' }
  ];
  let game;
  let controller;
  let timer;
  let closeTimer;

  function button(action, label, secondary = false, disabled = false) {
    return `<button class="${secondary ? 'secondary-button' : 'primary-button'}" data-action="mm-${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  }

  function heading(kicker, title, description) {
    return `<header class="page-heading"><div class="overline">${escapeHtml(kicker)}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></header>`;
  }

  function panel(label, text) {
    return `<div class="mm-panel"><span>${escapeHtml(label)}</span><p>${escapeHtml(text)}</p></div>`;
  }

  function roster() {
    return `<details class="mm-roster"><summary>Guest register</summary><p>These are the identifiers recorded for each guest. Compare all three pieces of evidence.</p>${game.names.map((name, index) => `<div><strong>${escapeHtml(name)}</strong><span>${game.identifiers[index].map((value, axis) => traits[axis].values[value]).join(' · ')}</span></div>`).join('')}</details>`;
  }

  function evidence() {
    return game.clues.map(axis => panel(`Evidence · ${traits[axis].name}`, `${traits[axis].clue} ${traits[axis].values[game.identifiers[game.murderer][axis]]}.`)).join('');
  }

  function finishTimer() {
    clearInterval(timer);
    timer = null;
  }

  function render() {
    finishTimer();
    let content;
    switch (game.phase) {
      case 'setup':
        content = `${heading('A new case', 'Set the scene.', 'Choose a location. Each player will enter their name privately when the phone reaches them.')}
          <label class="sf-vote-label" for="mm-setting">Location</label>
          <input class="sf-name-input mm-setting" id="mm-setting" maxlength="80" autocomplete="off" value="${escapeHtml(game.setting)}" placeholder="e.g. A snowed-in hotel" aria-describedby="mm-setting-note">
          <p class="sf-note" id="mm-setting-note">The location is sent to Gemini, so don't include private information.</p>
          <p class="mm-error" role="status" aria-live="polite">${escapeHtml(game.error || '')}</p>
          <div class="sf-actions">${button('generate', 'Create the mystery')}</div>`;
        break;
      case 'loading':
        content = `${heading('Preparing your case', 'The plot thickens.', 'We are creating your characters and setting. This may take a moment.')}
          <p class="mm-loading" role="status">Creating the mystery...</p><div class="sf-actions">${button('cancel', 'Cancel', true)}</div>`;
        break;
      case 'intro':
        content = `${heading('The Last Guest', game.story.title, `${game.story.victim} has been found murdered in a secluded spot. The culprit wore a disguise; three records captured different identifying details.`)}
          ${panel('Location', game.setting)}
          ${panel('The scene', game.story.atmosphere)}
          ${panel('How to play', 'Introduce your characters and discuss. Innocent guests must not invent case facts, but may keep secrets or refuse to answer. The murderer may lie. The guest register and official evidence are always reliable; character flavor is not evidence. Guest identifiers were checked and could not be exchanged.')}
          <div class="sf-actions">${button('begin-roles', 'Pass out the roles')}</div>`;
        break;
      case 'role-pass':
      case 'role-reveal': {
        const player = game.player;
        const character = game.story.characters[player];
        const murderer = player === game.murderer;
        content = `<div class="sf-role-content"><div class="player-pill">${escapeHtml(game.names[player] || `Player ${player + 1}`)} only</div><h1>Your eyes only.</h1><p>Enter your name, then tap the card and read your character details privately.</p>
          <label class="sf-name-label" for="mm-player-name">Your name</label>
          <input class="sf-name-input" id="mm-player-name" maxlength="24" autocomplete="off" value="${escapeHtml(game.names[player])}" placeholder="Enter your name" aria-describedby="mm-name-error">
          <p class="sf-name-error" id="mm-name-error" role="status" aria-live="polite"></p>
          ${flipCard({ action: 'mm-role-flip', label: 'Your role', text: murderer ? 'The murderer' : 'Innocent', hint: murderer ? 'Blend in. You may lie.' : 'Find the murderer. You may keep secrets.', extraClass: 'sf-role-flip' })}
          <div class="mm-dossier" hidden>
            <div class="mm-role-summary"><span>Your role</span><strong>${murderer ? 'The murderer' : 'Innocent'}</strong><p>${murderer ? 'Blend in. You may lie.' : 'Find the murderer. You may keep secrets, but do not invent facts.'}</p></div>
            <section class="mm-dossier-section" aria-label="Your character">
              <h2>1. Who you are</h2>
              ${panel('Your character', `${character.occupation}. ${character.relationship}`)}
              ${panel('Reason for tension with the victim', character.motive)}
              ${panel('Your secret', character.secret)}
            </section>
            <section class="mm-dossier-section" aria-label="Your information">
              <h2>2. What you know</h2>
              ${panel(murderer ? 'Your cover story' : 'Your whereabouts', murderer ? `You were at the secluded spot. You could claim you were ${game.alibis[player]}.` : `At the time of the murder, you were ${game.alibis[player]}.`)}
              ${panel('Your private witness clue', game.privateClues[player])}
              ${panel('Your identifiers in the guest register', game.identifiers[player].map((value, axis) => traits[axis].values[value]).join(' · '))}
            </section>
            <section class="mm-dossier-section" aria-label="Your objective">
              <h2>3. What to do</h2>
              ${panel('Your objective', murderer ? 'You committed the murder in disguise. Your badge, ribbon and invitation were recorded separately. Use your cover story or invent another, and try to avoid the most votes.' : 'Share your character and decide what to reveal. Your witness clue is true. Use the official evidence and guest register to find the murderer.')}
            </section>
            <div class="sf-actions">${button('role-hide', 'Hide and pass the phone')}</div>
          </div></div>`;
        break;
      }
      case 'discussion':
        content = `${heading('First impressions', 'Introduce yourselves.', 'Everyone introduces their character and gives their account. The murderer may lie. Innocent guests may keep secrets or decline to answer.')}
          ${roster()}<div class="sf-actions">${button('investigate', 'Begin the investigation')}</div>`;
        break;
      case 'leads':
        content = `${heading(`Investigation · round ${game.clues.length + 1} of 3`, 'Choose a lead.', 'Decide together which record to investigate. Every lead reveals one reliable identifier; all three will be available by the vote.')}
          ${evidence()}${roster()}<div class="sf-choices">${traits.map((trait, axis) => game.clues.includes(axis) ? '' : `<button class="sf-choice" data-action="mm-lead" data-value="${axis}">${escapeHtml(trait.lead)}</button>`).join('')}</div>`;
        break;
      case 'clue': {
        const axis = game.clues[game.clues.length - 1];
        content = `${heading(`Evidence · round ${game.clues.length}`, 'A new discovery.', 'Read this aloud, then decide who should face the spotlight.')}
          ${panel('The scene', game.story.scenes[(game.clues.length - 1) * 3 + axis])}${evidence()}${roster()}
          <label class="sf-vote-label" for="mm-spotlight">Put a player in the spotlight</label>
          <select class="sf-votes" id="mm-spotlight"><option value="" selected disabled>Choose together</option>${game.names.map((name, index) => `<option value="${index}">${escapeHtml(name)}</option>`).join('')}</select>
          <div class="sf-actions">${button('spotlight', 'Start the spotlight', false, true)}</div>`;
        break;
      }
      case 'spotlight':
        content = `${heading('One minute', `${game.names[game.spotlight]} is in the spotlight.`, 'Ask them anything. They may keep secrets or decline to answer. Continue when your discussion is finished.')}
          <div class="mm-clock" aria-live="off"></div>${evidence()}${roster()}
          <div class="sf-actions">${button('next-round', game.clues.length === 3 ? 'Go to the vote' : 'Choose the next lead')}</div>`;
        break;
      case 'vote-pass':
        content = `${heading('Private vote', `Pass to ${game.names[game.player]}.`, 'Pass the phone face down. Only this player should see the next screen.')}
          <div class="sf-private-card"><span>PRIVATE HANDOFF</span><strong>Who did it?</strong><p>Keep your vote secret.</p></div>
          <div class="sf-actions">${button('vote-reveal', 'I am ready')}</div>`;
        break;
      case 'vote':
        content = `${heading(`${game.names[game.player]} only`, 'Make your accusation.', 'Choose one player. Your vote stays private.')}
          <div class="sf-choices">${game.names.map((name, index) => `<button class="sf-choice" data-action="mm-vote-choice" data-value="${index}" aria-pressed="false">${escapeHtml(name)}</button>`).join('')}</div>
          <div class="sf-actions">${button('vote-confirm', 'Confirm and hide vote', false, true)}</div>`;
        break;
      case 'end': {
        const totals = game.names.map((_, index) => game.votes.filter(vote => vote === index).length);
        const maximum = Math.max(...totals);
        const leaders = totals.map((total, index) => total === maximum ? index : -1).filter(index => index !== -1);
        const caught = leaders.length === 1 && leaders[0] === game.murderer;
        content = `${heading('Case closed', caught ? 'The investigators win.' : 'The murderer escapes.', `${game.names[game.murderer]} was the murderer. ${leaders.length > 1 ? 'The vote was tied.' : `${game.names[leaders[0]]} received the most votes.`}`)}
          ${panel('What happened', `${game.names[game.murderer]} murdered ${game.story.victim} while disguised. Three records captured the culprit's badge, ribbon and invitation. Only their combination matches all the evidence in the guest register.`)}
          ${evidence()}${roster()}<div class="sf-section-title">The votes</div><div class="sf-role-list">${game.names.map((name, index) => `<div><span>${escapeHtml(name)}</span><strong>${totals[index]}</strong></div>`).join('')}</div>
          <div class="sf-actions">${button('restart', 'Create another mystery')}${button('exit', 'Back to games', true)}</div>`;
        break;
      }
      default:
        throw new Error(`Unknown mystery phase: ${game.phase}`);
    }

    app.innerHTML = `<main class="app-shell"><div class="screen sf-screen theme-mystery">${topbar('THE LAST GUEST', 'mm-exit')}${content}</div></main>`;
    const spotlight = app.querySelector('#mm-spotlight');
    if (spotlight) spotlight.addEventListener('change', () => {
      app.querySelector('[data-action="mm-spotlight"]').disabled = spotlight.value === '';
    });
    if (game.phase === 'spotlight') {
      const clock = app.querySelector('.mm-clock');
      const update = () => {
        if (!clock.isConnected) return;
        const seconds = Math.max(0, Math.ceil((game.deadline - Date.now()) / 1000));
        clock.textContent = seconds ? `0:${String(seconds).padStart(2, '0')}` : 'Time is up';
        if (!seconds) finishTimer();
      };
      update();
      if (Date.now() < game.deadline) timer = setInterval(update, 250);
    }
  }

  function start(count, setting = '') {
    if (!Number.isInteger(count) || count < 4 || count > 10) throw new Error('The Last Guest requires 4 to 10 players.');
    finishTimer();
    clearTimeout(closeTimer);
    game = { phase: 'setup', count, names: Array(count).fill(''), setting, error: '', player: 0, clues: [], votes: [], selected: null };
    render();
  }

  async function generate() {
    game.setting = app.querySelector('#mm-setting').value.trim();
    if (!game.setting || game.setting.length > 80 || /[\u0000-\u001f\u007f]/.test(game.setting)) {
      game.error = 'Enter a location of up to 80 characters.';
      render();
      return;
    }
    game.error = '';
    game.phase = 'loading';
    render();
    controller = new AbortController();
    const request = controller;
    try {
      const response = await fetch('/api/generate-mystery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setting: game.setting, players: game.count }),
        signal: request.signal
      });
      const story = await response.json();
      if (!response.ok) throw new Error(story.error || 'Could not create the mystery.');
      if (request.signal.aborted) return;
      game.story = story;
      const combinations = [];
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) combinations.push([a, b, c]);
      for (let i = combinations.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [combinations[i], combinations[j]] = [combinations[j], combinations[i]];
      }
      const culprit = combinations[0];
      const decoys = traits.map((_, axis) => combinations.find(candidate =>
        candidate[axis] !== culprit[axis] && candidate.every((value, other) => other === axis || value === culprit[other])
      ));
      const selected = [culprit, ...decoys, ...combinations.filter(candidate => candidate !== culprit && !decoys.includes(candidate)).slice(0, game.count - 4)];
      for (let i = selected.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [selected[i], selected[j]] = [selected[j], selected[i]];
      }
      game.identifiers = selected;
      game.murderer = selected.indexOf(culprit);
      const locations = ['away from the other guests', 'near the main gathering', 'on the other side of the venue', 'near the edge of the gathering'];
      game.alibis = game.names.map(() => locations[Math.floor(Math.random() * locations.length)]);
      game.privateClues = game.names.map((_, player) => {
        const axis = player % traits.length;
        const actual = game.identifiers[game.murderer][axis];
        const excluded = (actual + 1 + Math.floor(Math.random() * 2)) % 3;
        return player === game.murderer
          ? `You know your disguise did not include ${traits[axis].values[excluded]}.`
          : `You noticed that the disguised culprit did not have ${traits[axis].values[excluded]}.`;
      });
      game.phase = 'intro';
      render();
    } catch (error) {
      if (request.signal.aborted) return;
      game.error = error instanceof SyntaxError ? 'Mystery generation requires the Vercel server. Try again.' : error.message || 'Could not create the mystery. Try again.';
      game.phase = 'setup';
      render();
    }
  }

  function handle(action, element) {
    if (action === 'mm-exit' || action === 'mm-cancel') {
      if (game.phase !== 'setup' && game.phase !== 'loading' && game.phase !== 'end' && !window.confirm('End this mystery and return to the menu?')) return;
      if (controller) controller.abort();
      clearTimeout(closeTimer);
      finishTimer();
      home();
      return;
    }
    if (action === 'mm-generate') { generate(); return; }
    if (action === 'mm-restart') { start(game.count, game.setting); return; }
    if (action === 'mm-begin-roles') { game.player = 0; game.phase = 'role-pass'; }
    else if (action === 'mm-role-flip' || action === 'mm-role-hide') {
      if (action === 'mm-role-flip' && game.phase === 'role-pass') {
        const input = app.querySelector('#mm-player-name');
        const error = app.querySelector('#mm-name-error');
        const name = input.value.trim();
        if (!name || name.length > 24 || /[\u0000-\u001f\u007f]/.test(name)) {
          error.textContent = 'Enter a name of up to 24 characters.';
          input.focus();
          return;
        }
        if (game.names.some((existing, player) => player !== game.player && existing.toLowerCase() === name.toLowerCase())) {
          error.textContent = 'That name is already taken. Choose a different name.';
          input.focus();
          return;
        }
        game.names[game.player] = name;
        app.querySelector('.sf-role-content .player-pill').textContent = `${name} only`;
        input.disabled = true;
        error.textContent = '';
        game.phase = 'role-reveal';
        setFlipVisibility(element, true, `Hide your role card. Your role: ${game.player === game.murderer ? 'the murderer' : 'innocent'}.`);
        app.querySelector('.mm-dossier').hidden = false;
      } else if (game.phase === 'role-reveal') {
        game.phase = 'role-closing';
        app.querySelector('.mm-dossier').hidden = true;
        const card = app.querySelector('[data-action="mm-role-flip"]');
        setFlipVisibility(card, false, 'Card closing');
        card.disabled = true;
        closeTimer = setTimeout(() => {
          game.player++;
          game.phase = game.player < game.count ? 'role-pass' : 'discussion';
          render();
        }, 600);
      }
      return;
    } else if (action === 'mm-investigate') game.phase = 'leads';
    else if (action === 'mm-lead') {
      const axis = Number(element.dataset.value);
      if (!Number.isInteger(axis) || axis < 0 || axis >= traits.length || game.clues.includes(axis)) return;
      game.clues.push(axis);
      game.phase = 'clue';
    } else if (action === 'mm-spotlight') {
      game.spotlight = Number(app.querySelector('#mm-spotlight').value);
      game.deadline = Date.now() + 60000;
      game.phase = 'spotlight';
    } else if (action === 'mm-next-round') {
      game.phase = game.clues.length === 3 ? 'vote-pass' : 'leads';
      game.player = 0;
    } else if (action === 'mm-vote-reveal') game.phase = 'vote';
    else if (action === 'mm-vote-choice') {
      game.selected = Number(element.dataset.value);
      app.querySelectorAll('[data-action="mm-vote-choice"]').forEach(choice => {
        const selected = Number(choice.dataset.value) === game.selected;
        choice.classList.toggle('selected', selected);
        choice.setAttribute('aria-pressed', String(selected));
      });
      app.querySelector('[data-action="mm-vote-confirm"]').disabled = false;
      return;
    } else if (action === 'mm-vote-confirm') {
      if (game.selected === null) return;
      game.votes.push(game.selected);
      game.selected = null;
      game.player++;
      game.phase = game.player < game.count ? 'vote-pass' : 'end';
    } else throw new Error(`Unknown mystery action: ${action}`);
    render();
  }

  function hidePrivate() {
    if (game.phase === 'role-reveal') {
      game.phase = 'role-pass';
      render();
    } else if (game.phase === 'vote') {
      game.selected = null;
      game.phase = 'vote-pass';
      render();
    }
  }

  return { start, handle, hidePrivate };
}
