const app = document.querySelector('#app');

const isWord = value => typeof value === 'string' && value.trim().length > 0;
const isWordList = value => Array.isArray(value) && value.length > 0 && value.every(isWord);
if (typeof categories === 'undefined' || typeof imposterWords === 'undefined' || typeof undercoverPairs === 'undefined' || typeof artistWords === 'undefined' || typeof charadesPrompts === 'undefined' || typeof mostLikelyPrompts === 'undefined' ||
    !categories || typeof categories !== 'object' || Array.isArray(categories) || Object.keys(categories).length === 0 ||
    !Object.entries(categories).every(([name, words]) => isWord(name) && isWordList(words)) ||
    !isWordList(imposterWords) || !isWordList(artistWords) || !isWordList(charadesPrompts) || !isWordList(mostLikelyPrompts) || !Array.isArray(undercoverPairs) || undercoverPairs.length === 0 ||
    !undercoverPairs.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(isWord) && pair[0] !== pair[1])) {
  const message = 'Die Spieldaten konnten nicht geladen werden. Prüfe, ob game-data.js gültige, nicht leere Wortlisten und Wortpaare enthält.';
  app.textContent = message;
  throw new Error(message);
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

const games = {
  spy: { title: 'Spion', role: 'Spion', rolePlural: 'Spione', countKey: 'spies', description: 'Alle bekommen dasselbe Wort – außer den Spionen.' },
  imposter: { title: 'Imposter', role: 'Hochstapler', rolePlural: 'Hochstapler', countKey: 'imposters', description: 'Alle bekommen ein Wort, nur die Hochstapler nicht. Gebt Hinweise mit einem Wort und entlarvt sie.' },
  undercover: { title: 'Undercover', role: 'Undercover', rolePlural: 'Undercover-Spieler', countKey: 'undercover', description: 'Alle bekommen ein Wort, doch manche ein anderes. Findet die Außenseiter.' },
  artist: { title: 'A Fake Artist goes to New York', role: 'Falscher Künstler', rolePlural: 'Falsche Künstler', countKey: 'fakeArtists', description: 'Zeichnet gemeinsam – Strich für Strich. Eine Person zeichnet, ohne das Wort zu kennen.' },
  charades: { title: 'Pantomime', description: 'Stellt abwechselnd einen geheimen Begriff dar, während die anderen raten.' },
  mostLikely: { title: 'Wer würde am ehesten …?', description: 'Lest reihum eine Frage vor. Dann zeigen alle auf die Person, auf die sie am besten zutrifft.' },
  secretFascists: { title: 'Secret Fascist', description: 'Bildet Regierungen, verabschiedet Gesetze und entlarvt die Faschisten. Für 5–10 Personen.' },
  dice: { title: 'Kniffel', description: 'Spielt Kniffel oder würfelt einfach frei.' }
};

const minPlayers = 3;
const maxPlayers = 12;
const settings = { players: 6, spies: 1, imposters: 1, undercover: 1, fakeArtists: 1, secretFascistsCount: null, drawingMode: 'paper', minutes: 5, category: Object.keys(categories)[0], diceMode: 'kniffel', kniffelPlayers: 2, diceCount: 5, diceThrows: 3 };
const customCategories = new Map();
let secretFascistsUI;
let mysteryUI;
const state = { screen: 'home', game: 'spy', roles: [], player: 0, dealPhase: 'ready', dealTimeout: null, finalHandoff: false, eliminated: [], selected: null, drawingTurn: 0, strokes: [], drawingObserver: null, artistRevealed: false, promptDeck: [], prompt: '', promptPhase: 'ready', endTime: 0, remaining: 0, timer: null, audio: null, audioError: false, finished: false };
const drawingColors = ['#d34836', '#2473b4', '#248356', '#9d4db1', '#dc8126', '#1d9898', '#c84477', '#5552aa', '#827021', '#873f2d', '#496e95', '#323434'];

function setPlayers(count) {
  settings.players = Math.max(minPlayers, Math.min(maxPlayers, count));
  Object.values(games).forEach(game => {
    if (game.countKey) settings[game.countKey] = Math.min(settings[game.countKey], settings.players - 1);
  });
  if (settings.secretFascistsCount !== null) {
    settings.secretFascistsCount = Math.min(settings.secretFascistsCount, Math.floor((settings.players - 1) / 2));
  }
}

function secretFascistsCount() {
  if (settings.secretFascistsCount !== null) return settings.secretFascistsCount;
  const defaultCount = settings.players <= 6 ? 2 : settings.players <= 8 ? 3 : 4;
  return Math.min(defaultCount, Math.floor((settings.players - 1) / 2));
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const artworkPaths = {
  star: '<path d="M50 8 L58 38 L88 22 L68 48 L96 55 L65 60 L78 88 L51 69 L38 94 L39 63 L10 70 L32 52 L9 39 L39 42 Z" fill="currentColor"/>',
  sparkle: '<path d="M50 6 C53 32 68 47 94 50 C68 53 53 68 50 94 C47 68 32 53 6 50 C32 47 47 32 50 6 Z" fill="currentColor"/>',
  undercover: '<circle cx="27" cy="50" r="21" fill="none" stroke="currentColor" stroke-width="2"/><path d="M27 29 A21 21 0 0 0 27 71 Z" fill="currentColor"/><g opacity=".7"><circle cx="73" cy="50" r="21" fill="none" stroke="currentColor" stroke-width="2"/><path d="M73 29 A21 21 0 0 1 73 71 Z" fill="currentColor"/></g>',
  artist: '<path d="M20 73 L28 53 L66 15 Q71 10 76 15 L85 24 Q90 29 85 34 L47 72 L27 80 Z" fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/><path d="M28 53 L47 72 M58 23 L77 42 M20 80 L27 80" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
  arrow: '<path d="M20 80 L78 22 M35 22 H78 V65" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'
};

function artwork(name) {
  return `<svg class="artwork artwork-${name}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${artworkPaths[name]}</svg>`;
}

function menuArtwork(game, subject) {
  return `<div class="card-art ${game}-art" aria-hidden="true">
    <div class="orbit"></div>
    <div class="art-subject">${subject}</div>
    <span class="spark one">${artwork('star')}</span>
    <span class="spark two">${artwork('star')}</span>
  </div>`;
}

function topbar(title, backAction) {
  return `<div class="topbar"><button class="icon-button" data-action="${backAction}" aria-label="Zurück"><span class="icon-arrow left" aria-hidden="true"></span></button><span class="topbar-title">${title}</span><span class="topbar-spacer"></span></div>`;
}

function numberWheel(kind, label, min, max, value) {
  return `<div class="player-wheel-frame">
    <div class="player-wheel" data-wheel="${kind}" role="spinbutton" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}">
      ${wheelItems(min, max)}
    </div>
  </div>`;
}

function wheelItems(min, max) {
  return Array.from({ length: max - min + 1 }, (_, index) => `<div class="player-wheel-item" data-wheel-value="${index + min}" aria-hidden="true">${index + min}</div>`).join('');
}

function playerWheel() {
  return numberWheel('players', 'Anzahl der Spieler', minPlayers, maxPlayers, settings.players);
}

function initNumberWheel(kind, min, max, getValue, setValue) {
  const wheel = app.querySelector(`[data-wheel="${kind}"]`);
  const itemHeight = wheel.querySelector('.player-wheel-item').offsetHeight;

  function showValue(value) {
    wheel.setAttribute('aria-valuenow', String(value));
    wheel.querySelectorAll('.player-wheel-item').forEach(item => item.classList.toggle('selected', Number(item.dataset.wheelValue) === value));
  }

  function updateWheel() {
    if (!wheel.isConnected) return;
    const value = Math.max(min, Math.min(max, min + Math.round(wheel.scrollTop / itemHeight)));
    if (value !== getValue()) setValue(value);
    showValue(getValue());
  }

  function scrollWheelTo(count) {
    const value = Math.max(min, Math.min(max, count));
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    wheel.scrollTo({ top: (value - min) * itemHeight, behavior });
  }

  function syncRange(newMax) {
    max = newMax;
    wheel.setAttribute('aria-valuemax', String(max));
    wheel.innerHTML = wheelItems(min, max);
    wheel.scrollTop = (getValue() - min) * itemHeight;
    showValue(getValue());
  }

  wheel.scrollTop = (getValue() - min) * itemHeight;
  showValue(getValue());
  wheel.addEventListener('scroll', updateWheel, { passive: true });
  wheel.addEventListener('click', event => {
    const item = event.target.closest('[data-wheel-value]');
    if (item) scrollWheelTo(Number(item.dataset.wheelValue));
  });
  wheel.addEventListener('keydown', event => {
    let value;
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') value = getValue() + 1;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') value = getValue() - 1;
    else if (event.key === 'Home') value = min;
    else if (event.key === 'End') value = max;
    else return;
    event.preventDefault();
    wheel.scrollTop = (Math.max(min, Math.min(max, value)) - min) * itemHeight;
    updateWheel();
  });
  return { syncRange };
}

function initPlayerWheel(onChange = () => {}) {
  initNumberWheel('players', minPlayers, maxPlayers, () => settings.players, value => {
    setPlayers(value);
    onChange();
  });
}

function home() {
  stopDrawingObserver();
  state.screen = 'home';
  app.innerHTML = `<main class="app-shell"><div class="screen home">
    <header class="home-header">
      <div class="brand">Lauras Spiele</div>
      <div class="home-players">
        <div class="home-players-label"><span>Spieler</span></div>
        ${playerWheel()}
      </div>
    </header>
    <div class="home-stage">
    <div class="section-heading"><h2>Such dir ein Spiel aus</h2><span>01 / 09</span></div>
    <div class="carousel" aria-label="Spiele">
      <button class="game-card spy-card" data-action="setup" data-game="spy" aria-label="Spion spielen">
        <div class="card-top"><span class="card-label">Der Partyklassiker</span></div>
        ${menuArtwork('spy', '<div class="eye"></div>')}
        <div class="card-bottom"><div><h3>${games.spy.title}</h3><p>Tarn dich und finde den Außenseiter.</p></div></div>
      </button>
      <button class="game-card imposter-card" data-action="setup" data-game="imposter" aria-label="Imposter spielen">
        <div class="card-top"><span class="card-label">Das Wortspiel</span></div>
        ${menuArtwork('imposter', '<span class="imposter-mark">?</span>')}
        <div class="card-bottom"><div><h3>${games.imposter.title}</h3><p>Ein bisschen Täuschung wirkt Wunder.</p></div></div>
      </button>
      <button class="game-card undercover-card" data-action="setup" data-game="undercover" aria-label="Undercover spielen">
        <div class="card-top"><span class="card-label">Jede Geschichte hat zwei Seiten</span></div>
        ${menuArtwork('undercover', artwork('undercover'))}
        <div class="card-bottom"><div><h3>Undercover</h3><p>Gleich, gleich – und doch anders.</p></div></div>
      </button>
      <button class="game-card artist-card" data-action="setup" data-game="artist" aria-label="A Fake Artist goes to New York spielen">
        <div class="card-top"><span class="card-label">Das Zeichenspiel</span></div>
        ${menuArtwork('artist', artwork('artist'))}
        <div class="card-bottom"><div><h3>${games.artist.title}</h3></div></div>
      </button>
      <button class="game-card charades-card" data-action="setup" data-game="charades" aria-label="Pantomime spielen">
        <div class="card-top"><span class="card-label">Taten sagen mehr als Worte</span></div>
        ${menuArtwork('charades', artwork('sparkle'))}
        <div class="card-bottom"><div><h3>Pantomime</h3><p>Stell es dar. Nicht sprechen.</p></div></div>
      </button>
      <button class="game-card most-likely-card" data-action="setup" data-game="mostLikely" aria-label="Wer würde am ehesten spielen">
        <div class="card-top"><span class="card-label">Mit dem Finger zeigen</span></div>
        ${menuArtwork('most-likely', artwork('arrow'))}
        <div class="card-bottom"><div><h3>Wer würde am ehesten …?</h3><p>Wir kennen doch alle so jemanden.</p></div></div>
      </button>
      <button class="game-card secret-fascists-card" data-action="setup" data-game="secretFascists" aria-label="Secret Fascist spielen">
        <div class="card-top"><span class="card-label">Vertrauen steht zur Wahl</span></div>
        ${menuArtwork('secret-fascists', '<div class="ballot-mark"><span></span></div>')}
        <div class="card-bottom"><div><h3>${games.secretFascists.title}</h3><p>Wähle mit Bedacht. Trau niemandem.</p></div></div>
      </button>
      <button class="game-card dice-card" data-action="setup" data-game="dice" aria-label="Kniffel spielen">
        <div class="card-top"><span class="card-label">Würfel dein Glück</span></div>
        ${menuArtwork('dice', '<div class="dice-menu-art"><span></span><span></span><span></span><span></span><span></span></div>')}
        <div class="card-bottom"><div><h3>Kniffel</h3><p>Spielt Kniffel oder würfelt frei.</p></div></div>
      </button>
    </div>
    <div class="carousel-meta"><div class="dots" aria-hidden="true">${Object.keys(games).map((_, index) => `<span class="dot ${index === 0 ? 'active' : ''}"></span>`).join('')}</div><span>Wischen zum Entdecken &nbsp; <span class="icon-arrow" aria-hidden="true"></span></span></div>
    </div>
    <footer class="home-dedication">Für Laura zu Weihnachten 2026</footer>
  </div></main>`;
  const carousel = app.querySelector('.carousel');
  initPlayerWheel();
  const dots = app.querySelectorAll('.dot');
  const position = app.querySelector('.section-heading span');
  const originals = [...carousel.querySelectorAll('.game-card')];
  function copyCards() {
    return originals.map(card => {
      const copy = card.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.tabIndex = -1;
      return copy;
    });
  }
  const previous = copyCards();
  const next = copyCards();
  carousel.prepend(...previous);
  carousel.append(...next);
  const cards = [...carousel.querySelectorAll('.game-card')];

  function centerOf(card) {
    return card.getBoundingClientRect().left + card.offsetWidth / 2;
  }

  function nearestCard() {
    const center = carousel.getBoundingClientRect().left + carousel.clientWidth / 2;
    return cards.reduce((closest, card, i) => Math.abs(centerOf(card) - center) < Math.abs(centerOf(cards[closest]) - center) ? i : closest, 0);
  }

  function jumpBy(distance) {
    carousel.style.scrollSnapType = 'none';
    carousel.scrollLeft += distance;
    requestAnimationFrame(() => { carousel.style.scrollSnapType = ''; });
  }

  jumpBy(centerOf(originals[0]) - (carousel.getBoundingClientRect().left + carousel.clientWidth / 2));
  carousel.addEventListener('scroll', () => {
    const center = carousel.getBoundingClientRect().left + carousel.clientWidth / 2;
    if (center <= centerOf(previous[previous.length - 1]) + 1) {
      jumpBy(centerOf(originals[0]) - centerOf(previous[0]));
    } else if (center >= centerOf(next[0]) - 1) {
      jumpBy(centerOf(originals[0]) - centerOf(next[0]));
    }
    const index = nearestCard() % originals.length;
    dots.forEach((dot, i) => dot.classList.toggle('active', i === index));
    position.textContent = `${String(index + 1).padStart(2, '0')} / ${String(originals.length).padStart(2, '0')}`;
  }, { passive: true });
}

function setup() {
  stopDrawingObserver();
  state.screen = 'setup';
  const game = games[state.game];
  const count = settings[game.countKey];
  const validPlayerCount = state.game === 'secretFascists' ? settings.players >= 5 && settings.players <= 10 :
    state.game === 'mystery' ? settings.players >= 4 && settings.players <= 10 : true;
  const invalidMessage = state.game === 'mystery' ? 'Für das Krimispiel braucht ihr 4–10 Spieler.' : 'Für Secret Fascist braucht ihr 5–10 Spieler.';
  const fascists = secretFascistsCount();
  app.innerHTML = `<main class="app-shell"><div class="screen theme-${state.game}">
    ${topbar(game.title.toUpperCase(), 'home')}
    <header class="page-heading"><div class="overline"></div><h1>Alles vorbereiten.</h1><p>${game.description}</p></header>
    <div class="settings">
      ${state.game !== 'dice' ? `<div class="setting-row"><div><span class="setting-name">Spieler</span><span class="setting-caption">Rund ums Handy</span></div>${playerWheel()}</div>` : ''}
      ${state.game === 'dice' ? `<div class="option-section"><span class="setting-name">Spielmodus</span><div class="options">${[['kniffel', 'Kniffel'], ['free', 'Frei würfeln']].map(([value, name]) => `<button class="option ${settings.diceMode === value ? 'selected' : ''}" data-action="dice-mode" data-value="${value}" aria-pressed="${settings.diceMode === value}">${name}</button>`).join('')}</div></div>
      ${settings.diceMode === 'kniffel' ? `<div class="setting-row"><div><span class="setting-name">Spieler</span><span class="setting-caption">Reihum spielen</span></div>${numberWheel('kniffel-players', 'Anzahl der Kniffel-Spieler', 1, 12, settings.kniffelPlayers)}</div>` : `<div class="setting-row"><div><span class="setting-name">Würfel</span><span class="setting-caption">Anzahl der Würfel</span></div>${numberWheel('dice-count', 'Anzahl der Würfel', 1, 12, settings.diceCount)}</div>
      <div class="setting-row"><div><span class="setting-name">Würfe</span><span class="setting-caption">Der erste Wurf zählt mit</span></div>${numberWheel('dice-throws', 'Anzahl der Würfe inklusive des ersten', 1, 10, settings.diceThrows)}</div>`}` : ''}
      ${game.countKey && state.game !== 'artist' ? `<div class="setting-row"><div><span class="setting-name">${game.rolePlural}</span><span class="setting-caption">Lasst sie rätseln</span></div>${numberWheel('roles', `Anzahl: ${game.rolePlural.toLowerCase()}`, 1, settings.players - 1, count)}</div>` : ''}
      ${state.game === 'secretFascists' ? `<div class="setting-row"><div><span class="setting-name">Faschisten</span><span class="setting-caption">Der Anführer zählt mit</span></div>${numberWheel('roles', 'Anzahl der Faschisten einschließlich des Anführers', 1, Math.floor((settings.players - 1) / 2), fascists)}</div>` : ''}
      ${state.game === 'spy' ? `
      <div class="option-section"><span class="setting-name">Spieldauer</span><div class="options">${[3, 5, 10, 15].map(n => `<button class="option ${settings.minutes === n ? 'selected' : ''}" data-action="minutes" data-value="${n}" aria-pressed="${settings.minutes === n}">${n} Min.</button>`).join('')}</div></div>
      <div class="option-section"><span class="setting-name">Kategorie</span><div class="options">${[...Object.keys(categories), ...customCategories.keys()].map(name => `<button class="option ${settings.category === name ? 'selected' : ''}" data-action="category" data-value="${escapeHtml(name)}" aria-pressed="${settings.category === name}">${escapeHtml(name)}</button>`).join('')}<button class="option category-add" data-action="add-category" aria-label="Kategorie hinzufügen">+</button></div></div>` : ''}
      ${state.game === 'artist' ? `<div class="option-section"><span class="setting-name">Zeichnen auf</span><div class="options">${[['paper', 'Papier'], ['phone', 'Handy']].map(([value, name]) => `<button class="option ${settings.drawingMode === value ? 'selected' : ''}" data-action="drawing-mode" data-value="${value}" aria-pressed="${settings.drawingMode === value}">${name}</button>`).join('')}</div></div>` : ''}
      ${state.game === 'mystery' ? `<div class="sf-setup-note">Wählt einen Schauplatz. Als Nächstes gebt ihr eure Namen ein. Die App verwaltet Lösung und Beweise.</div>` : ''}
      ${state.game === 'secretFascists' ? `<div class="sf-setup-note">Wählt 5–10 Spieler und legt eine Reihenfolge im Uhrzeigersinn fest. Der Anführer gehört zum faschistischen Team. Die Liberalen gewinnen mit fünf liberalen Gesetzen oder wenn sie den Anführer ausschalten. Die Faschisten gewinnen mit sechs faschistischen Gesetzen oder wenn der Anführer nach drei faschistischen Gesetzen zum Kanzler gewählt wird.</div>
      <details class="sf-rules"><summary>Spielregeln</summary><p>Gebt das Handy herum, damit jeder seine Rolle geheim ansehen kann. Die Faschisten kennen den Anführer und einander; bei 5–6 Spielern kennt der Anführer seinen Verbündeten.</p><p>Der Präsident nominiert einen wählbaren Kanzler. Alle noch aktiven Spieler stimmen gleichzeitig ab. Gebt die Anzahl der Ja-Stimmen ein. Nach drei abgelehnten Regierungen wird automatisch das oberste Gesetz verabschiedet und die Amtszeitbeschränkung zurückgesetzt.</p><p>Der gewählte Präsident wirft geheim eines von drei Gesetzen ab. Der Kanzler verabschiedet geheim eines der beiden übrigen Gesetze. Das Handy zeigt das Ergebnis an und führt durch mögliche Aktionen des Präsidenten. Bei fünf faschistischen Gesetzen kann der Kanzler ein Veto beantragen.</p></details>` : ''}
    </div>
    <div class="settings-action"><button class="primary-button" data-action="start" ${validPlayerCount ? '' : 'disabled'}>${state.game === 'dice' ? 'Würfeln' : 'Los geht’s'} <span class="icon-arrow diagonal" aria-hidden="true"></span></button><p class="helper">${state.game === 'dice' ? settings.diceMode === 'kniffel' ? 'Fünf Würfel, bis zu drei Würfe pro Zug.' : 'Beim ersten Wurf werden alle Würfel geworfen.' : validPlayerCount ? 'Als Nächstes gebt ihr das Handy reihum weiter.' : invalidMessage}</p></div>
  </div></main>`;
  if (state.game === 'dice') {
    if (settings.diceMode === 'kniffel') {
      initNumberWheel('kniffel-players', 1, 12, () => settings.kniffelPlayers, value => { settings.kniffelPlayers = value; });
    } else {
      initNumberWheel('dice-count', 1, 12, () => settings.diceCount, value => { settings.diceCount = value; });
      initNumberWheel('dice-throws', 1, 10, () => settings.diceThrows, value => { settings.diceThrows = value; });
    }
    return;
  }
  let roleWheel;
  if (game.countKey && state.game !== 'artist') {
    roleWheel = initNumberWheel('roles', 1, settings.players - 1, () => settings[game.countKey], value => { settings[game.countKey] = value; });
  } else if (state.game === 'secretFascists') {
    roleWheel = initNumberWheel('roles', 1, Math.floor((settings.players - 1) / 2), secretFascistsCount, value => { settings.secretFascistsCount = value; });
  }
  initPlayerWheel(() => {
    if (roleWheel) roleWheel.syncRange(state.game === 'secretFascists' ? Math.floor((settings.players - 1) / 2) : settings.players - 1);
    if (state.game === 'secretFascists' || state.game === 'mystery') {
      const valid = settings.players >= (state.game === 'mystery' ? 4 : 5) && settings.players <= 10;
      app.querySelector('[data-action="start"]').disabled = !valid;
      app.querySelector('.settings-action .helper').textContent = valid ? 'Als Nächstes gebt ihr das Handy reihum weiter.' : invalidMessage;
    }
  });
}

function addCategory() {
  const dialog = document.createElement('dialog');
  dialog.className = 'category-dialog';
  dialog.setAttribute('aria-labelledby', 'category-dialog-title');
  dialog.innerHTML = `<form class="category-form">
    <h2 id="category-dialog-title">Mach es zu deinem Spiel.</h2>
    <p>Gib eine Kategorie ein. Wir erstellen bis zu 50 Begriffe für dein Spiel.</p>
    <label for="category-name">Name der Kategorie</label>
    <input id="category-name" name="category" maxlength="80" required autocomplete="off" placeholder="z. B. Musikinstrumente">
    <p class="category-status" role="status" aria-live="polite"></p>
    <button class="primary-button" type="submit">Kategorie erstellen</button>
    <button class="category-cancel" type="button">Abbrechen</button>
  </form>`;
  app.appendChild(dialog);
  const form = dialog.querySelector('form');
  const input = dialog.querySelector('input');
  const status = dialog.querySelector('.category-status');
  const submit = dialog.querySelector('[type="submit"]');
  let controller;
  dialog.addEventListener('close', () => {
    if (controller) controller.abort();
    dialog.remove();
  });
  dialog.querySelector('.category-cancel').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const name = input.value.trim();
    if (!name || /[\u0000-\u001f\u007f]/.test(name)) {
      status.textContent = 'Gib einen gültigen Kategorienamen ein.';
      return;
    }
    if ([...Object.keys(categories), ...customCategories.keys()].some(existing => existing.toLowerCase() === name.toLowerCase())) {
      status.textContent = 'Diese Kategorie gibt es bereits.';
      return;
    }
    controller = new AbortController();
    submit.disabled = true;
    input.disabled = true;
    status.textContent = 'Kategorie wird erstellt …';
    try {
      const response = await fetch('/api/generate-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: name }),
        signal: controller.signal
      });
      const result = await response.json();
      if (!dialog.open) return;
      if (!response.ok) throw new Error(result.error || 'Diese Kategorie konnte nicht erstellt werden. Bitte versuche es erneut.');
      if (!isWordList(result.words) || result.words.length > 50) throw new Error('Die Kategorienliste ist ungültig. Bitte versuche es erneut.');
      customCategories.set(name, result.words);
      settings.category = name;
      dialog.close();
      setup();
    } catch (error) {
      if (controller.signal.aborted || !dialog.open) return;
      status.textContent = error instanceof SyntaxError ? 'Zum Erstellen einer Kategorie wird ein Vercel-Server benötigt. Bitte versuche es erneut.' : error instanceof TypeError ? 'Die Verbindung ist fehlgeschlagen. Prüfe deine Internetverbindung und versuche es erneut.' : error.message || 'Diese Kategorie konnte nicht erstellt werden. Bitte versuche es erneut.';
      submit.disabled = false;
      input.disabled = false;
    }
  });
  dialog.showModal();
  input.focus();
}

