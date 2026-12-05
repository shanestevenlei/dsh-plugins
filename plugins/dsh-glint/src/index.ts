import { definePrefs } from 'dsh-plugin-prefs/server'
import { FIELDS, NAMESPACE, SPEC } from './prefs.ts'

export const name = NAMESPACE
export const Config = definePrefs(FIELDS, { version: SPEC.version })

export function apply(): void {}
