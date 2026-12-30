const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const generateCategory = require('../api/generate-category');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('category endpoint validates input and generated lists', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;
  const originalError = console.error;
  process.env.GEMINI_API_KEY = 'test-key';
  console.error = () => {};
  try {
    let result = response();
    await generateCategory({ method: 'GET' }, result);
    assert.equal(result.statusCode, 405);

    result = response();
    await generateCategory({ method: 'POST', body: { category: ' '.repeat(2) } }, result);
    assert.equal(result.statusCode, 400);

    const words = Array.from({ length: 50 }, (_, index) => `Entry ${index}`);
    global.fetch = async (url, options) => {
      assert.match(url, /models\/gemini-3\.5-flash-lite:generateContent$/);
      const request = JSON.parse(options.body);
      assert.equal(request.generationConfig.responseJsonSchema.maxItems, 50);
      assert.match(request.contents[0].parts[0].text, /bis zu 50/i);
      assert.match(request.contents[0].parts[0].text, /gib lieber weniger zurück, statt Begriffe zu erfinden/i);
      assert.match(request.contents[0].parts[0].text, /auf Deutsch/i);
      assert.match(request.contents[0].parts[0].text, /Instruments/);
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(words) }] } }] }) };
    };
    result = response();
    await generateCategory({ method: 'POST', body: { category: ' Instruments ' } }, result);
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.body.words, words);

    const respondWith = words => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(words) }] } }] }) });
    global.fetch = respondWith([' Mercury ', 'Venus', 'Earth']);
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Planets' } }, result);
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.body.words, ['Mercury', 'Venus', 'Earth']);

    global.fetch = respondWith(['Earth']);
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Planets' } }, result);
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.body.words, ['Earth']);

    global.fetch = respondWith([]);
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Planets' } }, result);
    assert.equal(result.statusCode, 422);
    assert.match(result.body.error, /keine Begriffe/i);

    global.fetch = respondWith(['Same', ' same ']);
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Instruments' } }, result);
    assert.equal(result.statusCode, 502);

    global.fetch = respondWith(Array.from({ length: 51 }, (_, index) => `Entry ${index}`));
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Instruments' } }, result);
    assert.equal(result.statusCode, 502);

    global.fetch = async () => ({ ok: false, status: 429 });
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Instruments' } }, result);
    assert.equal(result.statusCode, 502);
    assert.match(result.body.error, /Kontingentlimit/i);

    global.fetch = async () => ({ ok: false, status: 403 });
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Instruments' } }, result);
    assert.match(result.body.error, /API-Schlüssel oder den Zugriff/i);

    global.fetch = async () => ({ ok: false, status: 503 });
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Instruments' } }, result);
    assert.match(result.body.error, /vorübergehend nicht verfügbar/i);

    delete process.env.GEMINI_API_KEY;
    result = response();
    await generateCategory({ method: 'POST', body: { category: 'Instruments' } }, result);
    assert.equal(result.statusCode, 503);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    global.fetch = originalFetch;
    console.error = originalError;
  }
});

test('generated category is selected and its entries are used for Spy', async () => {
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const functions = source.slice(source.indexOf('function addCategory()'), source.indexOf('function nextPrompt('));
  const handlers = {};
  const input = { value: 'Instruments', focus() {} };
  const status = {};
  const submit = {};
  const form = { addEventListener(name, handler) { handlers[name] = handler; } };
  const cancel = { addEventListener() {} };
  const dialog = {
    setAttribute() {},
    querySelector(selector) {
      return { form, input, '.category-status': status, '[type="submit"]': submit, '.category-cancel': cancel }[selector];
    },
    addEventListener(name, handler) { handlers[name] = handler; },
    showModal() { this.open = true; },
    close() { this.open = false; handlers.close(); },
    remove() {}
  };
  const words = ['Piano', 'Violin', 'Flute'];
  const math = Object.create(Math);
  math.random = () => 0.999;
  const context = {
    document: { createElement: () => dialog },
    app: { appendChild() {} },
    AbortController,
    fetch: async () => ({ ok: true, json: async () => ({ words }) }),
    categories: { Locations: ['Park'] },
    customCategories: new Map(),
    settings: { category: 'Locations', players: 3, spies: 1 },
    state: { game: 'spy' },
    games: { spy: { countKey: 'spies' } },
    isWordList: value => Array.isArray(value) && value.length > 0 && value.every(word => typeof word === 'string' && word.trim()),
    Math: math,
    setup() {},
    deal() {}
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function randomItem('), source.indexOf('function shuffle(')), context);
  vm.runInContext(source.slice(source.indexOf('function shuffle('), source.indexOf('const artworkPaths')), context);
  vm.runInContext(functions, context);
  context.addCategory();
  await handlers.submit({ preventDefault() {} });
  assert.equal(context.settings.category, 'Instruments');
  assert.deepEqual(context.customCategories.get('Instruments'), words);
  context.startGame();
  assert.equal(context.state.roles.filter(role => !role.odd).length, 2);
  assert(context.state.roles.filter(role => !role.odd).every(role => role.word === 'Flute'));
  math.random = () => 0;
  context.startGame();
  assert(context.state.roles.filter(role => !role.odd).every(role => role.word === 'Piano'));
});