let diceGame;
let diceRollTimer;
let diceFrameTimer;

const dicePips = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

function diceFace(value) {
  return `<span class="dice-pips" aria-hidden="true">${Array.from({ length: 9 }, (_, index) => `<span class="dice-pip ${dicePips[value].includes(index) ? 'visible' : ''}"></span>`).join('')}</span>`;
}

function clearDiceTimers() {
  clearTimeout(diceRollTimer);
  clearInterval(diceFrameTimer);
}

function diePositionStyle(position) {
  return `left: calc(${position.x} * (100% - var(--die-size))); top: calc(${position.y} * (100% - var(--die-size))); --rot: ${position.rotation}deg`;
}

// Scatters the given dice over the table without overlapping the others, then applies the new positions to the DOM.
function placeDice(indices) {
  const table = app.querySelector('.dice-table');
  if (!table) return;
  const width = table.clientWidth;
  const height = table.clientHeight;
  const size = Math.round(Math.min(130, Math.max(52, Math.sqrt(width * height * 0.26 / diceGame.values.length)), width * 0.45, height * 0.45));
  diceGame.size = size;
  table.style.setProperty('--die-size', `${size}px`);
  const freeWidth = Math.max(1, width - size);
  const freeHeight = Math.max(1, height - size);
  const minDistance = size * 1.2;
  const placed = diceGame.positions.filter((_, index) => !indices.includes(index));
  const distance = (a, b) => Math.hypot((a.x - b.x) * freeWidth, (a.y - b.y) * freeHeight);
  indices.forEach(index => {
    let best;
    let bestGap = -1;
    for (let attempt = 0; attempt < 250 && bestGap < minDistance; attempt++) {
      const candidate = { x: Math.random(), y: Math.random() };
      const gap = placed.reduce((smallest, other) => Math.min(smallest, distance(candidate, other)), Infinity);
      if (gap > bestGap) { best = candidate; bestGap = gap; }
    }
    const previous = diceGame.positions[index];
    const direction = Math.random() < 0.5 ? -1 : 1;
    best.rotation = Math.round(previous.rotation / 360) * 360 + direction * 360 + (Math.random() - 0.5) * 40;
    diceGame.positions[index] = best;
    placed.push(best);
    const die = table.querySelector(`[data-value="${index}"]`);
    if (die) die.style.cssText = diePositionStyle(best);
  });
}

