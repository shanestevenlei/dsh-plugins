/**
 * Declared preference fields, the value shapes they imply, and the object a
 * consumer receives from {@link import('./client.ts').openPrefs}.
 */

/** One declared preference field. */
export type FieldSpec =
  | { readonly type: 'boolean'; readonly default: boolean; readonly description?: string }
  | {
    readonly type: 'number'
    readonly default: number
    readonly min?: number
    readonly max?: number
    readonly description?: string
  }
  | { readonly type: 'string'; readonly default: string; readonly description?: string }
  | {
    readonly type: 'enum'
    readonly values: readonly string[]
    readonly default: string
    readonly description?: string
  }
  | { readonly type: 'string[]'; readonly default: readonly string[]; readonly description?: string }

/** Field names mapped to their declarations. */
export type Fields = Readonly<Record<string, FieldSpec>>

/** TypeScript value one field declaration carries. */
export type FieldValue<S extends FieldSpec> =
  S extends { readonly type: 'boolean' } ? boolean
    : S extends { readonly type: 'number' } ? number
      : S extends { readonly type: 'enum'; readonly values: readonly (infer V)[] } ? V
        : S extends { readonly type: 'string' } ? string
          : S extends { readonly type: 'string[]' } ? readonly string[]
            : never

/** Every declared field, resolved. */
export type Values<F extends Fields> = { readonly [K in keyof F]: FieldValue<F[K]> }

/** A partial edit accepted by {@link Prefs.update}. */
export type Patch<F extends Fields> = { readonly [K in keyof F]?: FieldValue<F[K]> }

/**
 * Field holding the stored schema version. It lives inside the preference
 * document, so upgrading the layout never renames the storage location, and a
 * build that meets a newer document can recognise it and stay read-only.
 */
export const VERSION_FIELD = 'schemaVersion'

/** Cache keys stay outside the version chain: the cache is disposable. */
export const CACHE_PREFIX = 'dsh-prefs:cache:'

/** Why a preference value changed. */
export type ChangeReason =
  /** The local page changed it. */
  | 'local'
  /** The Host document was read for the first time, or replaced by it. */
  | 'hydrated'
  /** Another page sharing the same profile changed it. */
  | 'external'

/** One published change. */
export interface Change {
  /** What moved the value. */
  readonly reason: ChangeReason
  /** Whether the Host accepted the latest local write. */
  readonly persisted: boolean
}

/** Where the value currently lives. */
export type Status =
  /** No Host document read yet; the cached or default value is served. */
  | 'loading'
  /** The Host document is the source of truth. */
  | 'ready'
  /** The stored document is newer than this build: served but never overwritten. */
  | 'read-only'
  /** No Host backend answered in time; the value stays in memory and the cache. */
  | 'memory'

/** One declared preference namespace. */
export interface PrefsSpec<F extends Fields> {
  /** Host namespace; must equal the profile entry id that declares the fields. */
  readonly namespace: string
  /** Field declarations. */
  readonly fields: F
  /** Current schema version; bump only on a breaking layout change. Defaults to 1. */
  readonly version?: number
  /**
   * Clamp and repair any stored value. Runs for the Host document, the cache,
   * and every local edit, and never throws.
   */
  readonly normalize?: (raw: Record<string, unknown>, defaults: Values<F>) => Values<F>
  /** One pure step per version: `n` upgrades a document written by version `n`. */
  readonly migrate?: Readonly<Record<number, (raw: Record<string, unknown>) => Record<string, unknown>>>
  /**
   * Fields to import from a storage scheme this namespace used before it moved
   * to the Host document. Called at most once, and only while the Host still
   * holds nothing but the declared defaults.
   */
  readonly adopt?: () => Record<string, unknown> | undefined
  /**
   * Runs once an adopted layout reached the Host document, so the copy it came
   * from can be dropped. Never runs when the write was refused.
   */
  readonly adoptCleanup?: () => void
}

/** Settled result of one requested write. */
export interface WriteOutcome {
  /** True once the Host accepted the value; false when it refused or stayed in memory. */
  readonly persisted: boolean
}

/** One namespace's preferences, as a consumer sees them. */
export interface Prefs<F extends Fields> {
  /** Current value. Stable reference until the next change. */
  read(): Values<F>
  /** Observe value changes. */
  subscribe(listener: (value: Values<F>, change: Change) => void): () => void
  /** Apply a partial edit. Resolves once the Host has answered. */
  update(patch: Patch<F>): Promise<WriteOutcome>
  /** Clear every field so the declared defaults apply again. */
  reset(): Promise<WriteOutcome>
  /** Current storage status. */
  status(): Status
  /** Release the Host subscription. */
  dispose(): void
}
