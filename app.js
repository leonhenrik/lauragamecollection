const app = document.querySelector('#app');

const isWord = value => typeof value === 'string' && value.trim().length > 0;
const isWordList = value => Array.isArray(value) && value.length > 0 && value.every(isWord);
if (typeof categories === 'undefined' || typeof imposterWords === 'undefined' || typeof undercoverPairs === 'undefined' || typeof artistWords === 'undefined' || typeof charadesPrompts === 'undefined' || typeof mostLikelyPrompts === 'undefined' ||
    !categories || typeof categories !== 'object' || Array.isArray(categories) || Object.keys(categories).length === 0 ||
    !Object.entries(categories).every(([name, words]) => isWord(name) && isWordList(words)) ||
    !isWordList(imposterWords) || !isWordList(artistWords) || !isWordList(charadesPrompts) || !isWordList(mostLikelyPrompts) || !Array.isArray(undercoverPairs) || undercoverPairs.length === 0 ||
    !undercoverPairs.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(isWord) && pair[0] !== pair[1])) {
  const message = 'Could not load game data. Check game-data.js for valid, non-empty word lists and pairs.';
  app.textContent = message;
  throw new Error(message);
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

const games = {
  spy: { title: 'Spy', role: 'Spy', rolePlural: 'Spies', countKey: 'spies', description: 'Everyone gets the same word. Everyone except the spies, that is.' },
  imposter: { title: 'Imposter', role: 'Imposter', rolePlural: 'Imposters', countKey: 'imposters', description: 'Everyone gets a word, except the imposters. Give one-word clues and find them.' },
  undercover: { title: 'Undercover', role: 'Undercover', rolePlural: 'Undercover players', countKey: 'undercover', description: 'Everyone gets a word, but some players get a different one. Find the odd ones out.' },
  artist: { title: 'Fake Artist', role: 'Fake artist', rolePlural: 'Fake artists', countKey: 'fakeArtists', description: 'Draw together, one line at a time. One player is drawing without knowing the word.' },
  charades: { title: 'Charades', description: 'Take turns acting out a secret prompt while everyone else guesses.' },
  mostLikely: { title: 'Most Likely To', description: 'Take turns reading a question aloud, then everyone points to their pick.' },
  secretFascists: { title: 'Secret Fascists', description: 'Elect governments, pass policies, and uncover the hidden Fascists. For 5–10 players.' },
  mystery: { title: 'The Last Guest', description: 'Uncover a murderer hiding among the guests. For 4–10 players.' }
};

const minPlayers = 3;
const maxPlayers = 12;
const settings = { players: 6, spies: 1, imposters: 1, undercover: 1, fakeArtists: 1, secretFascistsCount: null, drawingMode: 'paper', minutes: 5, category: Object.keys(categories)[0] };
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
  return `<div class="topbar"><button class="icon-button" data-action="${backAction}" aria-label="Go back"><span class="icon-arrow left" aria-hidden="true"></span></button><span class="topbar-title">${title}</span><span class="topbar-spacer"></span></div>`;
}

function playerWheel() {
  return `<div class="player-wheel-frame">
    <div class="player-wheel" role="spinbutton" tabindex="0" aria-label="Number of players" aria-valuemin="${minPlayers}" aria-valuemax="${maxPlayers}" aria-valuenow="${settings.players}">
      ${Array.from({ length: maxPlayers - minPlayers + 1 }, (_, index) => `<div class="player-wheel-item" data-player-value="${index + minPlayers}" aria-hidden="true">${index + minPlayers}</div>`).join('')}
    </div>
  </div>`;
}