function drawDice() {
  const isKniffel = diceGame.mode === 'kniffel';
  const throws = isKniffel ? 3 : settings.diceThrows;
  const remaining = throws - diceGame.throwsUsed;
  const canSelect = !diceGame.rolling && remaining > 0;
  const instruction = diceGame.rolling ? 'Die Würfel rollen …' : remaining ? 'Tippe die Würfel an, die du erneut werfen möchtest.' : 'Alle Würfe sind aufgebraucht.';
  app.innerHTML = `<main class="app-shell"><div class="screen dice-screen theme-dice">
    ${topbar(isKniffel ? 'KNIFFEL' : 'FREI WÜRFELN', 'dice-settings')}
    <header class="page-heading"><div class="overline">${isKniffel ? `Runde ${diceGame.kniffel.game.round} · ` : ''}Wurf ${diceGame.throwsUsed} von ${throws}</div><h1>${isKniffel ? `Spieler ${diceGame.kniffel.game.player + 1} ist dran.` : 'Los geht’s.'}</h1><p>${instruction}</p></header>
    <div class="dice-table" style="--die-size: ${diceGame.size}px">${diceGame.values.map((value, index) => {
      const selected = diceGame.selected.has(index);
      return `<button class="die ${selected ? 'selected' : ''}" style="${diePositionStyle(diceGame.positions[index])}" data-action="dice-select" data-value="${index}" aria-label="Würfel ${index + 1}: ${value}" aria-pressed="${selected}" ${canSelect ? '' : 'disabled'}>${diceFace(value)}</button>`;
    }).join('')}</div>
    <p class="dice-status" role="status">${remaining} ${remaining === 1 ? 'Wurf' : 'Würfe'} übrig</p>
    <div class="dice-actions">
      ${remaining ? `<button class="primary-button" data-action="dice-roll" ${diceGame.rolling || !diceGame.selected.size ? 'disabled' : ''}>Ausgewählte erneut werfen <span class="icon-arrow diagonal" aria-hidden="true"></span></button>` : ''}
      ${isKniffel ? `<button class="${remaining ? 'secondary-button' : 'primary-button'}" data-action="kniffel-sheet" ${diceGame.rolling ? 'disabled' : ''}>Ergebnis eintragen</button>` : `<button class="${remaining ? 'secondary-button' : 'primary-button'}" data-action="dice-new" ${diceGame.rolling ? 'disabled' : ''}>Neue Runde</button>`}
    </div>
  </div></main>`;
}

