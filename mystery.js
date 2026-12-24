function createMysteryUI({ app, topbar, flipCard, setFlipVisibility, escapeHtml, home }) {
  const traits = [
    { name: 'Abzeichen', values: ['ein Sonnenabzeichen', 'ein Mondabzeichen', 'ein Sternabzeichen'], lead: 'Die Sicherheitsskizze untersuchen', clue: 'Der maskierte Täter trug' },
    { name: 'Band', values: ['ein rotes Band', 'ein blaues Band', 'ein grünes Band'], lead: 'Das zerrissene Band untersuchen', clue: 'Ein Zeuge sah den Täter mit' },
    { name: 'Einladung', values: ['eine goldene Einladung', 'eine silberne Einladung', 'eine kupferfarbene Einladung'], lead: 'Das Gästeregister prüfen', clue: 'Der Täter benutzte' }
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
    return `<details class="mm-roster"><summary>Gästeregister</summary><p>Hier sind die Merkmale aller Gäste verzeichnet. Vergleicht alle drei Beweisstücke.</p>${game.names.map((name, index) => `<div><strong>${escapeHtml(name)}</strong><span>${game.identifiers[index].map((value, axis) => traits[axis].values[value]).join(' · ')}</span></div>`).join('')}</details>`;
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
        content = `${heading('Ein neuer Fall', 'Legt den Schauplatz fest.', 'Wählt einen Ort. Wenn das Handy bei ihnen ist, gibt jede Person ihren Namen unbeobachtet ein.')}
          <label class="sf-vote-label" for="mm-setting">Schauplatz</label>
          <input class="sf-name-input mm-setting" id="mm-setting" maxlength="80" autocomplete="off" value="${escapeHtml(game.setting)}" placeholder="z. B. ein eingeschneites Hotel" aria-describedby="mm-setting-note">
          <p class="sf-note" id="mm-setting-note">Der Schauplatz wird an Gemini gesendet. Gib keine privaten Informationen ein.</p>
          <p class="mm-error" role="status" aria-live="polite">${escapeHtml(game.error || '')}</p>
          <div class="sf-actions">${button('generate', 'Kriminalfall erstellen')}</div>`;
        break;
      case 'loading':
        content = `${heading('Fall wird vorbereitet', 'Die Handlung verdichtet sich.', 'Wir erstellen eure Figuren und den Schauplatz. Das kann einen Moment dauern.')}
          <p class="mm-loading" role="status">Der Kriminalfall wird erstellt …</p><div class="sf-actions">${button('cancel', 'Abbrechen', true)}</div>`;
        break;
      case 'intro':
        content = `${heading('Kriminalfall', game.story.title, `${game.story.victim} wurde an einem abgelegenen Ort ermordet aufgefunden. Der Täter war verkleidet; drei Aufzeichnungen hielten verschiedene Erkennungsmerkmale fest.`)}
          ${panel('Schauplatz', game.setting)}
          ${panel('Tatort', game.story.atmosphere)}
          ${panel('Spielablauf', 'Stellt eure Figuren vor und diskutiert. Unschuldige Gäste dürfen keine Fakten zum Fall erfinden, aber Geheimnisse bewahren oder Antworten verweigern. Der Mörder darf lügen. Gästeregister und offizielle Beweise sind immer zuverlässig; Hintergrundgeschichten sind keine Beweise. Die Merkmale der Gäste wurden geprüft und sind eindeutig.')}
          <div class="sf-actions">${button('begin-roles', 'Rollen verteilen')}</div>`;
        break;
      case 'role-pass':
      case 'role-reveal': {
        const player = game.player;
        const character = game.story.characters[player];
        const murderer = player === game.murderer;
        content = `<div class="sf-role-content"><div class="player-pill">Nur ${escapeHtml(game.names[player] || `Spieler ${player + 1}`)}</div><h1>Nur für dich.</h1><p>Gib deinen Namen ein, tippe auf die Karte und lies deine Figurendetails ungestört.</p>
          <label class="sf-name-label" for="mm-player-name">Dein Name</label>
          <input class="sf-name-input" id="mm-player-name" maxlength="24" autocomplete="off" value="${escapeHtml(game.names[player])}" placeholder="Namen eingeben" aria-describedby="mm-name-error">
          <p class="sf-name-error" id="mm-name-error" role="status" aria-live="polite"></p>
          ${flipCard({ action: 'mm-role-flip', label: 'Deine Rolle', text: murderer ? 'Der Mörder' : 'Unschuldig', hint: murderer ? 'Tarn dich. Du darfst lügen.' : 'Findet den Mörder. Du darfst Geheimnisse bewahren.', extraClass: 'sf-role-flip' })}
          <div class="mm-dossier" hidden>
            <div class="mm-role-summary"><span>Deine Rolle</span><strong>${murderer ? 'Der Mörder' : 'Unschuldig'}</strong><p>${murderer ? 'Tarn dich. Du darfst lügen.' : 'Findet den Mörder. Du darfst Geheimnisse bewahren, aber keine Fakten erfinden.'}</p></div>
            <section class="mm-dossier-section" aria-label="Deine Figur">
              <h2>1. Wer du bist</h2>
              ${panel('Deine Figur', `${character.occupation}. ${character.relationship}`)}
              ${panel('Grund für die Spannung mit dem Opfer', character.motive)}
              ${panel('Dein Geheimnis', character.secret)}
            </section>
            <section class="mm-dossier-section" aria-label="Deine Informationen">
              <h2>2. Was du weißt</h2>
              ${panel(murderer ? 'Deine Ausrede' : 'Dein Aufenthaltsort', murderer ? `Du warst am abgelegenen Ort. Du könntest behaupten, du seist ${game.alibis[player]}.` : `Zum Zeitpunkt des Mordes warst du ${game.alibis[player]}.`)}
              ${panel('Dein geheimer Zeugenhinweis', game.privateClues[player])}
              ${panel('Deine Merkmale im Gästeregister', game.identifiers[player].map((value, axis) => traits[axis].values[value]).join(' · '))}
            </section>
            <section class="mm-dossier-section" aria-label="Dein Ziel">
              <h2>3. Deine Aufgabe</h2>
              ${panel('Dein Ziel', murderer ? 'Du hast den Mord verkleidet begangen. Dein Abzeichen, Band und deine Einladung wurden separat erfasst. Nutze deine Ausrede oder erfinde eine andere und versuche, die meisten Stimmen zu vermeiden.' : 'Erzähle von deiner Figur und entscheide, was du preisgibst. Dein Zeugenhinweis stimmt. Nutzt die offiziellen Beweise und das Gästeregister, um den Mörder zu finden.')}
            </section>
            <div class="sf-actions">${button('role-hide', 'Verbergen und Handy weitergeben')}</div>
          </div></div>`;
        break;
      }
      case 'discussion':
        content = `${heading('Erste Eindrücke', 'Stellt euch vor.', 'Jeder stellt seine Figur vor und erzählt, was er erlebt hat. Der Mörder darf lügen. Unschuldige Gäste dürfen Geheimnisse bewahren oder nicht antworten.')}
          ${roster()}<div class="sf-actions">${button('investigate', 'Ermittlung beginnen')}</div>`;
        break;
      case 'leads':
        content = `${heading(`Ermittlung · Runde ${game.clues.length + 1} von 3`, 'Wählt eine Spur.', 'Entscheidet gemeinsam, welche Aufzeichnung ihr untersucht. Jede Spur enthüllt ein zuverlässiges Merkmal; vor der Abstimmung kennt ihr alle drei.')}
          ${evidence()}${roster()}<div class="sf-choices">${traits.map((trait, axis) => game.clues.includes(axis) ? '' : `<button class="sf-choice" data-action="mm-lead" data-value="${axis}">${escapeHtml(trait.lead)}</button>`).join('')}</div>`;
        break;
      case 'clue': {
        const axis = game.clues[game.clues.length - 1];
        content = `${heading(`Beweise · Runde ${game.clues.length}`, 'Eine neue Entdeckung.', 'Lest den Hinweis laut vor und entscheidet dann, wer ins Kreuzverhör kommt.')}
          ${panel('Tatort', game.story.scenes[(game.clues.length - 1) * 3 + axis])}${evidence()}${roster()}
          <label class="sf-vote-label" for="mm-spotlight">Wer kommt ins Kreuzverhör?</label>
          <select class="sf-votes" id="mm-spotlight"><option value="" selected disabled>Gemeinsam auswählen</option>${game.names.map((name, index) => `<option value="${index}">${escapeHtml(name)}</option>`).join('')}</select>
          <div class="sf-actions">${button('spotlight', 'Kreuzverhör starten', false, true)}</div>`;
        break;
      }
      case 'spotlight':
        content = `${heading('Eine Minute', `${game.names[game.spotlight]} steht im Kreuzverhör.`, 'Fragt, was ihr wollt. Die Person darf Geheimnisse bewahren oder nicht antworten. Macht weiter, wenn eure Diskussion beendet ist.')}
          <div class="mm-clock" aria-live="off"></div>${evidence()}${roster()}
          <div class="sf-actions">${button('next-round', game.clues.length === 3 ? 'Zur Abstimmung' : 'Nächste Spur wählen')}</div>`;
        break;
      case 'vote-pass':
        content = `${heading('Geheime Abstimmung', 'Weiter an ' + game.names[game.player] + '.', 'Gebt das Handy mit dem Bildschirm nach unten weiter. Nur diese Person darf den nächsten Bildschirm sehen.')}
          <div class="sf-private-card"><span>GEHEIME ÜBERGABE</span><strong>Wer war es?</strong><p>Halt deine Stimme geheim.</p></div>
          <div class="sf-actions">${button('vote-reveal', 'Ich bin bereit')}</div>`;
        break;
      case 'vote':
        content = `${heading(`Nur ${game.names[game.player]}`, 'Beschuldige jemanden.', 'Wähle eine Person. Deine Stimme bleibt geheim.')}
          <div class="sf-choices">${game.names.map((name, index) => `<button class="sf-choice" data-action="mm-vote-choice" data-value="${index}" aria-pressed="false">${escapeHtml(name)}</button>`).join('')}</div>
          <div class="sf-actions">${button('vote-confirm', 'Bestätigen und Stimme verbergen', false, true)}</div>`;
        break;
      case 'end': {
        const totals = game.names.map((_, index) => game.votes.filter(vote => vote === index).length);
        const maximum = Math.max(...totals);
        const leaders = totals.map((total, index) => total === maximum ? index : -1).filter(index => index !== -1);
        const caught = leaders.length === 1 && leaders[0] === game.murderer;
        content = `${heading('Fall abgeschlossen', caught ? 'Die Ermittler gewinnen.' : 'Der Mörder entkommt.', `${game.names[game.murderer]} war der Mörder. ${leaders.length > 1 ? 'Die Abstimmung endete unentschieden.' : `${game.names[leaders[0]]} erhielt die meisten Stimmen.`}`)}
          ${panel('Was geschah', `${game.names[game.murderer]} ermordete ${game.story.victim} in Verkleidung. Drei Aufzeichnungen hielten Abzeichen, Band und Einladung des Täters fest. Nur diese Kombination passt zu allen Merkmalen im Gästeregister.`)}
          ${evidence()}${roster()}<div class="sf-section-title">Die Stimmen</div><div class="sf-role-list">${game.names.map((name, index) => `<div><span>${escapeHtml(name)}</span><strong>${totals[index]}</strong></div>`).join('')}</div>
          <div class="sf-actions">${button('restart', 'Neuen Kriminalfall erstellen')}${button('exit', 'Zurück zu den Spielen', true)}</div>`;
        break;
      }
      default:
        throw new Error(`Unknown mystery phase: ${game.phase}`);
    }

    app.innerHTML = `<main class="app-shell"><div class="screen sf-screen theme-mystery">${topbar('KRIMINALFALL', 'mm-exit')}${content}</div></main>`;
    const spotlight = app.querySelector('#mm-spotlight');
    if (spotlight) spotlight.addEventListener('change', () => {
      app.querySelector('[data-action="mm-spotlight"]').disabled = spotlight.value === '';
    });
    if (game.phase === 'spotlight') {
      const clock = app.querySelector('.mm-clock');
      const update = () => {
        if (!clock.isConnected) return;
        const seconds = Math.max(0, Math.ceil((game.deadline - Date.now()) / 1000));
        clock.textContent = seconds ? `0:${String(seconds).padStart(2, '0')}` : 'Zeit abgelaufen';
        if (!seconds) finishTimer();
      };
      update();
      if (Date.now() < game.deadline) timer = setInterval(update, 250);
    }
  }

  function start(count, setting = '') {
    if (!Number.isInteger(count) || count < 4 || count > 10) throw new Error('Das Krimispiel erfordert 4 bis 10 Spieler.');
    finishTimer();
    clearTimeout(closeTimer);
    game = { phase: 'setup', count, names: Array(count).fill(''), setting, error: '', player: 0, clues: [], votes: [], selected: null };
    render();
  }

  async function generate() {
    game.setting = app.querySelector('#mm-setting').value.trim();
    if (!game.setting || game.setting.length > 80 || /[\u0000-\u001f\u007f]/.test(game.setting)) {
      game.error = 'Gib einen Schauplatz mit höchstens 80 Zeichen ein.';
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
      if (!response.ok) throw new Error(story.error || 'Der Kriminalfall konnte nicht erstellt werden.');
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
      const locations = ['abseits von den anderen Gästen', 'in der Nähe der Hauptgesellschaft', 'am anderen Ende des Schauplatzes', 'am Rand der Gesellschaft'];
      game.alibis = game.names.map(() => locations[Math.floor(Math.random() * locations.length)]);
      game.privateClues = game.names.map((_, player) => {
        const axis = player % traits.length;
        const actual = game.identifiers[game.murderer][axis];
        const excluded = (actual + 1 + Math.floor(Math.random() * 2)) % 3;
        return player === game.murderer
          ? `Du weißt, dass deine Verkleidung ${traits[axis].values[excluded]} nicht enthielt.`
          : `Dir ist aufgefallen, dass der verkleidete Täter ${traits[axis].values[excluded]} nicht hatte.`;
      });
      game.phase = 'intro';
      render();
    } catch (error) {
      if (request.signal.aborted) return;
      game.error = error instanceof SyntaxError ? 'Zum Erstellen des Kriminalfalls wird ein Vercel-Server benötigt. Bitte versuche es erneut.' : error instanceof TypeError ? 'Die Verbindung ist fehlgeschlagen. Prüfe deine Internetverbindung und versuche es erneut.' : error.message || 'Der Kriminalfall konnte nicht erstellt werden. Bitte versuche es erneut.';
      game.phase = 'setup';
      render();
    }
  }

  function handle(action, element) {
    if (action === 'mm-exit' || action === 'mm-cancel') {
      if (game.phase !== 'setup' && game.phase !== 'loading' && game.phase !== 'end' && !window.confirm('Kriminalfall beenden und zum Menü zurückkehren?')) return;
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
          error.textContent = 'Gib einen Namen mit höchstens 24 Zeichen ein.';
          input.focus();
          return;
        }
        if (game.names.some((existing, player) => player !== game.player && existing.toLowerCase() === name.toLowerCase())) {
          error.textContent = 'Dieser Name ist bereits vergeben. Wähle einen anderen.';
          input.focus();
          return;
        }
        game.names[game.player] = name;
        app.querySelector('.sf-role-content .player-pill').textContent = `Nur ${name}`;
        input.disabled = true;
        error.textContent = '';
        game.phase = 'role-reveal';
        setFlipVisibility(element, true, `Rollenkarte verbergen. Deine Rolle: ${game.player === game.murderer ? 'Mörder' : 'unschuldig'}.`);
        app.querySelector('.mm-dossier').hidden = false;
      } else if (game.phase === 'role-reveal') {
        game.phase = 'role-closing';
        app.querySelector('.mm-dossier').hidden = true;
        const card = app.querySelector('[data-action="mm-role-flip"]');
        setFlipVisibility(card, false, 'Karte wird geschlossen');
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
