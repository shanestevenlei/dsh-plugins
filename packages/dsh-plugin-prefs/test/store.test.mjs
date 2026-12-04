import assert from 'node:assert/strict'
import test from 'node:test'

import { createPrefs } from '../dist/store.js'
import { hostPort, memoryCache, wait } from './host.mjs'

const fields = {
  mode: { type: 'enum', values: ['icons', 'list'], default: 'icons' },
  columns: { type: 'number', default: 4, min: 2, max: 6 },
  order: { type: 'string[]', default: [] },
}
const base = { namespace: 'demo', fields, version: 1 }

test('serves declared defaults before the Host answers', () => {
  const host = hostPort(undefined)
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  assert.deepEqual(prefs.read(), { mode: 'icons', columns: 4, order: [] })
  assert.equal(prefs.status(), 'loading')
})

test('adopts the Host document as soon as it is readable', () => {
  const host = hostPort({ mode: 'list', columns: 6, order: ['a'] })
  const seen = []
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  prefs.subscribe((value, change) => { seen.push([value.columns, change.reason]) })
  assert.equal(prefs.read().columns, 6)
  assert.equal(prefs.status(), 'ready')

  host.publish({ mode: 'list', columns: 5, order: ['a'] })
  assert.equal(prefs.read().columns, 5)
  assert.deepEqual(seen, [[5, 'external']])
})

test('serves the cache first, then replaces it with the Host value', () => {
  const host = hostPort(undefined)
  const cache = memoryCache({ schemaVersion: 1, columns: 5 })
  const prefs = createPrefs(base, host.port, { cache, debounceMs: 0 })
  assert.equal(prefs.read().columns, 5)
  assert.equal(prefs.status(), 'loading')

  host.publish({ mode: 'icons', columns: 3, order: [] })
  assert.equal(prefs.read().columns, 3)
  assert.equal(prefs.status(), 'ready')
  assert.equal(cache.current().columns, 3)
})

test('coalesces rapid edits into one Host write', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  const prefs = createPrefs(base, host.port, { debounceMs: 10 })
  await Promise.all([
    prefs.update({ columns: 5 }),
    prefs.update({ mode: 'list' }),
    prefs.update({ order: ['a', 'b'] }),
  ])
  assert.equal(host.writes.length, 1)
  assert.deepEqual(host.writes[0], {
    schemaVersion: 1, columns: 5, mode: 'list', order: ['a', 'b'],
  })
  assert.equal(prefs.read().mode, 'list')
  assert.equal(prefs.status(), 'ready')
})

test('writes only the fields that moved', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  const outcome = await prefs.update({ columns: 4 })
  assert.deepEqual(outcome, { persisted: true })
  assert.equal(host.writes.length, 0)
})

test('clamps and repairs an edit before writing it', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  await prefs.update({ columns: 99, mode: 'nonsense', order: ['a', 'a', ''] })
  assert.deepEqual(prefs.read(), { mode: 'icons', columns: 6, order: ['a'] })
  assert.equal(host.writes[0].columns, 6)
  // A rejected value that repairs back to the current one is not a change.
  assert.equal('mode' in host.writes[0], false)
})

test('an upgraded document is written back once and keeps every value', async () => {
  const host = hostPort({ schemaVersion: 1, mode: 'list', columns: 3, order: ['x'] })
  const upgraded = {
    ...base,
    version: 2,
    migrate: { 1: raw => ({ ...raw, order: [...(raw.order ?? []), 'migrated'] }) },
  }
  const prefs = createPrefs(upgraded, host.port, { debounceMs: 0 })
  assert.equal(prefs.status(), 'ready')
  assert.deepEqual(prefs.read().order, ['x', 'migrated'])
  await wait(5)
  assert.equal(host.writes.length, 1)
  assert.equal(host.writes[0].schemaVersion, 2)
  assert.deepEqual(host.writes[0].order, ['x', 'migrated'])
})

