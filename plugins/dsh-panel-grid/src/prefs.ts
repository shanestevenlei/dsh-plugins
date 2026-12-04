/**
 * One declaration of the grid preferences, shared by the Host schema, the
 * browser store, and the settings UI. The field names are the storage layout:
 * renaming one is a breaking change and needs a version bump plus a migration.
 */

import type { Fields, PrefsSpec } from 'dsh-plugin-prefs'
import { CACHE_PREFIX, VERSION_FIELD } from 'dsh-plugin-prefs/types'

/** Host namespace of these preferences; it must equal this plugin's entry id. */
export const PREF_NAMESPACE = 'dsh-panel-grid'

/** Written by versions up to 0.1.0, before preferences moved to the profile. */
const LEGACY_KEYS = ['dsh-panel-grid:preferences', 'dsh-panel-grid:preferences.v1'] as const

export const PANEL_FIELDS = {
  mode: {
    type: 'enum',
    values: ['icons', 'list'],
    default: 'icons',
    description: 'Show panel entries as an icon grid or as a labelled list.',
  },
  tiling: {
    type: 'enum',
    values: ['auto', 'fixed'],
    default: 'fixed',
    description: 'Fill the sidebar width with as many columns as fit, or use the chosen count.',
  },
  columns: {
    type: 'number',
    default: 4,
    min: 2,
    max: 6,
    description: 'Icon columns while tiling is fixed.',
  },
  sort: {
    type: 'enum',
    values: ['auto', 'manual'],
    default: 'auto',
    description: 'Keep the Host order, or the order arranged in settings.',
  },
  order: {
    type: 'string[]',
    default: [],
    description: 'Panel ids in the order arranged in settings.',
  },
} as const satisfies Fields

/** Preferences of the panel grid. */
export type PanelPreferences = {
  mode: 'icons' | 'list'
  tiling: 'auto' | 'fixed'
  columns: number
  sort: 'auto' | 'manual'
  order: readonly string[]
}

/**
 * Read the layout an earlier version stored in this origin's localStorage.
 *
 * @returns fields to import, or undefined when nothing usable is left.
 */
export function readLegacyPreferences(): Record<string, unknown> | undefined {
  let storage: Storage | undefined
  try {
    storage = globalThis.localStorage
  } catch {
    return undefined
  }
  for (const key of LEGACY_KEYS) {
    let document: unknown
    try {
      const raw = storage?.getItem(key)
      document = raw === null || raw === undefined ? undefined : JSON.parse(raw)
    } catch {
      continue
    }
    if (document === null || typeof document !== 'object') continue
    const holder = document as Record<string, unknown>
    const shaped = holder.preferences !== null && typeof holder.preferences === 'object'
      ? holder.preferences as Record<string, unknown>
      : holder
    // A document written by a later layout is that build's business.
    if (typeof holder.schemaVersion === 'number' && holder.schemaVersion > 1) continue
    const columns = shaped.columns
    const imported: Record<string, unknown> = {}
    if (shaped.mode === 'list' || shaped.mode === 'icons') imported.mode = shaped.mode
    if (shaped.sort === 'manual' || shaped.sort === 'auto') imported.sort = shaped.sort
    if (Array.isArray(shaped.order)) imported.order = shaped.order
    if (columns === 'auto') imported.tiling = 'auto'
    else if (typeof columns === 'number' && Number.isFinite(columns)) {
      imported.tiling = 'fixed'
      imported.columns = columns
    }
    if (Object.keys(imported).length > 0) return imported
  }
  return undefined
}

/** Remove the copies an earlier version left in this origin's localStorage. */
export function forgetLegacyPreferences(): void {
  let storage: Storage | undefined
  try {
    storage = globalThis.localStorage
  } catch {
    return
  }
  for (const key of LEGACY_KEYS) {
    try {
      storage?.removeItem(key)
    } catch { /* A locked store keeps a stale key that no longer wins. */ }
  }
}

/** Declaration handed to the browser store and the Host schema alike. */
export const PANEL_PREFS: PrefsSpec<typeof PANEL_FIELDS> = {
  namespace: PREF_NAMESPACE,
  fields: PANEL_FIELDS,
  version: 1,
  adopt: readLegacyPreferences,
  adoptCleanup: forgetLegacyPreferences,
}

/** Local frame cache; disposable, and never the source of truth. */
export const PANEL_CACHE_KEY = `${CACHE_PREFIX}${PREF_NAMESPACE}`

/** Field holding the stored layout version. */
export { VERSION_FIELD }