function initPlayerWheel(onChange = () => {}) {
  const wheel = app.querySelector('.player-wheel');
  const wheelItems = [...wheel.querySelectorAll('.player-wheel-item')];
  const itemHeight = wheelItems[0].offsetHeight;
  function updateWheel() {
    if (!wheel.isConnected) return;
    const previousPlayers = settings.players;
    setPlayers(minPlayers + Math.round(wheel.scrollTop / itemHeight));
    wheel.setAttribute('aria-valuenow', String(settings.players));
    wheelItems.forEach(item => item.classList.toggle('selected', Number(item.dataset.playerValue) === settings.players));
    if (settings.players !== previousPlayers) onChange();
  }
  function scrollWheelTo(count) {
    const value = Math.max(minPlayers, Math.min(maxPlayers, count));
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    wheel.scrollTo({ top: (value - minPlayers) * itemHeight, behavior });
  }
  wheel.scrollTop = (settings.players - minPlayers) * itemHeight;
  updateWheel();
  wheel.addEventListener('scroll', updateWheel, { passive: true });
  wheel.addEventListener('click', event => {
    const item = event.target.closest('[data-player-value]');
    if (item) scrollWheelTo(Number(item.dataset.playerValue));
  });
  wheel.addEventListener('keydown', event => {
    let value;
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') value = settings.players + 1;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') value = settings.players - 1;
    else if (event.key === 'Home') value = minPlayers;
    else if (event.key === 'End') value = maxPlayers;
    else return;
    event.preventDefault();
    wheel.scrollTop = (Math.max(minPlayers, Math.min(maxPlayers, value)) - minPlayers) * itemHeight;
    updateWheel();
  });
}

