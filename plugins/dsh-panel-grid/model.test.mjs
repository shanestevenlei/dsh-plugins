import assert from 'node:assert/strict';
import test from 'node:test';
import { createPrefs } from 'dsh-plugin-prefs/store';
import { createModel, effectiveColumns } from './src/model.ts';
import { PANEL_PREFS } from './src/prefs.ts';

const panels = ['a', 'b', 'c'].map(id => ({ id, label: id, pinned: true }));

/** A Host settings document that survives a reload, as the profile does. */
function host() {
  let section;
  const listeners = new Set();
  const writes = [];
  return {
    writes,
    section: () => section,
    port: {
      read: () => section,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      async write(fields) {
        writes.push({ ...fields });
        section = { value: { ...(section?.value ?? {}), ...fields }, writable: true };
        listeners.forEach(listener => listener());
        return true;
      },
      async clear(fields) {
        const next = { ...(section?.value ?? {}) };
        for (const name of fields) delete next[name];
        section = { value: next, writable: true };
        listeners.forEach(listener => listener());
        return true;
      },
    },
    set(value) {
      section = { value: { ...value }, writable: true };
      listeners.forEach(listener => listener());
    },
  };
}

function fixture(document) {
  // An installed plugin always has a resolved section; an empty one is a
  // document nobody has changed yet.
  const target = host();
  target.set(document ?? {});
  const prefs = createPrefs(PANEL_PREFS, target.port, { debounceMs: 0 });
  return { model: createModel({ prefs }), prefs, host: target };
}

test('uses four columns by default and restores a saved layout after reload', async () => {
  const first = fixture();
  assert.equal(first.model.getPreferences().columns, 4);
  first.model.update({ columns: 6, mode: 'list' });
  await new Promise(resolve => setTimeout(resolve, 5));

  const second = fixture(first.host.section().value);
  assert.deepEqual(second.model.getPreferences(), first.model.getPreferences());
});

test('restores automatic tiling after a reload', async () => {
  const first = fixture();
  first.model.update({ columns: 'auto' });
  await new Promise(resolve => setTimeout(resolve, 5));

  const second = fixture(first.host.section().value);
  assert.equal(second.model.getPreferences().columns, 'auto');
});

test('the document stores the layout version, not a versioned key', async () => {
  const { model, host: target } = fixture();
  model.update({ columns: 'auto', sort: 'manual', order: ['b', 'a'] });
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(target.writes[0], {
    tiling: 'auto', sort: 'manual', order: ['b', 'a'], schemaVersion: 1,
  });
});

test('imports the layout an earlier version kept in localStorage', async () => {
  const legacy = {
    schemaVersion: 1,
    preferences: { mode: 'list', columns: 'auto', sort: 'manual', order: ['b', 'a'] },
  };
  globalThis.localStorage = {
    getItem: key => (key === 'dsh-panel-grid:preferences' ? JSON.stringify(legacy) : null),
    setItem() {},
  };
  try {
    const first = fixture();
    assert.equal(first.model.getPreferences().mode, 'list');
    assert.equal(first.model.getPreferences().columns, 'auto');
    await new Promise(resolve => setTimeout(resolve, 5));

    // The import happens once: a later document wins even if the old key stays.
    const second = fixture(first.host.section().value);
    assert.equal(second.model.getPreferences().mode, 'list');
    second.model.update({ mode: 'icons' });
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(second.model.getPreferences().mode, 'icons');
  } finally {
    delete globalThis.localStorage;
  }
});

test('a document written by a newer layout is never overwritten', async () => {
  const newer = { schemaVersion: 2, columns: 6, mode: 'list' };
  const { model, host: target } = fixture(newer);
  model.update({ columns: 3 });
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(model.getPreferences().columns, 3);
  assert.deepEqual(target.section().value, newer);
});

test('automatic tiling uses every column that fits', () => {
  assert.equal(effectiveColumns('auto', 155), 3);
  assert.equal(effectiveColumns('auto', 316), 8);
});

test('fits the configured columns to the available width', () => {
  assert.equal(effectiveColumns(6, 156), 4);
  assert.equal(effectiveColumns(6, 155), 3);
  assert.equal(effectiveColumns(6, 236), 6);
  assert.equal(effectiveColumns(6, 30), 1);
});

test('preserves manual order across auto mode and plugin removal', () => {
  const { model } = fixture();
  const ids = () => model.getPanels().map(panel => panel.id);
  model.setPanels(panels);
  model.update({ sort: 'manual' });
  model.move('c', 'a');
  assert.deepEqual(ids(), ['c', 'a', 'b']);
  model.update({ sort: 'auto' });
  assert.deepEqual(ids(), ['a', 'b', 'c']);
  model.setPanels([panels[0], panels[1], { id: 'd', label: 'D', pinned: true }]);
  model.update({ sort: 'manual' });
  assert.deepEqual(ids(), ['a', 'b', 'd']);
  model.setPanels([...panels, { id: 'd', label: 'D', pinned: true }]);
  assert.deepEqual(ids(), ['c', 'a', 'b', 'd']);
});

test('ignores malformed preferences and resets every saved control', async () => {
  const { model } = fixture({ columns: 12, sort: 'random', order: ['b', 'b', null] });
  assert.deepEqual(model.getPreferences(), { columns: 6, mode: 'icons', sort: 'auto', order: ['b'] });
  model.reset();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(model.getPreferences(), { columns: 4, mode: 'icons', sort: 'auto', order: [] });
});
