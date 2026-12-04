import assert from 'node:assert/strict';
import test from 'node:test';
import { readLegacyPreferences } from './src/prefs.ts';

function localStorageOf(entries) {
  return {
    getItem: key => (key in entries ? entries[key] : null),
    setItem() {},
  };
}

test('reads the document layout the previous version wrote', () => {
  globalThis.localStorage = localStorageOf({
    'dsh-panel-grid:preferences': JSON.stringify({
      schemaVersion: 1,
      preferences: { mode: 'list', columns: 'auto', sort: 'manual', order: ['b', 'a'] },
    }),
  });
  try {
    assert.deepEqual(readLegacyPreferences(), {
      mode: 'list', sort: 'manual', order: ['b', 'a'], tiling: 'auto',
    });
  } finally {
    delete globalThis.localStorage;
  }
});

test('reads the older bare object under the .v1 key', () => {
  globalThis.localStorage = localStorageOf({
    'dsh-panel-grid:preferences.v1': JSON.stringify({ columns: 5, mode: 'icons' }),
  });
  try {
    assert.deepEqual(readLegacyPreferences(), { mode: 'icons', tiling: 'fixed', columns: 5 });
  } finally {
    delete globalThis.localStorage;
  }
});

test('leaves a document written by a later layout alone', () => {
  globalThis.localStorage = localStorageOf({
    'dsh-panel-grid:preferences': JSON.stringify({ schemaVersion: 2, preferences: { mode: 'list' } }),
  });
  try {
    assert.equal(readLegacyPreferences(), undefined);
  } finally {
    delete globalThis.localStorage;
  }
});

test('survives garbage, a missing store, and a refused read', () => {
  globalThis.localStorage = localStorageOf({ 'dsh-panel-grid:preferences': 'not json' });
  try {
    assert.equal(readLegacyPreferences(), undefined);
  } finally {
    delete globalThis.localStorage;
  }
  assert.equal(readLegacyPreferences(), undefined);
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() {} };
  try {
    assert.equal(readLegacyPreferences(), undefined);
  } finally {
    delete globalThis.localStorage;
  }
});