function drawKniffelSheet() {
  state.screen = 'kniffel-sheet';
  const engine = diceGame.kniffel;
  const game = engine.game;
  const current = game.player;
  const canScore = !diceGame.scored && !game.complete;
  const totalsRow = (label, key) => `<tr class="kniffel-total"><th scope="row">${label}</th>${game.scores.map((_, player) => `<td>${engine.totals(player)[key]}</td>`).join('')}</tr>`;
  const categoryRow = category => `<tr><th scope="row">${category.label}</th>${game.scores.map((scores, player) => {
    const score = scores[category.key];
    if (score !== null) return `<td>${score}</td>`;
    if (canScore && player === current) {
      const points = kniffelScore(category.key, diceGame.values);
      return `<td><button class="kniffel-score" data-action="kniffel-score" data-value="${category.key}" aria-label="${category.label}: ${points} Punkte eintragen">${points}</button></td>`;
    }
    return '<td>–</td>';
  }).join('')}</tr>`;
  const upper = kniffelCategories.filter(category => category.number).map(categoryRow).join('');
  const lower = kniffelCategories.filter(category => !category.number).map(categoryRow).join('');
  let title = canScore ? `Spieler ${current + 1}: Feld wählen.` : `Spieler ${diceGame.lastPlayer + 1}: Ergebnis eingetragen.`;
  if (game.complete) {
    const scores = game.scores.map((_, player) => engine.totals(player).total);
    const high = Math.max(...scores);
    const winners = scores.map((score, player) => score === high ? `Spieler ${player + 1}` : null).filter(Boolean);
    title = winners.length === 1 ? `${winners[0]} gewinnt!` : `Gleichstand: ${winners.join(', ')}.`;
  }
  app.innerHTML = `<main class="app-shell"><div class="screen theme-dice">
    ${topbar('KNIFFEL', canScore ? 'kniffel-back' : 'dice-settings')}
    <header class="page-heading"><div class="overline">${game.complete ? 'Spiel beendet' : `Runde ${diceGame.scored && current === 0 ? game.round - 1 : game.round} von 13`}</div><h1>${title}</h1><p>${canScore ? 'Tippe auf ein freies Feld. Die vorgeschlagenen Punkte werden eingetragen; eine 0 streicht das Feld.' : game.complete ? 'Alle Felder sind ausgefüllt.' : 'Das Ergebnis ist eingetragen. Gebt das Handy weiter.'}</p>${game.playerCount > 2 ? '<p>Wische auf dem Punkteblock seitlich, um weitere Spieler zu sehen.</p>' : ''}</header>
    <div class="kniffel-sheet-wrap" role="region" aria-label="Punkteblock" tabindex="0">
      <table class="kniffel-sheet"><thead><tr><th scope="col">Kategorie</th>${game.scores.map((_, player) => `<th scope="col">Spieler ${player + 1}</th>`).join('')}</tr></thead><tbody>
      ${upper}${totalsRow('Summe oben', 'upper')}${totalsRow('Bonus ab 63', 'bonus')}${lower}${totalsRow('Summe unten', 'lower')}${totalsRow('Gesamt', 'total')}
      </tbody></table>
    </div>
    <div class="settings-action">${canScore ? '<button class="secondary-button" data-action="kniffel-back">Zurück zum Wurf</button>' : game.complete ? '<button class="primary-button" data-action="dice-settings">Zurück zur Auswahl</button>' : `<button class="primary-button" data-action="kniffel-next">Weiter zu Spieler ${current + 1}</button>`}</div>
  </div></main>`;
  const sheet = app.querySelector('.kniffel-sheet-wrap');
  const playerHeader = sheet.querySelectorAll('thead th')[1 + (canScore ? current : diceGame.lastPlayer)];
  sheet.scrollLeft += Math.max(0, playerHeader.getBoundingClientRect().right - sheet.getBoundingClientRect().right);
}

