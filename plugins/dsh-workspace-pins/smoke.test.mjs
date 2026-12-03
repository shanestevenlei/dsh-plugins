/**
 * Offline smoke test: drives the plugin against a mocked Cordis context and a
 * mocked Host workspace registry, and asserts the pinned rows reach the head of
 * the order and survive the prepend that a new Workspace performs.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

let registration
let markerStyle
const storage = new Map()
const localStorage = {
  getItem: k => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)) },
  removeItem: k => { storage.delete(k) },
}

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const artifact = new URL(manifest.exports['./client'], import.meta.url)
runInNewContext(readFileSync(artifact, 'utf8'), {
  window: { __ModuleLoader__: { load(entry) { registration = entry } } },
  localStorage,
  document: { createElement: () => ({ remove() {} }), head: { append(style) { markerStyle = style } } },
  CSS: { escape: value => value },
}, { filename: artifact.pathname })
assert.equal(registration.id, manifest.name)
const { apply, inject, name } = registration.factory(specifier => {
  assert.fail(`Unexpected browser dependency: ${specifier}`)
})

/** Mock Host registry: ordered rows plus the observable the plugin subscribes to. */
function makeWorkspaces(ids) {
  const items = ids.map(workspaceId => ({ workspaceId, path: `/p/${workspaceId}`, title: workspaceId }))
  const subscribers = new Set()
  const emit = () => { for (const fn of subscribers) fn() }
  return {
    get items() { return items },
    order: () => items.map(item => item.workspaceId),
    list: {
      getSnapshot: () => ({ items, archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null }),
      subscribe: (fn) => { subscribers.add(fn); return () => { subscribers.delete(fn) } },
    },
    /** Host-side move, then republish; mirrors `insertBefore` on IWorkspaces. */
    async insertBefore(id, beforeWorkspaceId) {
      const order = items.map(item => item.workspaceId)
      const from = order.indexOf(id)
      assert.ok(from >= 0, `unknown workspace ${id}`)
      const [row] = items.splice(from, 1)
      const at = beforeWorkspaceId === undefined ? items.length : order.indexOf(beforeWorkspaceId)
      assert.ok(at >= 0, `unknown anchor ${beforeWorkspaceId}`)
      items.splice(beforeWorkspaceId === undefined ? items.length : at > from ? at - 1 : at, 0, row)
      emit()
    },
    /** Simulate the Host prepending a newly registered workspace. */
    prepend(id) {
      items.unshift({ workspaceId: id, path: `/p/${id}`, title: id })
      emit()
    },
  }
}

function makeContext(workspaces) {
  const registrations = []
  const listeners = new Set()
  const dictionaries = new Map()
  let language = 'zh'
  return {
    registrations,
    setLanguage(next) {
      language = next
      for (const listener of listeners) listener()
    },
    locale: {
      register(namespace, dict) {
        dictionaries.set(namespace, dict)
        return () => { dictionaries.delete(namespace) }
      },
      bind(namespace) {
        return (key, params) => {
          const dict = dictionaries.get(namespace)
          const template = (dict[language] ?? dict.en)[key]
          return params ? template.replace('{name}', () => params.name) : template
        }
      },
      subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    workspaces,
    contextMenus: {
      register(input) {
        registrations.push(input)
        return () => { registrations.splice(registrations.indexOf(input), 1) }
      },
    },
    effect(callback) { return callback() },
  }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

test('pinned workspace moves to the head of the registry order', async () => {
  storage.clear()
  const workspaces = makeWorkspaces(['a', 'b', 'c'])
  const ctx = makeContext(workspaces)
  apply(ctx)
  await settle()

  const menu = ctx.registrations.find(r => r.target === 'workspace')
  assert.ok(menu, 'workspace context menu registered')
  const [action] = menu.resolve({ workspaceId: 'c', path: '/p/c', displayTitle: 'c' })
  assert.match(action.label, /置顶/)
  action.run()
  await settle()

  assert.deepEqual(workspaces.order(), ['c', 'a', 'b'])
})

test('a newly created workspace does not displace the pin', async () => {
  storage.clear()
  const workspaces = makeWorkspaces(['a', 'b'])
  const ctx = makeContext(workspaces)
  apply(ctx)
  await settle()

  const menu = ctx.registrations.find(r => r.target === 'workspace')
  menu.resolve({ workspaceId: 'b', path: '/p/b', displayTitle: 'b' })[0].run()
  await settle()
  assert.deepEqual(workspaces.order(), ['b', 'a'])

  workspaces.prepend('new')
  await settle()
  await settle()

  assert.deepEqual(workspaces.order(), ['b', 'new', 'a'])
})

test('unpinning stops enforcing that row', async () => {
  storage.clear()
  const workspaces = makeWorkspaces(['a', 'b'])
  const ctx = makeContext(workspaces)
  apply(ctx)
  await settle()

  const menu = ctx.registrations.find(r => r.target === 'workspace')
  menu.resolve({ workspaceId: 'b', path: '/p/b', displayTitle: 'b' })[0].run()
  await settle()
  const [unpin] = menu.resolve({ workspaceId: 'b', path: '/p/b', displayTitle: 'b' })
  assert.match(unpin.label, /取消置顶/)
  unpin.run()
  await settle()

  workspaces.prepend('new')
  await settle()
  await settle()

  assert.deepEqual(workspaces.order(), ['new', 'b', 'a'])
})

test('language changes update the menu and marker while preserving the pin', async () => {
  storage.clear()
  const workspaces = makeWorkspaces(['a', 'b'])
  const ctx = makeContext(workspaces)
  apply(ctx)
  const [menu] = ctx.registrations
  const action = () => menu.resolve({ workspaceId: 'b', displayTitle: 'Planning' })[0]

  ctx.setLanguage('en')
  assert.equal(action().label, 'Pin “Planning”')
  await action().run()
  assert.equal(action().label, 'Unpin “Planning”')
  assert.equal(action().failureLabel, 'Could not sync pinned workspace order')
  assert.match(markerStyle.textContent, /"📌" \/ "Pinned"/)

  ctx.setLanguage('zh')
  assert.equal(action().label, '取消置顶「Planning」')
  assert.match(markerStyle.textContent, /"📌" \/ "已置顶"/)
  assert.deepEqual(workspaces.order(), ['b', 'a'])
  await action().run()
  assert.equal(markerStyle.textContent, '')
})

test('the browser bundle registers all eight JSON message dictionaries', () => {
  storage.clear()
  const ctx = makeContext(makeWorkspaces([]))
  apply(ctx)
  const translate = ctx.locale.bind(manifest.name)
  const keys = ['failure', 'pin', 'pinned', 'unpin']

  for (const language of ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh']) {
    const file = new URL(manifest.exports['./locale/*.json'].replace('*', language), import.meta.url)
    const { messages } = JSON.parse(readFileSync(file, 'utf8'))
    assert.deepEqual(Object.keys(messages).sort(), keys, language)
    assert.ok(messages.pin.includes('{name}') && messages.unpin.includes('{name}'), language)
    ctx.setLanguage(language)
    for (const key of keys) {
      assert.ok(typeof messages[key] === 'string' && messages[key].trim(), `${language}/${key}`)
      assert.equal(translate(key), messages[key], `${language}/${key}`)
    }
  }
})

test('plugin declares its service dependencies', () => {
  assert.equal(name, 'dsh-workspace-pins')
  assert.deepEqual(Array.from(inject), ['contextMenus', 'workspaces', 'locale'])
})
