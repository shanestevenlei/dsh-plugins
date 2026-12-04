/**
 * Panel layout state. Preferences live in the profile through the shared
 * preference store; window width and the Host panel list stay in memory
 * because they describe this window, not the person.
 */

import type { Prefs } from 'dsh-plugin-prefs'
import type { PANEL_FIELDS, PanelPreferences } from './prefs.ts'

export type Columns = number | 'auto'
export type Panel = { id: string; label: string; pinned: boolean }

type Preferences = {
  mode: 'icons' | 'list'
  columns: Columns
  sort: 'auto' | 'manual'
  order: readonly string[]
}

type ModelOptions = {
  prefs: Prefs<typeof PANEL_FIELDS>
  useSyncExternalStore?: typeof import('react').useSyncExternalStore
}

/** Icon cell and its gap; the sidebar measures itself in these steps. */
const CELL = 36
const GAP = 4

/** How many 36px cells fit in an available width. */
export function effectiveColumns(columns: Columns, availableWidth: number): number {
  const fits = Math.max(1, Math.floor((availableWidth + GAP) / (CELL + GAP)))
  return columns === 'auto' ? fits : Math.min(columns, fits)
}

function snapshot<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next: T) {
      if (Object.is(value, next)) return
      value = next
      listeners.forEach(listener => listener())
    },
  }
}

/** Project stored fields onto the shape the sidebar and settings read. */
function derive(stored: PanelPreferences): Preferences {
  return {
    mode: stored.mode,
    columns: stored.tiling === 'auto' ? 'auto' : stored.columns,
    sort: stored.sort,
    order: stored.order,
  }
}

/** Project one UI edit onto stored fields. */
function toFields(patch: Partial<Preferences>): Partial<PanelPreferences> {
  const fields: Partial<PanelPreferences> = {}
  if (patch.mode !== undefined) fields.mode = patch.mode
  if (patch.sort !== undefined) fields.sort = patch.sort
  if (patch.order !== undefined) fields.order = [...patch.order]
  if (patch.columns !== undefined) {
    if (patch.columns === 'auto') fields.tiling = 'auto'
    else {
      fields.tiling = 'fixed'
      fields.columns = patch.columns
    }
  }
  return fields
}

function samePreferences(a: Preferences, b: Preferences): boolean {
  return a.mode === b.mode && a.columns === b.columns && a.sort === b.sort
    && a.order.length === b.order.length && a.order.every((id, index) => id === b.order[index])
}

export type Model = ReturnType<typeof createModel>

export function createModel({ prefs, useSyncExternalStore = (_, getSnapshot) => getSnapshot() }: ModelOptions) {
  const preferences = snapshot(derive(prefs.read()))
  const width = snapshot(216)
  const panels = snapshot<readonly Panel[]>([])
  const more = snapshot(false)
  let hostPanels: readonly Panel[] = []
  let pinAction: ((id: string, pinned: boolean) => void) | null = null

  function refresh() {
    const next = derive(prefs.read())
    if (samePreferences(preferences.get(), next)) return
    preferences.set(next)
    syncPanels()
  }

  function syncPanels() {
    const { sort, order } = preferences.get()
    const rank = new Map(order.map((id, index) => [id, index]))
    const next = sort === 'auto' ? hostPanels : [...hostPanels].sort((a, b) => (
      (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length)
    ))
    const previous = panels.get()
    if (previous.length === next.length && previous.every((panel, index) => {
      const candidate = next[index]
      return panel.id === candidate.id && panel.label === candidate.label && panel.pinned === candidate.pinned
    })) return
    panels.set(next)
  }

  function update(patch: Partial<Preferences>) {
    void prefs.update(toFields(patch))
    refresh()
  }

  function move(id: string, targetId: string, after = false) {
    const visible = panels.get().map(panel => panel.id)
    if (preferences.get().sort !== 'manual' || id === targetId || !visible.includes(id) || !visible.includes(targetId)) return
    const order = [...new Set([...preferences.get().order, ...visible])].filter(panelId => panelId !== id)
    order.splice(order.indexOf(targetId) + Number(after), 0, id)
    update({ order })
  }

  // A write from this page, another page, or the Host document lands here.
  prefs.subscribe(() => { refresh() })

  return {
    getPreferences: preferences.get,
    getPanels: panels.get,
    usePreferences: () => useSyncExternalStore(preferences.subscribe, preferences.get),
    usePanels: () => useSyncExternalStore(panels.subscribe, panels.get),
    useWidth: () => useSyncExternalStore(width.subscribe, width.get),
    useHasMore: () => useSyncExternalStore(more.subscribe, more.get),
    subscribePreferences: preferences.subscribe,
    update,
    reset: () => {
      void prefs.reset()
      refresh()
    },
    move,
    setWidth(pixels: number) { if (Number.isFinite(pixels) && pixels > 0) width.set(Math.floor(pixels)) },
    setPanels(next: readonly Panel[]) { hostPanels = next; syncPanels() },
    setHasMore: more.set,
    bindPinAction(action: typeof pinAction) { pinAction = action },
    setPinned: (id: string, pinned: boolean) => pinAction?.(id, pinned),
  }
}
