const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('shipped game data passes app startup validation', () => {
  const data = fs.readFileSync(require.resolve('../game-data.js'), 'utf8');
  const appSource = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const app = {};
  const context = vm.createContext({ document: { querySelector: () => app } });

  vm.runInContext(data, context);
  assert.doesNotThrow(() => vm.runInContext(appSource.slice(0, appSource.indexOf('function escapeHtml(')), context));
  assert.equal(app.textContent, undefined);
  assert.equal(vm.runInContext("undercoverPairs.some(pair => pair[0] === '187 Strassenbande' && pair[1] === 'One Direction')", context), true);
  assert.equal(vm.runInContext("undercoverPairs.some(pair => pair[0] === 'Geschirrspüler' && pair[1] === 'Waschmaschine')", context), true);
});
