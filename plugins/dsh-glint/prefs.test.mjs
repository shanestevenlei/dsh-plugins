import assert from 'node:assert/strict'
import test from 'node:test'

const store = new Map()
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key),
}

const { SPEC, toConfig, positionPatch } = await import('./src/prefs.ts')
const { DEFAULT_CONFIG, visibleEntries } = await import('./src/model.ts')

test('saved entry order survives hidden entries, duplicates and missing IDs', () => {
  const config = toConfig({
    mode: 'dock', ...DEFAULT_CONFIG.entries, workspaces: false,
    entryOrder: ['sessions', 'workspaces', 'sessions', 'unknown', 'new'],
    dockEdge: 'default', buttonEdge: 'default',
  })
  assert.deepEqual(visibleEntries(config), ['sessions', 'new', 'panels', 'account', 'preferences'])
  assert.deepEqual(visibleEntries({ ...config, entries: { ...config.entries, workspaces: true } }),
    ['sessions', 'workspaces', 'new', 'panels', 'account', 'preferences'])
})

test('a preference document turns into the launcher configuration', () => {
  store.clear()
  const config = toConfig({
    mode: 'fan', new: true, panels: false, workspaces: true, account: true, sessions: true,
    dockEdge: 'bottom', dockX: 12, dockY: 640, buttonEdge: 'default', buttonX: 0, buttonY: 0,
  })
  assert.equal(config.mode, 'fan')
  assert.equal(config.entries.panels, false)
  assert.deepEqual(config.dock, { x: 12, y: 640, edge: 'bottom' })
  assert.equal(config.button, undefined)
})

test('a position writes back as flat scalars', () => {
  assert.deepEqual(positionPatch('button', { x: 40, y: 60, edge: 'right' }), { buttonX: 40, buttonY: 60, buttonEdge: 'right' })
})

test('the old browser-only layout is adopted once', () => {
  store.clear()
  store.set('dsh-rail-dock:entries:v1', JSON.stringify({ entries: { workspaces: false, sessions: false } }))
  const patch = SPEC.adopt()
  assert.equal(patch.workspaces, false)
  assert.equal(patch.sessions, false)
  assert.equal(patch.account, true)
})

test('a stored host layout wins over the old browser keys', () => {
  store.clear()
  store.set('dsh-glint:preferences:v1', JSON.stringify({ ...DEFAULT_CONFIG }))
  assert.equal(SPEC.adopt(), undefined)
})

test('adoption removes both browser keys', () => {
  store.clear()
  store.set('dsh-glint:preferences:v1', '{"mode":"dock"}')
  store.set('dsh-rail-dock:entries:v1', '{"entries":{}}')
  SPEC.adoptCleanup()
  assert.equal(store.has('dsh-glint:preferences:v1'), false)
  assert.equal(store.has('dsh-rail-dock:entries:v1'), false)
})
