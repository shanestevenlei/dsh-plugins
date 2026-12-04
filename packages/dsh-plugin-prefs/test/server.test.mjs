import assert from 'node:assert/strict'
import test from 'node:test'

import { definePrefs } from '../dist/server.js'

const fields = {
  mode: { type: 'enum', values: ['icons', 'list'], default: 'icons', description: 'Browsing style.' },
  columns: { type: 'number', default: 4, min: 2, max: 6 },
  order: { type: 'string[]', default: ['seed'] },
  enabled: { type: 'boolean', default: true },
  label: { type: 'string', default: 'grid' },
}

test('every declared field is volatile, so the Host accepts writes to it', () => {
  const schema = definePrefs(fields, { version: 2 })
  const names = Object.keys(schema.dict)
  assert.deepEqual(names, ['schemaVersion', 'mode', 'columns', 'order', 'enabled', 'label'])
  for (const [name, field] of Object.entries(schema.dict)) {
    assert.equal(field.meta.volatile, true, `${name} is not volatile`)
  }
})

test('the declared version is stored in the document, not in a field name', () => {
  const resolved = definePrefs(fields, { version: 3 })({})
  assert.equal(resolved.schemaVersion.get(), 3)
  assert.equal(definePrefs(fields)({}).schemaVersion.get(), 1)
})

test('declared defaults come back for an empty document', () => {
  const resolved = definePrefs(fields)({})
  assert.equal(resolved.mode.get(), 'icons')
  assert.equal(resolved.columns.get(), 4)
  assert.deepEqual(resolved.order.get(), ['seed'])
  assert.equal(resolved.enabled.get(), true)
  assert.equal(resolved.label.get(), 'grid')
})

test('the Host schema rejects what the client repair would clamp', () => {
  const schema = definePrefs(fields)
  assert.throws(() => schema({ columns: 99 }), /expected number <= 6/)
  assert.throws(() => schema({ mode: 'nonsense' }), /expected "icons" \| "list"/)
})

test('a description lands on the section and on its field', () => {
  const schema = definePrefs(fields, { description: 'Sidebar entry layout.' })
  assert.equal(schema.meta.description, 'Sidebar entry layout.')
  assert.equal(schema.dict.mode.meta.description, 'Browsing style.')
})