function rollDice(indices) {
  const throws = diceGame.mode === 'kniffel' ? 3 : settings.diceThrows;
  if (diceGame.rolling || diceGame.throwsUsed >= throws || !indices.length) return;
  diceGame.rolling = true;
  diceGame.rollingIndices = indices;
  diceGame.throwsUsed++;
  indices.forEach(index => { diceGame.values[index] = Math.floor(Math.random() * 6) + 1; });
  diceGame.selected.clear();
  drawDice();
  placeDice([]);
  app.querySelector('.dice-table').offsetWidth;
  placeDice(indices);

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    diceGame.rolling = false;
    drawDice();
    return;
  }
  diceFrameTimer = setInterval(() => {
    indices.forEach(index => {
      const die = app.querySelector(`[data-action="dice-select"][data-value="${index}"]`);
      if (die) die.innerHTML = diceFace(Math.floor(Math.random() * 6) + 1);
    });
  }, 90);
  diceRollTimer = setTimeout(() => {
    clearDiceTimers();
    diceGame.rolling = false;
    drawDice();
  }, 750);
}

function startDice() {
  clearDiceTimers();
  const mode = settings.diceMode;
  diceGame = { mode, kniffel: mode === 'kniffel' ? createKniffel(settings.kniffelPlayers) : null };
  startDiceTurn();
}

function startDiceTurn() {
  state.screen = 'dice';
  const count = diceGame.mode === 'kniffel' ? 5 : settings.diceCount;
  Object.assign(diceGame, { values: Array(count).fill(1), selected: new Set(), throwsUsed: 0, rolling: false, rollingIndices: [], size: 80, scored: false, positions: Array.from({ length: count }, () => ({ x: 0.5, y: 0.5, rotation: 0 })) });
  rollDice(diceGame.values.map((_, index) => index));
}

function startGame() {
  if (state.game === 'dice') {
    startDice();
    return;
  }
  if (state.game === 'mystery') {
    if (settings.players < 4 || settings.players > 10) throw new Error('Für das Krimispiel braucht ihr 4 bis 10 Spieler.');
    state.screen = 'mystery';
    mysteryUI = createMysteryUI({ app, topbar, flipCard, setFlipVisibility, escapeHtml, home: () => { mysteryUI = null; home(); } });
    mysteryUI.start(settings.players);
    return;
  }
  if (state.game === 'secretFascists') {
    if (settings.players < 5 || settings.players > 10) throw new Error('Für Secret Fascist braucht ihr 5 bis 10 Spieler.');
    state.screen = 'secret-fascists';
    secretFascistsUI = createSecretFascistsUI({ app, topbar, flipCard, setFlipVisibility, escapeHtml, home: () => { secretFascistsUI = null; home(); } });
    secretFascistsUI.start(settings.players, secretFascistsCount());
    return;
  }
  if (state.game === 'charades' || state.game === 'mostLikely') {
    state.player = 0;
    state.promptDeck = [];
    state.prompt = '';
    nextPrompt(false);
    return;
  }
  let word;
  let oddWord = null;
  if (state.game === 'spy') word = randomItem(customCategories.get(settings.category) || categories[settings.category]);
  else if (state.game === 'imposter') word = randomItem(imposterWords);
  else if (state.game === 'artist') word = randomItem(artistWords);
  else {
    const pair = randomItem(undercoverPairs);
    const side = Math.floor(Math.random() * 2);
    word = pair[side];
    oddWord = pair[1 - side];
  }
  const count = settings[games[state.game].countKey];
  state.roles = Array.from({ length: settings.players }, (_, i) => ({ odd: i < count, word: i < count ? oddWord : word }));
  for (let i = state.roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.roles[i], state.roles[j]] = [state.roles[j], state.roles[i]];
  }
  state.player = 0;
  state.dealPhase = 'ready';
  state.finalHandoff = false;
  state.eliminated = [];
  state.selected = null;
  state.drawingTurn = 0;
  state.strokes = [];
  state.artistRevealed = false;
  deal();
}

function nextPrompt(advancePlayer = true) {
  if (advancePlayer) state.player = (state.player + 1) % settings.players;
  if (!state.promptDeck.length) {
    state.promptDeck = shuffle(state.game === 'charades' ? charadesPrompts : mostLikelyPrompts);
    if (state.promptDeck.length > 1 && state.promptDeck[state.promptDeck.length - 1] === state.prompt) {
      [state.promptDeck[0], state.promptDeck[state.promptDeck.length - 1]] = [state.promptDeck[state.promptDeck.length - 1], state.promptDeck[0]];
    }
  }
  state.prompt = state.promptDeck.pop();
  state.promptPhase = 'ready';
  promptScreen();
}

function gameLogo() {
  const logos = {
    spy: '<span class="mini-eye"></span>',
    imposter: '<span class="mini-question">?</span>',
    undercover: artwork('undercover'),
    artist: artwork('artist'),
    charades: artwork('sparkle'),
    mostLikely: artwork('arrow'),
    secretFascists: artwork('sparkle'),
    mystery: '<span class="mini-question">?</span>'
  };
  return logos[state.game];
}

function flipCard({ action, label, text, hint, frontTitle = 'Tippen zum Aufdecken', frontHint = 'Nur für dich', disabled = false, revealed = false, extraClass = '' }) {
  const logo = gameLogo();
  return `<div class="flip-wrap ${extraClass}"><button class="flip-card ${revealed ? 'flipped' : ''}" data-action="${action}" aria-label="${revealed ? 'Karte verbergen' : 'Karte aufdecken'}" aria-pressed="${revealed}" ${disabled ? 'disabled' : ''}>
    <span class="flip-inner">
    <span class="face face-front" aria-hidden="${revealed}"><span class="deal-logo" aria-hidden="true">${logo}</span><strong>${escapeHtml(frontTitle)}</strong><small>${escapeHtml(frontHint)}</small></span>
    <span class="face face-back" aria-hidden="${!revealed}"><span class="deal-logo" aria-hidden="true">${logo}</span><span class="overline">${escapeHtml(label)}</span><strong>${escapeHtml(text)}</strong><small>${escapeHtml(hint)}</small></span>
    </span>
  </button></div>`;
}

function setFlipVisibility(card, revealed, label) {
  card.classList.toggle('flipped', revealed);
  card.setAttribute('aria-label', label);
  card.setAttribute('aria-pressed', String(revealed));
  card.querySelector('.face-front').setAttribute('aria-hidden', String(revealed));
  card.querySelector('.face-back').setAttribute('aria-hidden', String(!revealed));
}

function promptText() {
  return state.game === 'charades' ? state.prompt : `Wer würde am ehesten ${state.prompt}?`;
}

