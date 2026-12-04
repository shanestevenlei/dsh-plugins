/**
 * The Host side of a preference namespace. Declaring the fields here is what
 * makes them writable: the Host only accepts writes to declared volatile
 * fields, and reads the schema from the module that runs the plugin.
 */

import z from '@deepseek-ai/schemastery'
import { VERSION_FIELD, type Fields } from './types.ts'

/** Declaration options shared by every namespace of one plugin. */
export interface DefineOptions {
  /** Current schema version; bump only on a breaking layout change. */
  readonly version?: number
  /** Sentence the Host shows for the whole preference section. */
  readonly description?: string
}

/**
 * Build the volatile Host schema for one set of declared fields.
 *
 * @param fields - preference declarations, the same object handed to the client.
 * @param options - version and section description.
 * @returns a schemastery object suitable for `static Config`.
 */
export function definePrefs<F extends Fields>(fields: F, options: DefineOptions = {}): z<unknown> {
  const shape: Record<string, unknown> = {
    [VERSION_FIELD]: z.number()
      .default(options.version ?? 1)
      .description('Stored preference layout version; written by the plugin, never by hand.')
      .volatile(),
  }
  for (const [name, spec] of Object.entries(fields)) {
    let field: any
    switch (spec.type) {
      case 'boolean':
        field = z.boolean().default(spec.default)
        break
      case 'number': {
        let number = z.number()
        if (spec.min !== undefined) number = number.min(spec.min)
        if (spec.max !== undefined) number = number.max(spec.max)
        field = number.default(spec.default)
        break
      }
      case 'enum':
        field = z.union(spec.values).default(spec.default)
        break
      case 'string':
        field = z.string().default(spec.default)
        break
      case 'string[]':
        field = z.array(z.string()).default([...spec.default])
        break
    }
    if (spec.description !== undefined) field = field.description(spec.description)
    shape[name] = field.volatile()
  }
  let schema: any = z.object(shape)
  if (options.description !== undefined) schema = schema.description(options.description)
  return schema as z<unknown>
}
