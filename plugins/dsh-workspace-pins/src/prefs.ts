import type { Fields } from 'dsh-plugin-prefs'

export const PIN_NAMESPACE = 'dsh-workspace-pins'
export const PIN_FIELDS = {
  pinnedIds: { type: 'string[]', default: [] },
} as const satisfies Fields