function promptScreen() {
  state.screen = 'prompt';
  const isCharades = state.game === 'charades';
  const ready = state.promptPhase === 'ready';
  const acting = state.promptPhase === 'acting';
  const title = ready ? 'Gib das Handy weiter.' : acting ? 'Stell es dar.' : isCharades ? 'Dein geheimer Begriff.' : 'Lies es laut vor.';
  const instructions = ready ? `Gib das Handy an Spieler ${state.player + 1}.` : acting ? 'Alle anderen raten, was dargestellt wird. Nicht sprechen!' : isCharades ? 'Nur du darfst das sehen. Tippe auf die Karte, um sie zu verbergen.' : 'Alle zeigen auf die Person, auf die es am besten zutrifft.';
  app.innerHTML = `<main class="app-shell"><div class="screen timer-screen theme-${state.game}">
    ${topbar(games[state.game].title.toUpperCase(), 'home')}
    <div class="timer-content">
      <div class="player-pill">Spieler ${state.player + 1} von ${settings.players}</div>
      <h1>${title}</h1><p>${instructions}</p>
      ${flipCard({ action: 'prompt-flip', label: isCharades ? 'Dein Begriff' : 'Wer würde am ehesten …?', text: acting ? '' : promptText(), hint: isCharades ? 'Tippen zum Verbergen' : 'Lies die Frage laut vor', frontTitle: acting ? 'Du bist dran' : 'Tippen zum Aufdecken', frontHint: acting ? 'Nicht sprechen!' : isCharades ? 'Nur für dich' : 'Gib das Handy weiter', disabled: acting, extraClass: 'prompt-flip' })}
    </div>
    <div class="timer-action"><button class="primary-button" data-action="prompt-next" ${ready || (isCharades && !acting) ? 'hidden' : ''}>Nächster Spieler <span class="icon-arrow" aria-hidden="true"></span></button><button class="secondary-button" data-action="home">Spiel beenden</button></div>
  </div></main>`;
}

function flipPrompt() {
  const card = app.querySelector('.flip-card');
  if (state.promptPhase === 'ready') {
    const isCharades = state.game === 'charades';
    state.promptPhase = 'revealed';
    setFlipVisibility(card, true, `${isCharades ? 'Begriff verbergen' : 'Frage'}: ${promptText()}`);
    app.querySelector('.timer-content h1').textContent = isCharades ? 'Dein geheimer Begriff.' : 'Lies es laut vor.';
    app.querySelector('.timer-content > p').textContent = isCharades ? 'Nur du darfst das sehen. Tippe auf die Karte, um sie zu verbergen.' : 'Alle zeigen auf die Person, auf die es am besten zutrifft.';
    if (!isCharades) {
      card.disabled = true;
      app.querySelector('[data-action="prompt-next"]').hidden = false;
    }
  } else if (state.game === 'charades' && state.promptPhase === 'revealed') {
    state.promptPhase = 'closing';
    setFlipVisibility(card, false, 'Begriff verborgen');
    card.disabled = true;
    state.dealTimeout = setTimeout(() => {
      state.promptPhase = 'acting';
      promptScreen();
    }, 600);
  }
}

function deal() {
  state.screen = 'deal';
  const role = state.roles[state.player];
  const passing = state.dealPhase === 'passing';
  const revealed = state.dealPhase === 'revealed';
  const secretRole = role.word === null;
  const label = secretRole ? 'Deine geheime Rolle' : state.game === 'spy' ? settings.category : 'Dein Wort';
  const text = secretRole ? `Du bist ${state.game === 'spy' ? 'ein Spion' : state.game === 'artist' ? 'der falsche Künstler' : 'ein Hochstapler'}` : role.word;
  const hint = state.game === 'spy' ? (secretRole ? 'Tarn dich und finde das geheime Wort heraus.' : 'Findet die Spione, ohne das Wort zu verraten.') : state.game === 'artist' ? (secretRole ? 'Du kennst das Wort nicht. Tu beim Zeichnen so, als wüsstest du es.' : 'Halte das Wort geheim und zeichnet gemeinsam.') : state.game === 'imposter' && secretRole ? 'Tarn dich und finde das geheime Wort heraus.' : 'Halte dein Wort geheim. Gib einen Hinweis mit einem Wort.';
  app.innerHTML = `<main class="app-shell"><div class="screen deal-screen theme-${state.game}">
    ${topbar('HANDY WEITERGEBEN', 'setup')}
    <div class="deal-content">
      <div class="player-pill">Spieler ${state.player + 1} von ${settings.players}</div>
      <h1 aria-live="polite">${passing ? (state.finalHandoff ? 'Alles bereit.' : 'Gib das Handy weiter.') : revealed ? 'Rolle geheim halten.' : 'Nur für dich.'}</h1>
      <p>${passing ? (state.finalHandoff ? 'Alle haben ihre Karte gesehen. Das Spiel beginnt.' : `Gib das Handy an Spieler ${state.player + 1}.`) : revealed ? 'Merk dir deine Rolle und tippe dann auf die Karte, um sie zu schließen.' : 'Achte darauf, dass niemand zusieht, und tippe dann, um deine Karte aufzudecken.'}</p>
      ${flipCard({ action: 'flip', label, text, hint, frontTitle: passing ? (state.finalHandoff ? 'Bereit zum Spielen' : 'Handy weitergeben') : 'Tippen zum Aufdecken', frontHint: passing ? (state.finalHandoff ? 'Es geht gleich los' : `Spieler ${state.player + 1} ist dran`) : 'Nur für dich', disabled: passing, revealed })}
      <div class="progress-labels"><span>Handy wird herumgegeben</span><span>${state.player + 1} / ${settings.players}</span></div><div class="progress-track"><div class="progress-fill" style="width: ${((state.player + 1) / settings.players) * 100}%"></div></div>
    </div>
    <div class="deal-action"><p class="helper">${passing ? 'Karte verborgen.' : revealed ? 'Alle anderen: nicht spicken!' : 'Deine Rolle wartet auf der Karte.'}</p></div>
  </div></main>`;
}

function revealCard() {
  if (state.dealPhase !== 'ready') return;
  state.dealPhase = 'revealed';
  if (state.game === 'spy' && state.player === settings.players - 1) unlockAudio();
  const card = app.querySelector('.flip-card');
  setFlipVisibility(card, true, `Karte verbergen. Deine Karte: ${card.querySelector('.face-back strong').textContent}. ${card.querySelector('.face-back small').textContent}`);
  app.querySelector('.deal-content h1').textContent = 'Rolle geheim halten.';
  app.querySelector('.deal-content > p').textContent = 'Merk dir deine Rolle und tippe dann auf die Karte, um sie zu schließen.';
  app.querySelector('.deal-action .helper').textContent = 'Alle anderen: nicht spicken!';
}

function closeCard() {
  if (state.dealPhase !== 'revealed') return;
  state.dealPhase = 'closing';
  const card = app.querySelector('.flip-card');
  setFlipVisibility(card, false, 'Karte wird geschlossen');
  card.disabled = true;
  app.querySelector('.deal-content h1').textContent = 'Karte geschlossen.';
  app.querySelector('.deal-content > p').textContent = 'Mach dich bereit, das Handy weiterzugeben.';
  app.querySelector('.deal-action .helper').textContent = 'Deine Rolle ist verborgen.';
  state.dealTimeout = setTimeout(beginHandoff, 600);
}

function beginHandoff() {
  clearTimeout(state.dealTimeout);
  state.dealPhase = 'passing';
  state.finalHandoff = state.player === settings.players - 1;
  if (!state.finalHandoff) state.player++;
  deal();
  if (!document.hidden) scheduleHandoff();
}

function scheduleHandoff() {
  clearTimeout(state.dealTimeout);
  state.dealTimeout = setTimeout(() => {
    if (state.finalHandoff) {
      if (state.game === 'spy') startTimer();
      else if (state.game === 'artist') drawingScreen();
      else eliminationScreen();
    } else {
      state.dealPhase = 'ready';
      deal();
    }
  }, 1500);
}

function stopDrawingObserver() {
  if (state.drawingObserver) state.drawingObserver.disconnect();
  state.drawingObserver = null;
}

