/**
 * Version planning. A document carries its own version, so the version chain
 * never touches the storage location and an older build can recognise a newer
 * document instead of overwriting it.
 */

import type { Fields, PrefsSpec } from './types.ts'
import { VERSION_FIELD } from './types.ts'

/** What one stored document means to this build. */
export interface Plan {
  /** Version this build writes. */
  readonly version: number
  /**
   * `current` already matches, `migrated` was upgraded in memory and should be
   * written back once, `newer` came from a build ahead of this one and must not
   * be written back.
   */
  readonly outcome: 'current' | 'migrated' | 'newer'
  /** Document after the chain ran, without repair. */
  readonly raw: Record<string, unknown>
}

/** Read the stored version; a document without one predates versioning. */
export function storedVersion(raw: unknown, version: number): number {
  const value = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>)[VERSION_FIELD] : undefined
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : version
}

/** Plan the upgrade path for one stored document. */
export function planMigration<F extends Fields>(spec: PrefsSpec<F>, source: unknown): Plan {
  const version = spec.version ?? 1
  const raw = source !== null && typeof source === 'object' ? { ...source as Record<string, unknown> } : {}
  const stored = storedVersion(raw, version)
  if (stored > version) return { version, outcome: 'newer', raw }
  if (stored === version) return { version, outcome: 'current', raw }

  let current = raw
  for (let step = stored; step < version; step += 1) {
    const migrate = spec.migrate?.[step]
    // A missing step leaves the document as it is; repair fills what the
    // current layout needs, so a partial chain degrades instead of failing.
    if (migrate === undefined) continue
    current = migrate(current)
  }
  current[VERSION_FIELD] = version
  return { version, outcome: 'migrated', raw: current }
}
