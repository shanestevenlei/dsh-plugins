import assert from 'node:assert/strict'
import test from 'node:test'

import { defaultValue, defaultsOf, repairAll, repairValue, sameValues } from '../dist/fields.js'
import { planMigration, storedVersion } from '../dist/version.js'

const fields = {
  mode: { type: 'enum', values: ['icons', 'list'], default: 'icons' },
  columns: { type: 'number', default: 4, min: 2, max: 6 },
  ratio: { type: 'number', default: 0.5 },
  order: { type: 'string[]', default: ['a'] },
  enabled: { type: 'boolean', default: true },
  label: { type: 'string', default: 'grid' },
}

test('defaults are copied, never shared with the declaration', () => {
  const first = defaultValue(fields.order)
  first.push('b')
  assert.deepEqual(fields.order.default, ['a'])
  const defaults = defaultsOf(fields)
  defaults.order.push('c')
  assert.deepEqual(defaultsOf(fields).order, ['a'])
})

test('every declared type repairs instead of throwing', () => {
  assert.equal(repairValue(fields.columns, 99), 6)
  assert.equal(repairValue(fields.columns, -1), 2)
  assert.equal(repairValue(fields.columns, Number.NaN), 4)
  assert.equal(repairValue(fields.columns, '5'), 4)
  assert.equal(repairValue(fields.mode, 'list'), 'list')
  assert.equal(repairValue(fields.mode, 'nonsense'), 'icons')
  assert.equal(repairValue(fields.enabled, false), false)
  assert.equal(repairValue(fields.enabled, 'false'), true)
  assert.equal(repairValue(fields.label, 7), 'grid')
  assert.deepEqual(repairValue(fields.order, ['a', 'a', '', 3]), ['a'])
  assert.deepEqual(repairValue(fields.order, 'a'), ['a'])
})

test('repairAll drops unknown keys and tolerates a hostile document', () => {
  assert.deepEqual(repairAll(fields, { columns: 3, extra: true }), {
    mode: 'icons', columns: 3, ratio: 0.5, order: ['a'], enabled: true, label: 'grid',
  })
  for (const hostile of [null, undefined, 12, 'x', []]) {
    assert.deepEqual(repairAll(fields, hostile).columns, 4)
  }
})

test('a normalize hook may shape values but cannot break the store', () => {
  const normalized = repairAll(fields, { columns: 2 }, (raw, defaults) => ({
    ...defaults,
    ...raw,
    order: [...raw.order, 'normalized'],
  }))
  assert.deepEqual(normalized.order, ['a', 'normalized'])

  const rescued = repairAll(fields, { columns: 2 }, () => { throw new Error('bad hook') })
  assert.deepEqual(rescued, defaultsOf(fields))
})

test('equality sees arrays field by field', () => {
  assert.equal(sameValues({ a: 1, b: ['x'] }, { a: 1, b: ['x'] }), true)
  assert.equal(sameValues({ a: 1, b: ['x'] }, { a: 1, b: ['y'] }), false)
  assert.equal(sameValues({ a: 1, b: ['x'] }, { a: 1, b: ['x', 'y'] }), false)
  assert.equal(sameValues({ a: 1 }, { a: 1, b: undefined }), true)
})

test('a document without a version counts as this build', () => {
  assert.equal(storedVersion({}, 3), 3)
  assert.equal(storedVersion({ schemaVersion: 2 }, 3), 2)
  assert.equal(storedVersion({ schemaVersion: 'x' }, 3), 3)
  assert.equal(storedVersion(undefined, 1), 1)
})

test('the chain runs only the steps between the stored and current version', () => {
  const ran = []
  const spec = {
    namespace: 'demo',
    fields,
    version: 3,
    migrate: {
      1: raw => { ran.push(1); return { ...raw, mode: 'list' } },
      2: raw => { ran.push(2); return { ...raw, columns: 5 } },
    },
  }
  const plan = planMigration(spec, { schemaVersion: 1, mode: 'icons' })
  assert.deepEqual(ran, [1, 2])
  assert.equal(plan.outcome, 'migrated')
  assert.equal(plan.raw.mode, 'list')
  assert.equal(plan.raw.columns, 5)
  assert.equal(plan.raw.schemaVersion, 3)
})

test('a missing step degrades instead of failing', () => {
  const spec = { namespace: 'demo', fields, version: 2, migrate: {} }
  const plan = planMigration(spec, { schemaVersion: 1, columns: 3 })
  assert.equal(plan.outcome, 'migrated')
  assert.equal(plan.raw.columns, 3)
  assert.equal(plan.raw.schemaVersion, 2)
})

test('a newer document is recognised and left untouched', () => {
  const plan = planMigration({ namespace: 'demo', fields, version: 1 }, { schemaVersion: 4, columns: 2 })
  assert.equal(plan.outcome, 'newer')
  assert.deepEqual(plan.raw, { schemaVersion: 4, columns: 2 })
})
