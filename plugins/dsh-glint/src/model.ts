import type { Position } from './geometry.ts'

const MODES = ['dock', 'fan', 'menu'] as const
export type Mode = typeof MODES[number]
export const ENTRY_ORDER = ['new', 'panels', 'workspaces', 'account', 'sessions', 'preferences'] as const
export type EntryId = typeof ENTRY_ORDER[number]
export const STORAGE_KEY = 'dsh-glint:preferences:v1'
export const LEGACY_STORAGE_KEY = 'dsh-rail-dock:entries:v1'

export interface DockConfig {
  mode: Mode
  entries: Readonly<Record<EntryId, boolean>>
  entryOrder: readonly EntryId[]
  dock?: Position
  button?: Position
}

export const DEFAULT_CONFIG: DockConfig = {
  mode: 'dock',
  entryOrder: ENTRY_ORDER,
  entries: { new: true, panels: true, workspaces: true, account: true, sessions: true, preferences: true },
}

function storedPosition(value: unknown): Position | undefined {
  const position = value as Partial<Position> | null | undefined
  if (!position || typeof position.x !== 'number' || !Number.isFinite(position.x)
    || typeof position.y !== 'number' || !Number.isFinite(position.y)) return
  const { x, y, edge } = position
  if (edge === 'free' || edge === 'left' || edge === 'right' || edge === 'bottom') return { x, y, edge }
}

/** The panel entry carries the host's own panel name so the menu matches the sidebar. */
export function panelEntryLabel(panels: readonly { label: string }[], fallback: string): string {
  const label = panels[0]?.label.trim()
  return label || fallback
}

export function normalizeEntryOrder(value: unknown): EntryId[] {
  const saved = Array.isArray(value) ? value : []
  const known = saved.filter((id): id is EntryId => ENTRY_ORDER.some(entry => entry === id))
  return [...new Set([...known, ...ENTRY_ORDER])]
}

export function normalizeConfig(value: unknown): DockConfig {
  const stored = value as Partial<DockConfig> | null | undefined
  const entries = { ...DEFAULT_CONFIG.entries }
  for (const id of ENTRY_ORDER) {
    const setting = stored?.entries?.[id]
    if (typeof setting === 'boolean') entries[id] = setting
  }
  const mode = stored?.mode
  return {
    mode: mode && MODES.includes(mode) ? mode : DEFAULT_CONFIG.mode,
    entries,
    entryOrder: normalizeEntryOrder(stored?.entryOrder),
    dock: storedPosition(stored?.dock),
    button: storedPosition(stored?.button),
  }
}

export function parseConfig(raw: string | null): DockConfig {
  try {
    return raw === null ? DEFAULT_CONFIG : normalizeConfig(JSON.parse(raw))
  } catch {
    return DEFAULT_CONFIG
  }
}

export function serializeConfig(config: DockConfig): string {
  return JSON.stringify(config)
}

export function visibleEntries(config: DockConfig): EntryId[] {
  return config.entryOrder.filter(id => config.entries[id])
}

export function toggleEntry(config: DockConfig, id: EntryId): DockConfig {
  return { ...config, entries: { ...config.entries, [id]: !config.entries[id] } }
}

export function isDefaultConfig(config: DockConfig): boolean {
  return config.mode === DEFAULT_CONFIG.mode && !config.dock && !config.button
    && ENTRY_ORDER.every(id => config.entries[id] === DEFAULT_CONFIG.entries[id])
}

/** The subset of one official Workspace row the dock reads. */
export interface WorkspaceRow {
  readonly workspaceId: string
  readonly title?: string
  readonly path?: string
  readonly sessionIds?: readonly string[]
}

/** One Workspace flyout row. */
export interface WorkspaceItem {
  readonly id: string
  readonly label: string
  readonly path: string
}

/** Official Workspace snapshot shape the dock reads. */
export interface WorkspaceSnapshot {
  readonly items?: readonly WorkspaceRow[]
  readonly archivedSessionIds?: readonly string[]
  readonly pinnedSessionIds?: readonly string[]
}

/** Which Sessions a flyout lists: live ones, archived ones, or both. */
export const SESSION_SCOPES = ['active', 'archived', 'all'] as const
export type SessionScope = typeof SESSION_SCOPES[number]

/**
 * The next filter in the entry's cycle: live → archived → all → live.
 * @param scope - current filter.
 * @returns the following filter.
 */
export function nextScope(scope: SessionScope): SessionScope {
  return SESSION_SCOPES[(SESSION_SCOPES.indexOf(scope) + 1) % SESSION_SCOPES.length] as SessionScope
}

/** Official Session row shape the dock reads. */
export interface SessionRow {
  readonly id?: string
  readonly displayTitle?: string
  readonly updatedAt?: number
  readonly retainedBy?: { readonly mainView?: number }
}

/** Official Session snapshot shape the dock reads. */
export interface SessionSnapshot {
  readonly byId?: Readonly<Record<string, SessionRow>>
}

/** One Session flyout row. */
export interface SessionItem {
  readonly id: string
  readonly title: string
  readonly workspace: string
  readonly updatedAt: number
  readonly pinned?: boolean
  readonly archived?: boolean
}

