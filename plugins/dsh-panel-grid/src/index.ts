/**
 * Host side of the panel grid. It declares the writable preference fields so
 * the Host settings document accepts writes from the browser half; the plugin
 * itself runs entirely in the browser.
 */

import { definePrefs } from 'dsh-plugin-prefs/server'
import { PANEL_FIELDS, PANEL_PREFS } from './prefs.ts'

export const name = 'dsh-panel-grid'

export const Config = definePrefs(PANEL_FIELDS, {
  version: PANEL_PREFS.version,
  description: 'Sidebar entry layout: icon grid or list, tiling, column count, and order.',
})

export function apply() {}
