/**
 * The preference store. Framework-free: a consumer plugs a {@link PrefsPort}
 * in, and this module owns the value, the version chain, the write coalescing,
 * and the status. It never imports React, a Host package, or a DOM global.
 */

import { defaultsOf, repairAll, sameValues } from './fields.ts'
import { planMigration } from './version.ts'
import {
  VERSION_FIELD,
  type Change,
  type ChangeReason,
  type Fields,
  type Patch,
  type Prefs,
  type PrefsSpec,
  type Status,
  type Values,
  type WriteOutcome,
} from './types.ts'

/** Where the authoritative value lives. */
export interface PrefsPort {
  /** Latest Host section, or undefined before the Host answered. */
  read(): { readonly value: Record<string, unknown> | undefined; readonly writable: boolean } | undefined
  /** Observe Host section replacements. */
  subscribe(listener: () => void): () => void
  /** Apply one atomic set of fields; resolves whether the Host accepted it. */
  write(fields: Readonly<Record<string, unknown>>): Promise<boolean>
  /** Drop fields so declared defaults apply again; resolves whether the Host accepted it. */
  clear(fields: readonly string[]): Promise<boolean>
}

/** Disposable local copy that survives a reload but is never authoritative. */
export interface PrefsCache {
  read(): unknown
  write(value: Record<string, unknown>): void
}

/** Store tuning. */
export interface StoreOptions {
  /** Served before the Host answers. Dropped or overwritten at will. */
  readonly cache?: PrefsCache
  /** Window that merges rapid edits into one Host write. Defaults to 120 ms. */
  readonly debounceMs?: number
}