/** Label used when a Workspace carries no stored title. */
export const UNTITLED_WORKSPACE = '未命名工作区'
/** Label used for Sessions outside every Workspace. */
export const UNGROUPED = '未分组'
/** Label used when a Session has no stored title. */
export const UNTITLED_SESSION = '未命名会话'

/**
 * Last path segment of a Workspace directory.
 * @param path - absolute directory path.
 * @returns the segment, or an empty string.
 */
export function basename(path: string | undefined): string {
  if (!path) return ''
  const parts = path.split(/[\\/]+/).filter(part => part.length > 0)
  return parts[parts.length - 1] ?? ''
}

/**
 * Build the Workspace flyout rows in host order. Rows sharing a label are
 * disambiguated by their full path, so two projects with the same folder name
 * stay distinguishable.
 * @param snapshot - official Workspace snapshot.
 * @param fallbackName - localized name for an untitled Workspace.
 * @returns flyout rows in host order.
 */
export function workspaceItems(
  snapshot: WorkspaceSnapshot | undefined,
  fallbackName: string = UNTITLED_WORKSPACE,
): WorkspaceItem[] {
  const rows = snapshot?.items ?? []
  const labels = rows.map(row => row.title?.trim() || basename(row.path) || fallbackName)
  const counts = new Map<string, number>()
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  return rows.map((row, index) => {
    const base = labels[index] as string
    const duplicate = (counts.get(base) ?? 0) > 1
    return {
      id: row.workspaceId,
      label: duplicate && row.path ? `${base} · ${row.path}` : base,
      path: row.path ?? '',
    }
  })
}

/**
 * The Workspace that owns the Session currently shown in the main view.
 * @param sessions - official Session snapshot.
 * @param workspaces - official Workspace snapshot.
 * @returns the owning Workspace id, or undefined when ungrouped.
 */
export function currentWorkspaceId(
  sessions: SessionSnapshot | undefined,
  workspaces: WorkspaceSnapshot | undefined,
): string | undefined {
  const current = Object.values(sessions?.byId ?? {})
    .find(row => (row.retainedBy?.mainView ?? 0) > 0)
  const sessionId = current?.id
  if (!sessionId) return undefined
  return (workspaces?.items ?? [])
    .find(row => (row.sessionIds ?? []).includes(sessionId))?.workspaceId
}

/**
 * Recently active Sessions for the flyout: unarchived, newest first.
 * @param sessions - official Session snapshot.
 * @param workspaces - official Workspace snapshot (archive set and grouping).
 * @param limit - maximum rows returned.
 * @returns flyout rows, newest activity first.
 */
export function recentSessions(
  sessions: SessionSnapshot | undefined,
  workspaces: WorkspaceSnapshot | undefined,
  limit = 12,
  labels = { workspace: UNTITLED_WORKSPACE, session: UNTITLED_SESSION, ungrouped: UNGROUPED },
  scope: SessionScope = 'active',
): SessionItem[] {
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  const pinned = new Set(workspaces?.pinnedSessionIds ?? [])
  const rows = Object.entries(sessions?.byId ?? {})
  const workspaceLabels = new Map<string, string>()
  for (const item of workspaceItems(workspaces, labels.workspace)) {
    for (const sessionId of (workspaces?.items ?? []).find(row => row.workspaceId === item.id)?.sessionIds ?? []) {
      if (!workspaceLabels.has(sessionId)) workspaceLabels.set(sessionId, item.label)
    }
  }
  return rows
    .map(([key, row]) => ({ row, id: row.id ?? key }))
    .filter(({ id }) => scope === 'all' || (scope === 'archived' ? archived.has(id) : !archived.has(id)))
    .map(({ row, id }) => ({
      id,
      title: row.displayTitle?.trim() || labels.session,
      workspace: workspaceLabels.get(id) ?? labels.ungrouped,
      updatedAt: row.updatedAt ?? 0,
      pinned: pinned.has(id),
      archived: archived.has(id),
    }))
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, Math.max(0, limit))
}

export function searchSessions(sessions: SessionSnapshot, workspaces: WorkspaceSnapshot, query: string, labels?: Parameters<typeof recentSessions>[3]): SessionItem[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return recentSessions(sessions, workspaces, 12, labels)
  return recentSessions(sessions, workspaces, Infinity, labels)
    .filter(row => {
      const text = `${row.title} ${row.workspace}`.toLocaleLowerCase()
      return terms.every(term => text.includes(term))
    })
    .slice(0, 50)
}

/** Sessions assigned to a single workspace, in activity order. */
export function workspaceSessions(sessions: SessionSnapshot, workspaces: WorkspaceSnapshot, workspaceId: string, labels?: Parameters<typeof recentSessions>[3], scope: SessionScope = 'active'): SessionItem[] {
  const workspace = workspaces.items?.find(row => row.workspaceId === workspaceId)
  const ids = new Set(workspace?.sessionIds ?? [])
  if (!ids.size) return []
  const byId = Object.fromEntries(Object.entries(sessions.byId ?? {}).filter(([key, row]) => ids.has(row.id ?? key)))
  return recentSessions({ byId }, { ...workspaces, items: workspace ? [workspace] : [] }, Infinity, labels, scope)
}
