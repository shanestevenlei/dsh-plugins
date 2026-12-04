import assert from 'node:assert/strict'
import test from 'node:test'
import { defineLocales } from '../dist/index.js'
import { installLocales } from '../dist/client.js'

const en = { messages: { title: 'Panel Grid' } }
const zh = { messages: { title: '入口网格' } }

test('dictionary validation identifies missing and unexpected keys', () => {
  assert.throws(
    () => defineLocales('demo', en, { zh: { messages: { typo: '入口网格' } } }),
    /demo\/zh: missing keys \[title\], extra keys \[typo\]/,
  )
})

test('DSH owns translation, change notifications and plugin cleanup', () => {
  let active = 'en'
  let revision = 0
  let tables
  let cleanup
  const listeners = new Set()
  const ctx = {
    effect(install) { cleanup = install() },
    locale: {
      register(namespace, dictionaries) {
        assert.equal(namespace, 'demo')
        tables = dictionaries
        return () => { tables = undefined }
      },
      bind() { return key => tables[active][key] },
      getSnapshot: () => ({ active, revision }),
      subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
  }
  const i18n = installLocales(ctx, defineLocales('demo', en, { zh }))
  assert.equal(i18n.t('title'), 'Panel Grid')
  assert.equal(i18n.getSnapshot(), 0)
  let notifications = 0
  const unsubscribe = i18n.subscribe(() => { notifications += 1 })
  active = 'zh'
  revision += 1
  for (const listener of listeners) listener()
  assert.equal(notifications, 1)
  assert.equal(i18n.getSnapshot(), 1)
  assert.equal(i18n.t('title'), '入口网格')
  unsubscribe()
  assert.equal(listeners.size, 0)
  cleanup()
  assert.equal(tables, undefined)
})
