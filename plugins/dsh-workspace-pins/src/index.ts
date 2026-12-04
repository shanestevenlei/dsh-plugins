import { definePrefs } from 'dsh-plugin-prefs/server'
import { PIN_FIELDS, PIN_NAMESPACE } from './prefs.ts'

export const name = PIN_NAMESPACE
export const Config = definePrefs(PIN_FIELDS)

export function apply() {}