function home() {
  stopDrawingObserver();
  state.screen = 'home';
  app.innerHTML = `<main class="app-shell"><div class="screen home">
    <header class="home-header">
      <div class="brand">Laura's Games</div>
      <div class="home-players">
        <div class="home-players-label"><span>Players</span></div>
        ${playerWheel()}
      </div>
    </header>
    <div class="home-stage">
    <div class="section-heading"><h2>Pick your game</h2><span>01 / 08</span></div>
    <div class="carousel" aria-label="Games">
      <button class="game-card spy-card" data-action="setup" data-game="spy" aria-label="Play Spy">
        <div class="card-top"><span class="card-label">The party favourite</span></div>
        ${menuArtwork('spy', '<div class="eye"></div>')}
        <div class="card-bottom"><div><h3>Spy</h3><p>Blend in. Find the odd one out.</p></div></div>
      </button>
      <button class="game-card imposter-card" data-action="setup" data-game="imposter" aria-label="Play Imposter">
        <div class="card-top"><span class="card-label">The word game</span></div>
        ${menuArtwork('imposter', '<span class="imposter-mark">?</span>')}
        <div class="card-bottom"><div><h3>Imposter</h3><p>A little deception goes a long way.</p></div></div>
      </button>
      <button class="game-card undercover-card" data-action="setup" data-game="undercover" aria-label="Play Undercover">
        <div class="card-top"><span class="card-label">Two sides to every story</span></div>
        ${menuArtwork('undercover', artwork('undercover'))}
        <div class="card-bottom"><div><h3>Undercover</h3><p>Same, same. But different.</p></div></div>
      </button>
      <button class="game-card artist-card" data-action="setup" data-game="artist" aria-label="Play A Fake Artist Goes to New York">
        <div class="card-top"><span class="card-label">The drawing game</span></div>
        ${menuArtwork('artist', artwork('artist'))}
        <div class="card-bottom"><div><h3>Fake Artist</h3><p>Goes to New York</p></div></div>
      </button>
      <button class="game-card charades-card" data-action="setup" data-game="charades" aria-label="Play Charades">
        <div class="card-top"><span class="card-label">Actions speak louder</span></div>
        ${menuArtwork('charades', artwork('sparkle'))}
        <div class="card-bottom"><div><h3>Charades</h3><p>Act it out. No talking.</p></div></div>
      </button>
      <button class="game-card most-likely-card" data-action="setup" data-game="mostLikely" aria-label="Play Most Likely To">
        <div class="card-top"><span class="card-label">Point fingers</span></div>
        ${menuArtwork('most-likely', artwork('arrow'))}
        <div class="card-bottom"><div><h3>Most Likely To</h3><p>We all know someone.</p></div></div>
      </button>
      <button class="game-card secret-fascists-card" data-action="setup" data-game="secretFascists" aria-label="Play Secret Fascists">
        <div class="card-top"><span class="card-label">Trust is on the ballot</span></div>
        ${menuArtwork('secret-fascists', '<div class="ballot-mark"><span></span></div>')}
        <div class="card-bottom"><div><h3>Secret Fascists</h3><p>Choose carefully. Trust no one.</p></div></div>
      </button>
      <button class="game-card mystery-card" data-action="setup" data-game="mystery" aria-label="Play The Last Guest">
        <div class="card-top"><span class="card-label">A murder mystery</span></div>
        ${menuArtwork('mystery', '<span class="mystery-mark">?</span>')}
        <div class="card-bottom"><div><h3>The Last Guest</h3><p>Everyone has a secret.</p></div></div>
      </button>
    </div>
    <div class="carousel-meta"><div class="dots" aria-hidden="true">${Object.keys(games).map((_, index) => `<span class="dot ${index === 0 ? 'active' : ''}"></span>`).join('')}</div><span>Swipe to explore &nbsp; <span class="icon-arrow" aria-hidden="true"></span></span></div>
    </div>
  </div></main>`;
  const carousel = app.querySelector('.carousel');
  initPlayerWheel();
  const dots = app.querySelectorAll('.dot');
  const position = app.querySelector('.section-heading span');
  const originals = [...carousel.querySelectorAll('.game-card')];
  const firstCopy = originals[0].cloneNode(true);
  const lastCopy = originals[originals.length - 1].cloneNode(true);
  [firstCopy, lastCopy].forEach(copy => {
    copy.setAttribute('aria-hidden', 'true');
    copy.tabIndex = -1;
  });
  carousel.prepend(lastCopy);
  carousel.append(firstCopy);
  const cards = [...carousel.querySelectorAll('.game-card')];
  let touchActive = false;
  let settleTimer;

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

  function settle() {
    if (!carousel.isConnected || touchActive) return;
    const index = nearestCard();
    if (index === 0) jumpBy(centerOf(originals[originals.length - 1]) - centerOf(lastCopy));
    else if (index === cards.length - 1) jumpBy(centerOf(originals[0]) - centerOf(firstCopy));
  }

  function scheduleSettle() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 160);
  }

  jumpBy(centerOf(originals[0]) - (carousel.getBoundingClientRect().left + carousel.clientWidth / 2));
  carousel.addEventListener('scroll', () => {
    const index = (nearestCard() - 1 + originals.length) % originals.length;
    dots.forEach((dot, i) => dot.classList.toggle('active', i === index));
    position.textContent = `${String(index + 1).padStart(2, '0')} / ${String(originals.length).padStart(2, '0')}`;
    scheduleSettle();
  }, { passive: true });
  carousel.addEventListener('touchstart', () => { touchActive = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach(event => carousel.addEventListener(event, () => {
    touchActive = false;
    scheduleSettle();
  }, { passive: true }));
}

function setup() {
  stopDrawingObserver();
  state.screen = 'setup';
  const game = games[state.game];
  const count = settings[game.countKey];
  const validPlayerCount = state.game === 'secretFascists' ? settings.players >= 5 && settings.players <= 10 :
    state.game === 'mystery' ? settings.players >= 4 && settings.players <= 10 : true;
  const invalidMessage = state.game === 'mystery' ? 'The Last Guest needs 4–10 players.' : 'Secret Fascists needs 5–10 players.';
  const fascists = secretFascistsCount();
  app.innerHTML = `<main class="app-shell"><div class="screen theme-${state.game}">
    ${topbar(game.title.toUpperCase(), 'home')}
    <header class="page-heading"><div class="overline"></div><h1>Set the scene.</h1><p>${game.description}</p></header>
    <div class="settings">
      <div class="setting-row"><div><span class="setting-name">Players</span><span class="setting-caption">Around the phone</span></div>${playerWheel()}</div>
      ${game.countKey && state.game !== 'artist' ? `<div class="setting-row"><div><span class="setting-name">${game.rolePlural}</span><span class="setting-caption">Keep them guessing</span></div><div class="stepper"><button data-action="role-minus" aria-label="Remove ${game.role.toLowerCase()}" ${count <= 1 ? 'disabled' : ''}>−</button><output>${count}</output><button data-action="role-plus" aria-label="Add ${game.role.toLowerCase()}" ${count >= settings.players - 1 ? 'disabled' : ''}>+</button></div></div>` : ''}
      ${state.game === 'secretFascists' ? `<div class="setting-row"><div><span class="setting-name">Fascists</span><span class="setting-caption">Including the Leader</span></div><div class="stepper"><button data-action="fascists-minus" aria-label="Remove fascist" ${fascists <= 1 ? 'disabled' : ''}>−</button><output>${fascists}</output><button data-action="fascists-plus" aria-label="Add fascist" ${fascists >= Math.floor((settings.players - 1) / 2) ? 'disabled' : ''}>+</button></div></div>` : ''}
      ${state.game === 'spy' ? `
      <div class="option-section"><span class="setting-name">Game length</span><div class="options">${[3, 5, 10, 15].map(n => `<button class="option ${settings.minutes === n ? 'selected' : ''}" data-action="minutes" data-value="${n}" aria-pressed="${settings.minutes === n}">${n} min</button>`).join('')}</div></div>
      <div class="option-section"><span class="setting-name">Category</span><div class="options">${[...Object.keys(categories), ...customCategories.keys()].map(name => `<button class="option ${settings.category === name ? 'selected' : ''}" data-action="category" data-value="${escapeHtml(name)}" aria-pressed="${settings.category === name}">${escapeHtml(name)}</button>`).join('')}<button class="option category-add" data-action="add-category" aria-label="Add a category">+</button></div></div>` : ''}
      ${state.game === 'artist' ? `<div class="option-section"><span class="setting-name">Draw on</span><div class="options">${[['paper', 'Paper'], ['phone', 'Phone']].map(([value, name]) => `<button class="option ${settings.drawingMode === value ? 'selected' : ''}" data-action="drawing-mode" data-value="${value}" aria-pressed="${settings.drawingMode === value}">${name}</button>`).join('')}</div></div>` : ''}
      ${state.game === 'mystery' ? `<div class="sf-setup-note">Choose a setting and enter names next. Gemini creates the atmosphere and characters; the app controls the solution and evidence. Requires internet and the Vercel API.</div>` : ''}
      ${state.game === 'secretFascists' ? `<div class="sf-setup-note">Choose 5–10 players and agree on player numbers in clockwise order. The Leader is on the Fascist team. Liberals win with five Liberal policies or by eliminating the Leader. Fascists win with six Fascist policies, or if the Leader is elected Chancellor after three Fascist policies.</div>
      <details class="sf-rules"><summary>How to play</summary><p>Pass the phone privately to reveal roles. Fascists know the Leader and each other; the Leader knows their ally only with 5–6 players.</p><p>The President nominates an eligible Chancellor. Everyone still playing votes simultaneously; enter the number of yes votes. After three rejected governments, the top policy is enacted automatically and term limits reset.</p><p>An elected President privately discards one of three policies. The Chancellor privately enacts one of the remaining two. The phone announces the result and guides any presidential action. With five Fascist policies, the Chancellor may request a veto.</p></details>` : ''}
    </div>
    <div class="settings-action"><button class="primary-button" data-action="start" ${validPlayerCount ? '' : 'disabled'}>Let's play <span class="icon-arrow diagonal" aria-hidden="true"></span></button><p class="helper">${validPlayerCount ? "You'll pass the phone to each player next." : invalidMessage}</p></div>
  </div></main>`;
  initPlayerWheel(() => {
    if (game.countKey && state.game !== 'artist') {
      const count = settings[game.countKey];
      app.querySelector('[data-action="role-minus"]').disabled = count <= 1;
      app.querySelector('[data-action="role-plus"]').disabled = count >= settings.players - 1;
      app.querySelector('[data-action="role-minus"]').parentElement.querySelector('output').textContent = count;
    }
    if (state.game === 'secretFascists') {
      const fascists = secretFascistsCount();
      app.querySelector('[data-action="fascists-minus"]').disabled = fascists <= 1;
      app.querySelector('[data-action="fascists-plus"]').disabled = fascists >= Math.floor((settings.players - 1) / 2);
      app.querySelector('[data-action="fascists-minus"]').parentElement.querySelector('output').textContent = fascists;
    }
    if (state.game === 'secretFascists' || state.game === 'mystery') {
      const valid = settings.players >= (state.game === 'mystery' ? 4 : 5) && settings.players <= 10;
      app.querySelector('[data-action="start"]').disabled = !valid;
      app.querySelector('.settings-action .helper').textContent = valid ? "You'll pass the phone to each player next." : invalidMessage;
    }
  });
}

function addCategory() {
  const dialog = document.createElement('dialog');
  dialog.className = 'category-dialog';
  dialog.setAttribute('aria-labelledby', 'category-dialog-title');
  dialog.innerHTML = `<form class="category-form">
    <h2 id="category-dialog-title">Make it yours.</h2>
    <p>Enter a category and we'll generate up to 50 ideas for your game.</p>
    <label for="category-name">Category name</label>
    <input id="category-name" name="category" maxlength="80" required autocomplete="off" placeholder="e.g. Musical instruments">
    <p class="category-status" role="status" aria-live="polite"></p>
    <button class="primary-button" type="submit">Generate category</button>
    <button class="category-cancel" type="button">Cancel</button>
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
      status.textContent = 'Enter a valid category name.';
      return;
    }
    if ([...Object.keys(categories), ...customCategories.keys()].some(existing => existing.toLowerCase() === name.toLowerCase())) {
      status.textContent = 'That category already exists.';
      return;
    }
    controller = new AbortController();
    submit.disabled = true;
    input.disabled = true;
    status.textContent = 'Generating your category...';
    try {
      const response = await fetch('/api/generate-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: name }),
        signal: controller.signal
      });
      const result = await response.json();
      if (!dialog.open) return;
      if (!response.ok) throw new Error(result.error || 'Could not generate this category. Please try again.');
      if (!isWordList(result.words) || result.words.length > 50) throw new Error('Received an invalid category list. Please try again.');
      customCategories.set(name, result.words);
      settings.category = name;
      dialog.close();
      setup();
    } catch (error) {
      if (controller.signal.aborted || !dialog.open) return;
      status.textContent = error instanceof SyntaxError ? 'Category generation needs a Vercel server. Please try again.' : error.message || 'Could not generate this category. Please try again.';
      submit.disabled = false;
      input.disabled = false;
    }
  });
  dialog.showModal();
  input.focus();
}

function startGame() {
  if (state.game === 'mystery') {
    if (settings.players < 4 || settings.players > 10) throw new Error('The Last Guest requires 4 to 10 players.');
    state.screen = 'mystery';
    mysteryUI = createMysteryUI({ app, topbar, flipCard, setFlipVisibility, escapeHtml, home: () => { mysteryUI = null; home(); } });
    mysteryUI.start(settings.players);
    return;
  }
  if (state.game === 'secretFascists') {
    if (settings.players < 5 || settings.players > 10) throw new Error('Secret Fascists requires 5 to 10 players.');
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

function flipCard({ action, label, text, hint, frontTitle = 'Tap to reveal', frontHint = 'For your eyes only', disabled = false, revealed = false, extraClass = '' }) {
  const logo = gameLogo();
  return `<div class="flip-wrap ${extraClass}"><button class="flip-card ${revealed ? 'flipped' : ''}" data-action="${action}" aria-label="${revealed ? 'Hide your card' : 'Reveal your card'}" aria-pressed="${revealed}" ${disabled ? 'disabled' : ''}>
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
  return state.game === 'charades' ? state.prompt : `Who is most likely to ${state.prompt}?`;
}

function promptScreen() {
  state.screen = 'prompt';
  const isCharades = state.game === 'charades';
  const ready = state.promptPhase === 'ready';
  const acting = state.promptPhase === 'acting';
  const title = ready ? 'Pass the phone.' : acting ? 'Act it out.' : isCharades ? 'Your secret prompt.' : 'Read it aloud.';
  const instructions = ready ? `Hand the phone to player ${state.player + 1}.` : acting ? 'Everyone else, guess what they are acting out. No talking!' : isCharades ? 'Only you should see this. Tap the card to hide it when you are ready.' : 'Everyone points at the player who best fits.';
  app.innerHTML = `<main class="app-shell"><div class="screen timer-screen theme-${state.game}">
    ${topbar(games[state.game].title.toUpperCase(), 'home')}
    <div class="timer-content">
      <div class="player-pill">Player ${state.player + 1} of ${settings.players}</div>
      <h1>${title}</h1><p>${instructions}</p>
      ${flipCard({ action: 'prompt-flip', label: isCharades ? 'Your prompt' : 'Most likely to', text: acting ? '' : promptText(), hint: isCharades ? 'Tap to hide' : 'Read the question aloud', frontTitle: acting ? 'Over to you' : 'Tap to reveal', frontHint: acting ? 'No talking!' : isCharades ? 'For your eyes only' : 'Pass it around', disabled: acting, extraClass: 'prompt-flip' })}
    </div>
    <div class="timer-action"><button class="primary-button" data-action="prompt-next" ${ready || (isCharades && !acting) ? 'hidden' : ''}>Next player <span class="icon-arrow" aria-hidden="true"></span></button><button class="secondary-button" data-action="home">End game</button></div>
  </div></main>`;
}

function flipPrompt() {
  const card = app.querySelector('.flip-card');
  if (state.promptPhase === 'ready') {
    const isCharades = state.game === 'charades';
    state.promptPhase = 'revealed';
    setFlipVisibility(card, true, `${isCharades ? 'Hide prompt' : 'Prompt'}: ${promptText()}`);
    app.querySelector('.timer-content h1').textContent = isCharades ? 'Your secret prompt.' : 'Read it aloud.';
    app.querySelector('.timer-content > p').textContent = isCharades ? 'Only you should see this. Tap the card to hide it when you are ready.' : 'Everyone points at the player who best fits.';
    if (!isCharades) {
      card.disabled = true;
      app.querySelector('[data-action="prompt-next"]').hidden = false;
    }
  } else if (state.game === 'charades' && state.promptPhase === 'revealed') {
    state.promptPhase = 'closing';
    setFlipVisibility(card, false, 'Prompt hidden');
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
  const label = secretRole ? 'Your secret role' : state.game === 'spy' ? settings.category : 'Your word';
  const text = secretRole ? `You are ${state.game === 'spy' ? 'a spy' : state.game === 'artist' ? 'the fake artist' : 'an imposter'}` : role.word;
  const hint = state.game === 'spy' ? (secretRole ? 'Blend in and figure out the secret word.' : 'Find the spies without giving the word away.') : state.game === 'artist' ? (secretRole ? 'You don’t know the word. Blend in as you draw.' : 'Keep the word secret and draw it together.') : state.game === 'imposter' && secretRole ? 'Blend in and figure out the secret word.' : 'Keep your word secret. Give a one-word clue.';
  app.innerHTML = `<main class="app-shell"><div class="screen deal-screen theme-${state.game}">
    ${topbar('PASS THE PHONE', 'setup')}
    <div class="deal-content">
      <div class="player-pill">Player ${state.player + 1} of ${settings.players}</div>
      <h1 aria-live="polite">${passing ? (state.finalHandoff ? 'All set.' : 'Pass it on.') : revealed ? 'Keep it secret.' : 'Your eyes only.'}</h1>
      <p>${passing ? (state.finalHandoff ? 'Everyone has seen their card. The game is starting.' : `Hand the phone to player ${state.player + 1}.`) : revealed ? 'Remember your role, then tap the card to close it.' : 'Make sure no one else is looking, then tap to reveal your card.'}</p>
      ${flipCard({ action: 'flip', label, text, hint, frontTitle: passing ? (state.finalHandoff ? 'Ready to play' : 'Pass the phone') : 'Tap to reveal', frontHint: passing ? (state.finalHandoff ? 'Starting shortly' : `Player ${state.player + 1} is next`) : 'For your eyes only', disabled: passing, revealed })}
      <div class="progress-labels"><span>Passing the phone</span><span>${state.player + 1} / ${settings.players}</span></div><div class="progress-track"><div class="progress-fill" style="width: ${((state.player + 1) / settings.players) * 100}%"></div></div>
    </div>
    <div class="deal-action"><p class="helper">${passing ? 'Card hidden.' : revealed ? 'No peeking, everyone else.' : 'Your role is waiting behind the card.'}</p></div>
  </div></main>`;
}

function revealCard() {
  if (state.dealPhase !== 'ready') return;
  state.dealPhase = 'revealed';
  if (state.game === 'spy' && state.player === settings.players - 1) unlockAudio();
  const card = app.querySelector('.flip-card');
  setFlipVisibility(card, true, `Hide your card. Your card: ${card.querySelector('.face-back strong').textContent}. ${card.querySelector('.face-back small').textContent}`);
  app.querySelector('.deal-content h1').textContent = 'Keep it secret.';
  app.querySelector('.deal-content > p').textContent = 'Remember your role, then tap the card to close it.';
  app.querySelector('.deal-action .helper').textContent = 'No peeking, everyone else.';
}

function closeCard() {
  if (state.dealPhase !== 'revealed') return;
  state.dealPhase = 'closing';
  const card = app.querySelector('.flip-card');
  setFlipVisibility(card, false, 'Card closing');
  card.disabled = true;
  app.querySelector('.deal-content h1').textContent = 'Card closed.';
  app.querySelector('.deal-content > p').textContent = 'Get ready to pass the phone.';
  app.querySelector('.deal-action .helper').textContent = 'Your role is hidden.';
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
      ${topbar('FAKE ARTIST', 'home')}
      <div class="timer-content"><div class="player-pill">Paper &amp; pen</div><h1>Make your mark.</h1><p>Take turns adding one line each to the same drawing. Go around twice, then vote for the fake artist.</p></div>
      <div class="timer-action"><button class="primary-button" data-action="drawing-vote">Start voting <span class="icon-arrow" aria-hidden="true"></span></button><button class="secondary-button" data-action="home">End game</button></div>
    </div></main>`;
    return;
  }

  app.innerHTML = `<main class="app-shell"><div class="screen drawing-screen theme-artist">
    ${topbar('FAKE ARTIST', complete ? 'drawing-vote' : 'home')}
    <div class="drawing-heading"><div><div class="overline">${complete ? 'The finished drawing' : `Round ${Math.floor(state.drawingTurn / settings.players) + 1} of 2`}</div><h1>${complete ? 'Your masterpiece.' : `Player ${player + 1}, draw.`}</h1></div>${complete ? '' : `<span class="drawing-color" style="background:${drawingColors[player]}" aria-label="Player ${player + 1} drawing color"></span>`}</div>
    <p class="drawing-instruction">${complete ? 'Take a look, then return to the vote.' : 'Draw one continuous line, then pass the phone.'}</p>
    <div class="drawing-pad"><canvas aria-label="Shared drawing canvas${complete ? ', view only' : ''}"></canvas></div>
    <div class="drawing-actions">${complete ? '<button class="primary-button" data-action="drawing-vote">Back to vote <span class="icon-arrow" aria-hidden="true"></span></button>' : `<button class="secondary-button drawing-undo" data-action="drawing-undo" ${drawn ? '' : 'disabled'}>Undo line</button><button class="primary-button" data-action="drawing-next" ${drawn ? '' : 'disabled'}>${state.drawingTurn === settings.players * 2 - 1 ? 'Start voting' : 'Next player'} <span class="icon-arrow" aria-hidden="true"></span></button>`}</div>
  </div></main>`;

  const canvas = app.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    app.querySelector('.drawing-pad').textContent = 'Drawing is unavailable in this browser. Restart and choose paper instead.';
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
  const result = last === undefined ? '' : `Player ${last + 1} ${state.roles[last].odd ? 'was' : 'was not'} ${isArtist ? 'the fake artist' : state.game === 'imposter' ? 'an imposter' : 'undercover'}.`;
  const heading = artistFinished ? (allFound ? 'Caught!' : 'Fooled you.') : allFound ? 'All found.' : 'Make your case.';
  const description = artistFinished ? (allFound ? 'The fake artist gets one guess at the word before it is revealed.' : 'The fake artist wins this round.') : isArtist ? 'Discuss the drawing together, then vote for the fake artist.' : allFound ? `You found all the ${state.game === 'imposter' ? 'imposters' : 'undercover players'}.` : state.game === 'imposter' ? 'Take turns giving a one-word clue. Imposters, blend in! Discuss, then choose someone to eliminate.' : 'Everyone gives a one-word clue for their word. Discuss, then choose someone to eliminate.';
  app.innerHTML = `<main class="app-shell"><div class="screen elimination-screen theme-${state.game}">
    ${topbar(game.title.toUpperCase(), 'home')}
    <header class="page-heading"><div class="overline">${allFound || artistFinished ? 'Round complete' : 'The game is on'}</div><h1>${heading}</h1><p>${description}</p></header>
    ${result ? `<div class="elimination-result" role="status"><span>THE VERDICT</span><strong>${result}</strong></div>` : ''}
    ${isArtist && state.artistRevealed ? `<div class="elimination-result" role="status"><span>THE WORD</span><strong>${escapeHtml(state.roles.find(role => !role.odd).word)}</strong><span>THE FAKE ARTIST WAS PLAYER ${state.roles.findIndex(role => role.odd) + 1}</span>${allFound ? '<small>If the fake artist guessed the word, they win. Otherwise, the artists win.</small>' : ''}</div>` : ''}
    <div class="elimination-heading"><span class="setting-name">Players</span><span>${settings.players - state.eliminated.length} remaining</span></div>
    <div class="player-list">${state.roles.map((role, i) => {
      const eliminated = state.eliminated.includes(i);
      const status = eliminated ? (role.odd ? game.role : 'Not ' + game.role.toLowerCase()) : 'In the game';
      return `<button class="player-row ${state.selected === i ? 'selected' : ''} ${eliminated ? 'eliminated' : ''}" data-action="select-player" data-value="${i}" aria-pressed="${state.selected === i}" ${eliminated || allFound || artistFinished ? 'disabled' : ''}><span class="player-avatar">${i + 1}</span><span class="player-name">Player ${i + 1}<small>${status}</small></span><span class="player-select" aria-hidden="true"></span></button>`;
    }).join('')}</div>
    <div class="elimination-action">${isArtist && artistFinished && !state.artistRevealed ? '<button class="primary-button" data-action="artist-reveal">Reveal the word <span class="icon-arrow diagonal" aria-hidden="true"></span></button>' : allFound || artistFinished ? '<button class="primary-button" data-action="setup">Play again <span class="icon-arrow diagonal" aria-hidden="true"></span></button>' : `<button class="primary-button" data-action="eliminate" ${state.selected === null ? 'disabled' : ''}>${state.selected === null ? 'Choose a player' : `${isArtist ? 'Vote for' : 'Eliminate'} player ${state.selected + 1}`} <span class="icon-arrow" aria-hidden="true"></span></button>`}${isArtist && settings.drawingMode === 'phone' ? '<button class="secondary-button" data-action="view-drawing">View drawing</button>' : ''}<button class="secondary-button" data-action="home">End game</button></div>
  </div></main>`;
}

function showAudioError() {
  state.audioError = true;
  const note = app.querySelector('.timer-note');
  if (note) note.textContent = 'Sound is unavailable. Watch the timer for the end of the round.';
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
    ${topbar('SPY', 'home')}
    <div class="timer-content">
      <div class="player-pill">${escapeHtml(settings.category)} · ${settings.spies} ${settings.spies === 1 ? 'spy' : 'spies'}</div>
      <h1 id="timer-heading">The game is on.</h1>
      <div class="timer-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="45"></circle><circle class="ring-progress" cx="50" cy="50" r="45"></circle></svg><div class="timer-inner"><div class="timer-time" aria-live="off"></div><div class="timer-label">Remaining</div></div></div>
      <div class="timer-note">${state.audioError ? 'Sound is unavailable. Watch the timer for the end of the round.' : 'Keep this screen open and your sound on<br>to hear when time is up.'}</div>
    </div>
    <div class="timer-action"><button class="primary-button" data-action="timer-toggle">Pause timer</button><button class="secondary-button" data-action="home">End game</button></div>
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
    app.querySelector('#timer-heading').textContent = "Time's up!";
    app.querySelector('#timer-description').textContent = 'Time to make your guesses. Who was the spy?';
    app.querySelector('.timer-label').textContent = 'Time is up';
    app.querySelector('.timer-note').textContent = 'Discuss together, then reveal the spies.';
    app.querySelector('.timer-action').innerHTML = '<button class="primary-button" data-action="setup">Play again <span class="icon-arrow diagonal" aria-hidden="true"></span></button><button class="secondary-button" data-action="home">Back to games</button>';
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
  else if (action === 'home') { stopTimer(); home(); }
  else if (action === 'setup') { stopTimer(); if (button.dataset.game) state.game = button.dataset.game; setup(); }
  else if (action === 'fascists-minus') { settings.secretFascistsCount = Math.max(1, secretFascistsCount() - 1); setup(); }
  else if (action === 'fascists-plus') { settings.secretFascistsCount = Math.min(Math.floor((settings.players - 1) / 2), secretFascistsCount() + 1); setup(); }
  else if (action === 'role-minus') { settings[games[state.game].countKey]--; setup(); }
  else if (action === 'role-plus') { settings[games[state.game].countKey]++; setup(); }
  else if (action === 'minutes') { settings.minutes = Number(button.dataset.value); setup(); }
  else if (action === 'category') { settings.category = button.dataset.value; setup(); }
  else if (action === 'add-category') { addCategory(); }
  else if (action === 'drawing-mode') { settings.drawingMode = button.dataset.value; setup(); }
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
      button.textContent = 'Resume timer';
      updateTimer();
    } else {
      unlockAudio();
      state.endTime = Date.now() + state.remaining;
      state.timer = window.setInterval(updateTimer, 250);
      button.textContent = 'Pause timer';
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
