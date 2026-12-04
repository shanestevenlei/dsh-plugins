/**
 * Browser entry: wire one namespace to the Host settings document, with
 * localStorage serving the first frame. The Host document is authoritative
 * because it lives in the profile on disk, so it survives a changed `dsh web`
 * port, a cleared site, and the desktop shell's separate origin.
 */

import { createPrefs, type PrefsCache, type PrefsPort } from './store.ts'
import { CACHE_PREFIX, type Fields, type Prefs, type PrefsSpec } from './types.ts'

/** One atomic settings operation. */
export interface SettingsPathOp {
  readonly op: 'set' | 'unset'
  readonly path: readonly string[]
  readonly value?: unknown
}

/** The Host settings form this store writes through. */
export interface ConfigFormLike {
  getSnapshot(): {
    readonly status: 'loading' | 'ready' | 'unavailable' | string
    readonly value: unknown
    readonly user?: unknown
    readonly writable: boolean
  }
  subscribe(listener: () => void): () => void
  mutate(ops: readonly SettingsPathOp[]): Promise<boolean>
}

/** The part of the Host client context this package needs. */
export interface PrefsContext {
  readonly configForms?: { get<T = unknown>(namespace: string): ConfigFormLike }
}

/** Opening options. */
export interface OpenOptions {
  /** Window that merges rapid edits into one Host write. Defaults to 200 ms. */
  readonly debounceMs?: number
  /** Serve the first frame from localStorage. Defaults to true. */
  readonly cache?: boolean
}

function plain(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

/** localStorage-backed frame cache; absent in a locked-down or non-browser page. */
function localCache(key: string): PrefsCache | undefined {
  let storage: Storage | undefined
  try {
    storage = globalThis.localStorage
  } catch { /* A refused localStorage changes nothing but the first frame. */ }
  if (storage === undefined) return undefined
  return {
    read() {
      try {
        const raw = storage!.getItem(key)
        return raw === null ? undefined : JSON.parse(raw)
      } catch {
        return undefined
      }
    },
    write(value) {
      try {
        storage!.setItem(key, JSON.stringify(value))
      } catch { /* Quota or a readonly store costs the next first frame only. */ }
    },
  }
}

/** A port that answers nothing and accepts nothing: the in-memory fallback. */
function memoryPort(): PrefsPort {
  return {
    read: () => ({ value: undefined, writable: false }),
    subscribe: () => () => {},
    write: async () => false,
    clear: async () => false,
  }
}

/**
 * Open one namespace's preferences over the Host settings document.
 *
 * @param ctx - plugin context exposing `configForms`.
 * @param spec - namespace, fields, version, and optional repair or migration.
 * @param options - coalescing window and cache switch.
 * @returns the live preferences of this namespace.
 */
export function openPrefs<F extends Fields>(
  ctx: PrefsContext,
  spec: PrefsSpec<F>,
  options: OpenOptions = {},
): Prefs<F> {
  const form = ctx.configForms?.get<Record<string, unknown>>(spec.namespace)
  const port: PrefsPort = form === undefined ? memoryPort() : {
    read() {
      const snapshot = form.getSnapshot()
      if (snapshot.status !== 'ready') return undefined
      return { value: plain(snapshot.value), writable: snapshot.writable }
    },
    subscribe: listener => form.subscribe(listener),
    write(fields) {
      const ops = Object.entries(fields)
        .map(([name, value]) => ({ op: 'set' as const, path: [name], value }))
      return ops.length === 0 ? Promise.resolve(true) : form.mutate(ops)
    },
    clear(fields) {
      const ops = fields.map(name => ({ op: 'unset' as const, path: [name] }))
      return ops.length === 0 ? Promise.resolve(true) : form.mutate(ops)
    },
  }
  return createPrefs(spec, port, {
    cache: options.cache === false ? undefined : localCache(`${CACHE_PREFIX}${spec.namespace}`),
    debounceMs: options.debounceMs ?? 200,
  })
}
