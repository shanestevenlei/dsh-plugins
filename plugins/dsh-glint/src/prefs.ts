import type { Fields, Patch, Prefs, PrefsSpec, Values } from 'dsh-plugin-prefs'
import type { Position } from './geometry.ts'
import { ENTRY_ORDER, LEGACY_STORAGE_KEY, STORAGE_KEY, isDefaultConfig, normalizeEntryOrder, parseConfig, type DockConfig } from './model.ts'

export const NAMESPACE = 'dsh-glint'
const edge = { type: 'enum', values: ['default', 'free', 'left', 'right', 'bottom'], default: 'default' } as const
const coordinate = { type: 'number', default: 0 } as const
const visible = { type: 'boolean', default: true } as const

export const FIELDS = {
  mode: { type: 'enum', values: ['dock', 'fan', 'menu'], default: 'dock' },
  new: visible, panels: visible, workspaces: visible, account: visible, sessions: visible, preferences: visible,
  entryOrder: { type: 'string[]', default: ENTRY_ORDER },
  dockEdge: edge, dockX: coordinate, dockY: coordinate,
  buttonEdge: edge, buttonX: coordinate, buttonY: coordinate,
} as const satisfies Fields

export type GlintPrefs = Prefs<typeof FIELDS>
export type GlintPatch = Patch<typeof FIELDS>

export function toConfig(value: Values<typeof FIELDS>): DockConfig {
  return {
    mode: value.mode,
    entryOrder: normalizeEntryOrder(value.entryOrder),
    entries: { new: value.new, panels: value.panels, workspaces: value.workspaces, account: value.account, sessions: value.sessions, preferences: value.preferences },
    dock: value.dockEdge === 'default' ? undefined : { x: value.dockX, y: value.dockY, edge: value.dockEdge },
    button: value.buttonEdge === 'default' ? undefined : { x: value.buttonX, y: value.buttonY, edge: value.buttonEdge },
  }
}

export function positionPatch(kind: 'dock' | 'button', position: Position): GlintPatch {
  const { x, y, edge } = position
  return kind === 'dock' ? { dockX: x, dockY: y, dockEdge: edge } : { buttonX: x, buttonY: y, buttonEdge: edge }
}

function adopt() {
  try {
    const config = parseConfig(localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY))
    if (isDefaultConfig(config)) return
    return {
      mode: config.mode,
      entryOrder: config.entryOrder,
      ...config.entries,
      ...(config.dock && positionPatch('dock', config.dock)),
      ...(config.button && positionPatch('button', config.button)),
    }
  } catch { return undefined }
}

export const SPEC: PrefsSpec<typeof FIELDS> = {
  namespace: NAMESPACE,
  fields: FIELDS,
  version: 1,
  adopt,
  adoptCleanup() {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(LEGACY_STORAGE_KEY)
  },
}