test('a newer document stays read-only and is never overwritten', async () => {
  const host = hostPort({ schemaVersion: 9, mode: 'list', columns: 2, order: [] })
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  assert.equal(prefs.status(), 'read-only')
  assert.equal(prefs.read().mode, 'list')
  const outcome = await prefs.update({ columns: 5 })
  assert.deepEqual(outcome, { persisted: false })
  assert.equal(prefs.read().columns, 5)
  assert.equal(host.writes.length, 0)
})

test('a refused write keeps the value in memory and reports it', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  host.refuse()
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  const outcome = await prefs.update({ columns: 5 })
  assert.deepEqual(outcome, { persisted: false })
  assert.equal(prefs.read().columns, 5)
  assert.equal(prefs.status(), 'memory')
})

test('reset clears every declared field and falls back to defaults', async () => {
  const host = hostPort({ mode: 'list', columns: 6, order: ['a'] })
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  const outcome = await prefs.reset()
  assert.deepEqual(outcome, { persisted: true })
  assert.deepEqual(host.writes[0], { clear: ['mode', 'columns', 'order'] })
  assert.deepEqual(prefs.read(), { mode: 'icons', columns: 4, order: [] })
})

test('a pending local edit outlives a stale Host section', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  const prefs = createPrefs(base, host.port, { debounceMs: 30 })
  const pending = prefs.update({ columns: 6 })
  host.publish({ mode: 'icons', columns: 4, order: [] })
  assert.equal(prefs.read().columns, 6)
  await pending
  assert.equal(prefs.read().columns, 6)
})

test('imports an older storage scheme once, into an empty document', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  let reads = 0
  const adopting = {
    ...base,
    adopt: () => { reads += 1; return { columns: 6, order: ['legacy'] } },
  }
  const prefs = createPrefs(adopting, host.port, { debounceMs: 0 })
  assert.equal(prefs.read().columns, 6)
  await wait(5)
  assert.equal(host.writes.length, 1)
  assert.equal(host.writes[0].columns, 6)
  assert.deepEqual(host.writes[0].order, ['legacy'])
  assert.equal(reads, 1)
})

test('drops the imported copy only after the Host accepted it', async () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  let cleaned = 0
  const adopting = {
    ...base,
    adopt: () => ({ columns: 6 }),
    adoptCleanup: () => { cleaned += 1 },
  }
  createPrefs(adopting, host.port, { debounceMs: 0 })
  await wait(5)
  assert.equal(cleaned, 1)

  const refusing = hostPort({ mode: 'icons', columns: 4, order: [] })
  refusing.refuse()
  let kept = 0
  createPrefs({ ...adopting, adoptCleanup: () => { kept += 1 } }, refusing.port, { debounceMs: 0 })
  await wait(5)
  assert.equal(kept, 0)
})

test('still imports when the Host answers only after the form was read', async () => {
  const host = hostPort(undefined)
  let reads = 0
  const adopting = {
    ...base,
    adopt: () => { reads += 1; return { mode: 'list', columns: 5 } },
  }
  const prefs = createPrefs(adopting, host.port, { debounceMs: 0 })
  assert.equal(prefs.status(), 'loading')
  assert.equal(reads, 0)

  await wait(2)
  host.publish({ mode: 'icons', columns: 4, order: [] })
  await wait(5)
  assert.equal(reads, 1)
  assert.equal(prefs.read().mode, 'list')
  assert.equal(host.writes.length, 1)
  assert.equal(host.writes[0].columns, 5)
})

test('never imports over a document the person already changed', async () => {
  const host = hostPort({ mode: 'list', columns: 3, order: [] })
  let reads = 0
  const adopting = { ...base, adopt: () => { reads += 1; return { columns: 6 } } }
  const prefs = createPrefs(adopting, host.port, { debounceMs: 0 })
  await wait(5)
  assert.equal(prefs.read().columns, 3)
  assert.equal(reads, 0)
  assert.equal(host.writes.length, 0)
})

test('dispose stops answering the Host', () => {
  const host = hostPort({ mode: 'icons', columns: 4, order: [] })
  const prefs = createPrefs(base, host.port, { debounceMs: 0 })
  let calls = 0
  prefs.subscribe(() => { calls += 1 })
  prefs.dispose()
  host.publish({ mode: 'list', columns: 6, order: [] })
  assert.equal(calls, 0)
})