function drawingScreen() {
  stopDrawingObserver();
  state.screen = 'drawing';
  const isPhone = settings.drawingMode === 'phone';
  const complete = state.drawingTurn >= settings.players * 2;
  const player = state.drawingTurn % settings.players;
  const drawn = state.strokes.length > state.drawingTurn;
  if (!isPhone) {
    app.innerHTML = `<main class="app-shell"><div class="screen timer-screen theme-artist">
      ${topbar(games.artist.title.toUpperCase(), 'home')}
      <div class="timer-content"><div class="player-pill">Papier und Stift</div><h1>Setz den ersten Strich.</h1><p>Zeichnet reihum je eine Linie zum selben Bild. Geht zweimal herum und stimmt dann ab, wer der falsche Künstler ist.</p></div>
      <div class="timer-action"><button class="primary-button" data-action="drawing-vote">Abstimmung starten <span class="icon-arrow" aria-hidden="true"></span></button><button class="secondary-button" data-action="home">Spiel beenden</button></div>
    </div></main>`;
    return;
  }

  app.innerHTML = `<main class="app-shell"><div class="screen drawing-screen theme-artist">
    ${topbar(games.artist.title.toUpperCase(), complete ? 'drawing-vote' : 'home')}
    <div class="drawing-heading"><div><div class="overline">${complete ? 'Fertige Zeichnung' : `Runde ${Math.floor(state.drawingTurn / settings.players) + 1} von 2`}</div><h1>${complete ? 'Euer Meisterwerk.' : `Spieler ${player + 1}, zeichne.`}</h1></div>${complete ? '' : `<span class="drawing-color" style="background:${drawingColors[player]}" aria-label="Zeichenfarbe von Spieler ${player + 1}"></span>`}</div>
    <p class="drawing-instruction">${complete ? 'Schaut euch das Bild an und kehrt dann zur Abstimmung zurück.' : 'Zeichne eine durchgehende Linie und gib dann das Handy weiter.'}</p>
    <div class="drawing-pad"><canvas aria-label="Gemeinsame Zeichenfläche${complete ? ', nur ansehen' : ''}"></canvas></div>
    <div class="drawing-actions">${complete ? '<button class="primary-button" data-action="drawing-vote">Zur Abstimmung <span class="icon-arrow" aria-hidden="true"></span></button>' : `<button class="secondary-button drawing-undo" data-action="drawing-undo" ${drawn ? '' : 'disabled'}>Linie rückgängig</button><button class="primary-button" data-action="drawing-next" ${drawn ? '' : 'disabled'}>${state.drawingTurn === settings.players * 2 - 1 ? 'Abstimmung starten' : 'Nächster Spieler'} <span class="icon-arrow" aria-hidden="true"></span></button>`}</div>
  </div></main>`;

  const canvas = app.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    app.querySelector('.drawing-pad').textContent = 'Zeichnen wird von diesem Browser nicht unterstützt. Starte neu und wähle stattdessen Papier.';
    return;
  }
  let activePointer = null;

  function drawStroke(stroke) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const points = stroke.points;
    context.strokeStyle = stroke.color;
    context.fillStyle = stroke.color;
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.arc(points[0].x * width, points[0].y * height, 1.5, 0, Math.PI * 2);
    context.fill();
    if (points.length > 1) {
      context.beginPath();
      context.moveTo(points[0].x * width, points[0].y * height);
      points.slice(1).forEach(point => context.lineTo(point.x * width, point.y * height));
      context.stroke();
    }
  }

  function redraw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    state.strokes.forEach(drawStroke);
  }

  function pointFor(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
  }

  if (!complete) {
    canvas.addEventListener('pointerdown', event => {
      if (activePointer !== null || state.strokes.length > state.drawingTurn || !event.isPrimary) return;
      event.preventDefault();
      activePointer = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      state.strokes.push({ color: drawingColors[player], points: [pointFor(event)] });
      redraw();
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== activePointer) return;
      event.preventDefault();
      const stroke = state.strokes[state.strokes.length - 1];
      const previous = stroke.points[stroke.points.length - 1];
      const point = pointFor(event);
      stroke.points.push(point);
      context.strokeStyle = stroke.color;
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(previous.x * canvas.clientWidth, previous.y * canvas.clientHeight);
      context.lineTo(point.x * canvas.clientWidth, point.y * canvas.clientHeight);
      context.stroke();
    });
    function finishStroke(event) {
      if (event.pointerId !== activePointer) return;
      activePointer = null;
      app.querySelector('[data-action="drawing-undo"]').disabled = false;
      app.querySelector('[data-action="drawing-next"]').disabled = false;
    }
    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
    canvas.addEventListener('lostpointercapture', finishStroke);
  }
  state.drawingObserver = new ResizeObserver(redraw);
  state.drawingObserver.observe(canvas);
  redraw();
}

function eliminationScreen() {
  stopDrawingObserver();
  state.screen = 'elimination';
  const game = games[state.game];
  const isArtist = state.game === 'artist';
  const allFound = state.eliminated.filter(i => state.roles[i].odd).length === settings[game.countKey];
  const last = state.eliminated[state.eliminated.length - 1];
  const artistFinished = isArtist && last !== undefined;
  const result = last === undefined ? '' : `Spieler ${last + 1} ${state.roles[last].odd ? 'war' : 'war nicht'} ${isArtist ? 'der falsche Künstler' : state.game === 'imposter' ? 'ein Hochstapler' : 'Undercover'}.`;
  const heading = artistFinished ? (allFound ? 'Erwischt!' : 'Reingelegt!') : allFound ? 'Alle gefunden.' : 'Verteidigt euch.';
  const description = artistFinished ? (allFound ? 'Der falsche Künstler darf das Wort einmal erraten, bevor es aufgedeckt wird.' : 'Der falsche Künstler gewinnt diese Runde.') : isArtist ? 'Besprecht gemeinsam die Zeichnung und stimmt dann ab, wer der falsche Künstler ist.' : allFound ? `Ihr habt alle ${state.game === 'imposter' ? 'Hochstapler' : 'Undercover-Spieler'} gefunden.` : state.game === 'imposter' ? 'Gebt reihum einen Hinweis mit einem Wort. Hochstapler: Tarnt euch! Diskutiert und wählt dann jemanden aus.' : 'Jeder gibt einen Hinweis mit einem Wort. Diskutiert und wählt dann jemanden aus.';
  app.innerHTML = `<main class="app-shell"><div class="screen elimination-screen theme-${state.game}">
    ${topbar(game.title.toUpperCase(), 'home')}
    <header class="page-heading"><div class="overline">${allFound || artistFinished ? 'Runde beendet' : 'Das Spiel läuft'}</div><h1>${heading}</h1><p>${description}</p></header>
    ${result ? `<div class="elimination-result" role="status"><span>ERGEBNIS</span><strong>${result}</strong></div>` : ''}
    ${isArtist && state.artistRevealed ? `<div class="elimination-result" role="status"><span>DAS WORT</span><strong>${escapeHtml(state.roles.find(role => !role.odd).word)}</strong><span>DER FALSCHE KÜNSTLER WAR SPIELER ${state.roles.findIndex(role => role.odd) + 1}</span>${allFound ? '<small>Errät der falsche Künstler das Wort, gewinnt er. Andernfalls gewinnen die Künstler.</small>' : ''}</div>` : ''}
    <div class="elimination-heading"><span class="setting-name">Spieler</span><span>${settings.players - state.eliminated.length} übrig</span></div>
    <div class="player-list">${state.roles.map((role, i) => {
      const eliminated = state.eliminated.includes(i);
      const status = eliminated ? (role.odd ? game.role : 'Nicht ' + game.role.toLowerCase()) : 'Im Spiel';
      return `<button class="player-row ${state.selected === i ? 'selected' : ''} ${eliminated ? 'eliminated' : ''}" data-action="select-player" data-value="${i}" aria-pressed="${state.selected === i}" ${eliminated || allFound || artistFinished ? 'disabled' : ''}><span class="player-avatar">${i + 1}</span><span class="player-name">Spieler ${i + 1}<small>${status}</small></span><span class="player-select" aria-hidden="true"></span></button>`;
    }).join('')}</div>
    <div class="elimination-action">${isArtist && artistFinished && !state.artistRevealed ? '<button class="primary-button" data-action="artist-reveal">Wort aufdecken <span class="icon-arrow diagonal" aria-hidden="true"></span></button>' : allFound || artistFinished ? '<button class="primary-button" data-action="setup">Noch einmal spielen <span class="icon-arrow diagonal" aria-hidden="true"></span></button>' : `<button class="primary-button" data-action="eliminate" ${state.selected === null ? 'disabled' : ''}>${state.selected === null ? 'Spieler auswählen' : `${isArtist ? 'Für Spieler stimmen' : 'Spieler ausschalten'} ${state.selected + 1}`} <span class="icon-arrow" aria-hidden="true"></span></button>`}${isArtist && settings.drawingMode === 'phone' ? '<button class="secondary-button" data-action="view-drawing">Zeichnung ansehen</button>' : ''}<button class="secondary-button" data-action="home">Spiel beenden</button></div>
  </div></main>`;
}

function showAudioError() {
  state.audioError = true;
  const note = app.querySelector('.timer-note');
  if (note) note.textContent = 'Ton nicht verfügbar. Achte auf den Timer, um das Rundenende mitzubekommen.';
}

function unlockAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) { showAudioError(); return; }
  try {
    if (!state.audio) state.audio = new AudioContext();
    if (state.audio.state === 'suspended') state.audio.resume().catch(showAudioError);
  } catch (error) {
    console.error('Unable to start timer audio:', error);
    showAudioError();
  }
}