/** Create one namespace's store over an already-resolved port. */
export function createPrefs<F extends Fields>(
  spec: PrefsSpec<F>,
  port: PrefsPort,
  options: StoreOptions = {},
): Prefs<F> {
  const defaults = defaultsOf(spec.fields)
  const version = spec.version ?? 1
  const cache = options.cache
  const debounceMs = options.debounceMs ?? 120
  const listeners = new Set<(value: Values<F>, change: Change) => void>()
  const fieldNames = Object.keys(spec.fields)

  let value: Values<F> = defaults
  let status: Status = 'loading'
  let pending: Record<string, unknown> = {}
  let waiters: Array<(outcome: WriteOutcome) => void> = []
  let timer: ReturnType<typeof setTimeout> | null = null
  let writing: Promise<void> | null = null
  let disposed = false
  let hydrated = false
  let adopted = false

  /** Read the status through a call so control-flow narrowing never hides a change. */
  const statusOf = (): Status => status

  function publish(reason: ChangeReason, persisted: boolean): void {
    for (const listener of [...listeners]) listener(value, { reason, persisted })
  }

  function remember(next: Values<F>): void {
    try {
      cache?.write({ ...next as Record<string, unknown>, [VERSION_FIELD]: version })
    } catch { /* A refused or full cache changes nothing. */ }
  }

  /** Take a Host section as the new truth unless a local write is still ahead of it. */
  function absorb(section: { value: Record<string, unknown> | undefined; writable: boolean } | undefined): void {
    if (disposed || section === undefined) return
    if (section.value === undefined) {
      if (statusOf() === 'loading') status = 'memory'
      return
    }
    const plan = planMigration(spec, section.value)
    if (plan.outcome === 'newer') status = 'read-only'
    else if (!section.writable) status = 'memory'
    else status = 'ready'
    // A pending or in-flight local edit is newer than the section being read.
    if (Object.keys(pending).length > 0 || writing !== null) return
    const next = repairAll(spec.fields, plan.raw, spec.normalize)
    const changed = !sameValues(value as Record<string, unknown>, next as Record<string, unknown>)
    value = next
    remember(next)
    const reason = hydrated ? 'external' : 'hydrated'
    hydrated = true
    if (changed) publish(reason, statusOf() !== 'memory')
    // Persist an upgraded document once, so the chain runs a single time.
    if (plan.outcome === 'migrated' && statusOf() === 'ready') void queue({ ...plan.raw })
    // The first real section is also the first moment an import can be right;
    // a browser client usually reads the form before the Host has answered.
    adoptOnce()
  }

  /**
   * Import preferences left by the storage scheme this namespace used before
   * the Host document. Runs at most once and only into an empty document.
   */
  function adoptOnce(): void {
    if (adopted || spec.adopt === undefined || statusOf() !== 'ready') return
    adopted = true
    if (!sameValues(value as Record<string, unknown>, defaults as Record<string, unknown>)) return
    let imported: Record<string, unknown> | undefined
    try {
      imported = spec.adopt()
    } catch { /* A broken legacy store leaves the defaults in place. */ }
    if (imported === undefined) return
    const next = repairAll(spec.fields, { ...value as Record<string, unknown>, ...imported }, spec.normalize)
    if (sameValues(value as Record<string, unknown>, next as Record<string, unknown>)) return
    const fields: Record<string, unknown> = {}
    for (const name of fieldNames) {
      if (!Object.is((value as Record<string, unknown>)[name], (next as Record<string, unknown>)[name])) {
        fields[name] = (next as Record<string, unknown>)[name]
      }
    }
    value = next
    remember(next)
    publish('hydrated', true)
    // Drop the old copy only once the Host document holds the imported layout.
    void queue(fields).then(({ persisted }) => {
      if (!persisted) return
      try {
        spec.adoptCleanup?.()
      } catch { /* A store that refuses to forget costs nothing but space. */ }
    })
  }

  async function flush(): Promise<void> {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (writing !== null) return writing
    const fields = pending
    const settling = waiters
    pending = {}
    waiters = []
    if (Object.keys(fields).length === 0) {
      for (const settle of settling) settle({ persisted: true })
      return
    }
    writing = (async () => {
      let persisted = false
      try {
        persisted = await port.write({ ...fields, [VERSION_FIELD]: version })
      } catch { /* Transport failures leave the value in memory. */ }
      if (!persisted && statusOf() !== 'read-only') status = 'memory'
      remember(value)
      for (const settle of settling) settle({ persisted })
    })()
    try {
      await writing
    } finally {
      writing = null
    }
    if (Object.keys(pending).length > 0) await flush()
  }

  /** Queue fields for one coalesced Host write and settle when it lands. */
  function queue(fields: Record<string, unknown>): Promise<WriteOutcome> {
    Object.assign(pending, fields)
    const settled = new Promise<WriteOutcome>(resolve => { waiters.push(resolve) })
    if (disposed) return settled
    if (debounceMs <= 0) {
      void flush()
      return settled
    }
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void flush()
    }, debounceMs)
    return settled
  }

  const unsubscribe = port.subscribe(() => { absorb(port.read()) })
  absorb(port.read())
  adoptOnce()
  if (statusOf() === 'loading' && cache !== undefined) {
    value = repairAll(spec.fields, cache.read(), spec.normalize)
  }

  return {
    read: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    update(patch) {
      const previous = value as Record<string, unknown>
      const next = repairAll(spec.fields, { ...previous, ...patch }, spec.normalize)
      const following = next as Record<string, unknown>
      if (sameValues(previous, following)) {
        return Promise.resolve({ persisted: statusOf() !== 'memory' })
      }
      const fields: Record<string, unknown> = {}
      for (const name of fieldNames) {
        if (!Object.is(previous[name], following[name])) fields[name] = following[name]
      }
      value = next
      remember(next)
      publish('local', statusOf() !== 'memory')
      // A newer document belongs to a later build; this one edits in memory only.
      if (statusOf() === 'read-only') return Promise.resolve({ persisted: false })
      return queue(fields)
    },
    async reset() {
      value = defaults
      remember(defaults)
      publish('local', statusOf() !== 'memory')
      if (statusOf() === 'read-only') return { persisted: false }
      try {
        const persisted = await port.clear(fieldNames)
        if (!persisted && statusOf() !== 'read-only') status = 'memory'
        return { persisted }
      } catch {
        if (statusOf() !== 'read-only') status = 'memory'
        return { persisted: false }
      }
    },
    status: () => status,
    dispose() {
      disposed = true
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      unsubscribe()
      listeners.clear()
    },
  }
}
