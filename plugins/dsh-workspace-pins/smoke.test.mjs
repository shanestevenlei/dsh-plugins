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
let legacyButton
const listeners = new Map()
const document = {
  createElement(tag) {
    return {
      style: {},
      addEventListener(type, callback) { this[type] = callback },
      remove() { if (tag === 'button' && legacyButton === this) legacyButton = undefined },
      focus() {},
      getBoundingClientRect() { return { width: 100, height: 30 } },
    }
  },
  head: { append(style) { markerStyle = style } },
  body: { append(button) { legacyButton = button } },
  documentElement: { clientWidth: 800, clientHeight: 600 },
  addEventListener(type, callback) { listeners.set(type, callback) },
  removeEventListener(type, callback) { if (listeners.get(type) === callback) listeners.delete(type) },
}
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
  setTimeout,
  clearTimeout,
  document,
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

const legacyKey = 'dsh-workspace-pins.ids.v1'

function makeForm(initialUser = {}, status = 'ready') {
  const subscribers = new Set()
  const form = {
    user: initialUser,
    status,
    getSnapshot: () => ({
      status: form.status,
      writable: true,
      user: form.user,
      value: { schemaVersion: 1, pinnedIds: [], ...form.user },
    }),
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
    ready() {
      form.status = 'ready'
      for (const listener of subscribers) listener()
    },
    async mutate(ops) {
      for (const { path: [key], value } of ops) form.user[key] = structuredClone(value)
      form.ready()
      return true
    },
  }
  return form
}

function makeContext(workspaces, { nativeMenu = true, form = makeForm() } = {}) {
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
    configForms: { get: () => form },
    contextMenus: {
      register(input) {
        registrations.push(input)
        return () => { registrations.splice(registrations.indexOf(input), 1) }
      },
    },
    inject(services, callback) { if (nativeMenu) callback(this) },
    effect(callback) { return callback() },
  }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

test('an older sidebar supports pinning through the workspace row context menu', async () => {
  storage.clear()
  const workspaces = makeWorkspaces(['a', 'b'])
  apply(makeContext(workspaces, { nativeMenu: false }))
  const row = { getAttribute: () => 'workspace:b' }
  const rightClick = () => listeners.get('contextmenu')?.({
    target: { closest: () => row },
    clientX: 20,
    clientY: 30,
    preventDefault() {},
  })

  rightClick()
  assert.match(legacyButton?.textContent ?? '', /置顶/)
  legacyButton.click()
  await settle()
  assert.deepEqual(workspaces.order(), ['b', 'a'])
  assert.equal(legacyButton, undefined)

  rightClick()
  assert.match(legacyButton?.textContent ?? '', /取消置顶/)
  legacyButton.click()
  await settle()
  workspaces.prepend('new')
  await settle()
  assert.deepEqual(workspaces.order(), ['new', 'b', 'a'])
})

test('the native menu takes precedence when its service starts', () => {
  storage.clear()
  const ctx = makeContext(makeWorkspaces(['a']))
  let startNativeMenu
  ctx.inject = (_services, applyMenu) => { startNativeMenu = () => applyMenu(ctx) }
  apply(ctx)
  const rightClick = () => listeners.get('contextmenu')?.({
    target: { closest: () => ({ getAttribute: () => 'workspace:a' }) },
    clientX: 20,
    clientY: 30,
    preventDefault() {},
  })

  rightClick()
  assert.ok(legacyButton)
  startNativeMenu()
  assert.equal(legacyButton, undefined)
  rightClick()
  assert.equal(legacyButton, undefined)
  const [nativeMenu] = ctx.registrations
  assert.match(nativeMenu.resolve({ workspaceId: 'a', displayTitle: 'a' })[0].label, /置顶/)
})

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
  assert.deepEqual(Array.from(inject), ['workspaces', 'locale', 'configForms'])
})


test('imports legacy pins in order after the profile loads', async () => {
  storage.clear()
  storage.set(legacyKey, JSON.stringify(['c', 'b', 'c', false]))
  const form = makeForm({}, 'loading')
  const workspaces = makeWorkspaces(['a', 'b', 'c'])
  apply(makeContext(workspaces, { form }))
  await settle()
  assert.deepEqual(workspaces.order(), ['a', 'b', 'c'])
  form.ready()
  await settle()
  assert.deepEqual(workspaces.order(), ['c', 'b', 'a'])
  assert.deepEqual(form.user, { pinnedIds: ['c', 'b'], schemaVersion: 1 })
  assert.equal(storage.has(legacyKey), false)
})

test('restores profile pins in a browser with empty local storage', async () => {
  storage.clear()
  const form = makeForm()
  const first = makeContext(makeWorkspaces(['a', 'b']), { form })
  apply(first)
  await first.registrations[0].resolve({ workspaceId: 'b', displayTitle: 'b' })[0].run()
  storage.clear()
  const workspaces = makeWorkspaces(['a', 'b'])
  apply(makeContext(workspaces, { form }))
  await settle()
  assert.deepEqual(workspaces.order(), ['b', 'a'])
})

test('an already migrated profile ignores stale legacy pins on a different origin', async () => {
  storage.clear()
  storage.set(legacyKey, JSON.stringify(['b']))
  const workspaces = makeWorkspaces(['a', 'b'])
  apply(makeContext(workspaces, { form: makeForm({ schemaVersion: 1 }) }))
  await settle()
  assert.deepEqual(workspaces.order(), ['a', 'b'])
})