function ring() {
  if (!state.audio || state.audio.state !== 'running') return;
  const now = state.audio.currentTime;
  [0, .35, .7].forEach(offset => {
    const oscillator = state.audio.createOscillator();
    const gain = state.audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(.22, now + offset + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, now + offset + .28);
    oscillator.connect(gain);
    gain.connect(state.audio.destination);
    oscillator.start(now + offset);
    oscillator.stop(now + offset + .3);
  });
}

function startTimer() {
  state.audioError = false;
  unlockAudio();
  state.remaining = settings.minutes * 60 * 1000;
  state.endTime = Date.now() + state.remaining;
  state.finished = false;
  timerScreen();
  state.timer = window.setInterval(updateTimer, 250);
}

function timerScreen() {
  state.screen = 'timer';
  app.innerHTML = `<main class="app-shell"><div class="screen timer-screen theme-spy">
    ${topbar(games.spy.title.toUpperCase(), 'home')}
    <div class="timer-content">
      <div class="player-pill">${escapeHtml(settings.category)} · ${settings.spies} ${settings.spies === 1 ? 'Spion' : 'Spione'}</div>
      <h1 id="timer-heading">Das Spiel läuft.</h1>
      <div class="timer-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="45"></circle><circle class="ring-progress" cx="50" cy="50" r="45"></circle></svg><div class="timer-inner"><div class="timer-time" aria-live="off"></div><div class="timer-label">Verbleibend</div></div></div>
      <div class="timer-note">${state.audioError ? 'Ton nicht verfügbar. Achte auf den Timer, um das Rundenende mitzubekommen.' : 'Lass diesen Bildschirm geöffnet und den Ton an,<br>damit du das Ende der Zeit hörst.'}</div>
    </div>
    <div class="timer-action"><button class="primary-button" data-action="timer-toggle">Timer pausieren</button><button class="secondary-button" data-action="home">Spiel beenden</button></div>
  </div></main>`;
  updateTimer();
}

function updateTimer() {
  if (state.screen !== 'timer') return;
  if (state.endTime) state.remaining = Math.max(0, state.endTime - Date.now());
  const seconds = Math.ceil(state.remaining / 1000);
  app.querySelector('.timer-time').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  app.querySelector('.ring-progress').style.strokeDashoffset = String(283 * (1 - state.remaining / (settings.minutes * 60 * 1000)));
  if (state.remaining === 0 && !state.finished) {
    state.finished = true;
    state.endTime = 0;
    clearInterval(state.timer);
    ring();
    app.querySelector('#timer-heading').textContent = 'Die Zeit ist um!';
    app.querySelector('#timer-description').textContent = 'Zeit für eure Vermutungen. Wer war der Spion?';
    app.querySelector('.timer-label').textContent = 'Zeit abgelaufen';
    app.querySelector('.timer-note').textContent = 'Diskutiert gemeinsam und deckt dann die Spione auf.';
    app.querySelector('.timer-action').innerHTML = '<button class="primary-button" data-action="setup">Noch einmal spielen <span class="icon-arrow diagonal" aria-hidden="true"></span></button><button class="secondary-button" data-action="home">Zurück zu den Spielen</button>';
  }
}

function stopTimer() {
  clearInterval(state.timer);
  clearTimeout(state.dealTimeout);
  state.endTime = 0;
}

app.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action.startsWith('sf-') && state.screen === 'secret-fascists') { secretFascistsUI.handle(action, button); }
  else if (action.startsWith('mm-') && state.screen === 'mystery') { mysteryUI.handle(action, button); }
  else if (action === 'dice-select' && state.screen === 'dice' && !diceGame.rolling && diceGame.throwsUsed < (diceGame.mode === 'kniffel' ? 3 : settings.diceThrows)) {
    const index = Number(button.dataset.value);
    if (diceGame.selected.has(index)) diceGame.selected.delete(index);
    else diceGame.selected.add(index);
    const selected = diceGame.selected.has(index);
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    app.querySelector('[data-action="dice-roll"]').disabled = diceGame.selected.size === 0;
  }
  else if (action === 'dice-roll' && state.screen === 'dice') { rollDice([...diceGame.selected]); }
  else if (action === 'dice-new' && state.screen === 'dice' && diceGame.mode === 'free' && !diceGame.rolling) { startDice(); }
  else if (action === 'kniffel-sheet' && state.screen === 'dice' && diceGame.mode === 'kniffel' && !diceGame.rolling) { drawKniffelSheet(); }
  else if (action === 'kniffel-back' && state.screen === 'kniffel-sheet' && !diceGame.scored) { state.screen = 'dice'; drawDice(); }
  else if (action === 'kniffel-score' && state.screen === 'kniffel-sheet' && !diceGame.scored) {
    diceGame.lastPlayer = diceGame.kniffel.game.player;
    diceGame.kniffel.record(button.dataset.value, diceGame.values);
    diceGame.scored = true;
    drawKniffelSheet();
  }
  else if (action === 'kniffel-next' && state.screen === 'kniffel-sheet' && diceGame.scored && !diceGame.kniffel.game.complete) { startDiceTurn(); }
  else if (action === 'dice-settings' && (state.screen === 'dice' || state.screen === 'kniffel-sheet')) {
    if (diceGame.mode === 'kniffel' && !diceGame.kniffel.game.complete && !window.confirm('Kniffel beenden und zur Auswahl zurückkehren?')) return;
    clearDiceTimers();
    setup();
  }
  else if (action === 'home') { stopTimer(); home(); }
  else if (action === 'setup') { stopTimer(); if (button.dataset.game) state.game = button.dataset.game; setup(); }
  else if (action === 'minutes') { settings.minutes = Number(button.dataset.value); setup(); }
  else if (action === 'category') { settings.category = button.dataset.value; setup(); }
  else if (action === 'add-category') { addCategory(); }
  else if (action === 'drawing-mode') { settings.drawingMode = button.dataset.value; setup(); }
  else if (action === 'dice-mode' && state.screen === 'setup' && (button.dataset.value === 'kniffel' || button.dataset.value === 'free')) { settings.diceMode = button.dataset.value; setup(); }
  else if (action === 'start') { startGame(); }
  else if (action === 'prompt-flip') { flipPrompt(); }
  else if (action === 'prompt-next' && (state.promptPhase === 'acting' || (state.game === 'mostLikely' && state.promptPhase === 'revealed'))) { nextPrompt(); }
  else if (action === 'flip') { if (state.dealPhase === 'revealed') closeCard(); else revealCard(); }
  else if (action === 'drawing-undo' && state.strokes.length > state.drawingTurn) { state.strokes.pop(); drawingScreen(); }
  else if (action === 'drawing-next' && state.strokes.length > state.drawingTurn) { state.drawingTurn++; if (state.drawingTurn === settings.players * 2) eliminationScreen(); else drawingScreen(); }
  else if (action === 'drawing-vote') { eliminationScreen(); }
  else if (action === 'view-drawing') { drawingScreen(); }
  else if (action === 'artist-reveal') { state.artistRevealed = true; eliminationScreen(); }
  else if (action === 'select-player') { state.selected = Number(button.dataset.value); eliminationScreen(); }
  else if (action === 'eliminate' && state.selected !== null && !state.eliminated.includes(state.selected)) { state.eliminated.push(state.selected); state.selected = null; eliminationScreen(); }
  else if (action === 'timer-toggle') {
    if (state.endTime) {
      state.remaining = Math.max(0, state.endTime - Date.now());
      state.endTime = 0;
      clearInterval(state.timer);
      button.textContent = 'Timer fortsetzen';
      updateTimer();
    } else {
      unlockAudio();
      state.endTime = Date.now() + state.remaining;
      state.timer = window.setInterval(updateTimer, 250);
      button.textContent = 'Timer pausieren';
    }
  }
});

document.addEventListener('visibilitychange', () => {
  if (state.screen === 'secret-fascists' && document.hidden) {
    secretFascistsUI.hidePrivate();
  } else if (state.screen === 'mystery' && document.hidden) {
    mysteryUI.hidePrivate();
  } else if (state.screen === 'deal') {
    if (document.hidden && state.dealPhase === 'closing') beginHandoff();
    else if (document.hidden && state.dealPhase === 'passing') clearTimeout(state.dealTimeout);
    else if (!document.hidden && state.dealPhase === 'passing') scheduleHandoff();
  } else if (!document.hidden && state.screen === 'timer') {
    updateTimer();
  }
});

home();
