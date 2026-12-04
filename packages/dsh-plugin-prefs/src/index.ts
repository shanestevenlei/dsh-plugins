/**
 * Shared entry: both halves, so a bundler resolve of the package name still
 * works. Browser code should import `dsh-plugin-prefs/client` directly.
 */

export { definePrefs, type DefineOptions } from './server.ts'
export { openPrefs, type ConfigFormLike, type OpenOptions, type PrefsContext, type SettingsPathOp } from './client.ts'
export { createPrefs, type PrefsCache, type PrefsPort, type StoreOptions } from './store.ts'
export { defaultsOf, defaultValue, repairAll, repairValue, sameValues } from './fields.ts'
export { planMigration, storedVersion, type Plan } from './version.ts'
export {
  CACHE_PREFIX,
  VERSION_FIELD,
  type Change,
  type ChangeReason,
  type FieldSpec,
  type FieldValue,
  type Fields,
  type Patch,
  type Prefs,
  type PrefsSpec,
  type Status,
  type Values,
  type WriteOutcome,
} from './types.ts'
