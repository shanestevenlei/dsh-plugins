/**
 * Defaults and repair for declared fields. Everything here is total: a hostile,
 * truncated, or forwarded value becomes a valid one instead of an exception.
 */

import type { FieldSpec, Fields, Values } from './types.ts'

/** Declared default of one field, copied so arrays cannot be shared by reference. */
export function defaultValue(spec: FieldSpec): unknown {
  return spec.type === 'string[]' ? [...spec.default] : spec.default
}

/** Declared defaults of every field. */
export function defaultsOf<F extends Fields>(fields: F): Values<F> {
  const result: Record<string, unknown> = {}
  for (const [key, spec] of Object.entries(fields)) result[key] = defaultValue(spec)
  return result as Values<F>
}

/** Repair one field value, falling back to its declaration. */
export function repairValue(spec: FieldSpec, raw: unknown): unknown {
  switch (spec.type) {
    case 'boolean':
      return typeof raw === 'boolean' ? raw : spec.default
    case 'number': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return spec.default
      const minimum = spec.min ?? Number.NEGATIVE_INFINITY
      const maximum = spec.max ?? Number.POSITIVE_INFINITY
      return Math.min(maximum, Math.max(minimum, raw))
    }
    case 'enum':
      return spec.values.includes(raw as string) ? raw : spec.default
    case 'string':
      return typeof raw === 'string' ? raw : spec.default
    case 'string[]':
      return Array.isArray(raw)
        ? [...new Set(raw.filter((item): item is string => typeof item === 'string' && item.length > 0))]
        : [...spec.default]
  }
}

/** Repair every declared field, ignoring unknown keys. */
export function repairAll<F extends Fields>(
  fields: F,
  raw: unknown,
  normalize?: (raw: Record<string, unknown>, defaults: Values<F>) => Values<F>,
): Values<F> {
  const input = raw !== null && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const repaired: Record<string, unknown> = {}
  for (const [key, spec] of Object.entries(fields)) repaired[key] = repairValue(spec, input[key])
  if (normalize === undefined) return repaired as Values<F>
  const defaults = defaultsOf(fields)
  try {
    return normalize(repaired, defaults)
  } catch {
    return defaults
  }
}

/** Whether two resolved values are equal field by field. */
export function sameValues(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    const left = a[key]
    const right = b[key]
    if (Array.isArray(left) || Array.isArray(right)) {
      if (!Array.isArray(left) || !Array.isArray(right)) return false
      if (left.length !== right.length || left.some((item, index) => item !== right[index])) return false
    } else if (!Object.is(left, right)) return false
  }
  return true
}
