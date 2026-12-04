# dsh-plugin-prefs

[中文](README.md) · English

Shared preference storage for DeepSeek Harness plugins. One declaration drives the Host settings document, the browser store, and the migration chain, so a plugin never hand-rolls `localStorage` again.

## Why not localStorage alone

The browser origin is not stable, so a preference kept only in `localStorage` disappears without warning:

| Situation | What happens to `localStorage` |
| --- | --- |
| `dsh web` starts on another port | the origin is `http://127.0.0.1:<port>`, so every preference is gone |
| the desktop shell instead of `dsh web` | the origin is `dsh-app://app/`, a different storage area entirely |
| clearing site data, a private window, another browser | the value is gone |
| two windows open on the same profile | each writes its own copy and the last one wins |
| a Host upgrade changes the served client | the value survives, but nothing guarantees it still means the same thing |

The Host already has the right home for preferences: the profile's settings document on disk. It survives all of the above, and it is the same mechanism the built-in plugins use.

## Where a value lives

```
profile (on disk)                     browser
┌──────────────────────────┐          ┌───────────────────────────┐
│ cordis.patch.yml         │  ←write→ │ configForms.get(namespace)│
│ - id: <plugin-id>        │  revision│ mutate([{op:'set', ...}]) │
│   config:                │  fence   │                           │
│     schemaVersion: 1     │          │ localStorage (cache only) │
│     columns: 6           │          │ dsh-prefs:cache:<ns>      │
└──────────────────────────┘          └───────────────────────────┘
        authoritative                        first frame only
```

A write is one YAML rewrite plus one Loader reconcile, so the client coalesces rapid edits (default 200 ms) into a single atomic `mutate` call. The Host's revision fence rejects a stale write instead of clobbering a newer one.

## Host rules this package satisfies

- **The schema must be static.** The Host reads `runtime.Config` from the module, so the fields are declared once, at module scope, in `definePrefs(...)`. Nothing can be added at runtime.
- **Only volatile fields are writable.** Every declared field is marked `.volatile()`; a non-volatile field is refused by the Host, and a plugin with no volatile field does not appear in the settings list at all.
- **A document written by a newer build is read-only.** This build serves it and stops writing, so downgrading never destroys a newer layout.

## Use it

```ts
// src/prefs.ts — one declaration, shared by both halves
import type { Fields } from 'dsh-plugin-prefs'

export const FIELDS = {
  mode: { type: 'enum', values: ['compact', 'cozy'], default: 'cozy' },
  columns: { type: 'number', default: 4, min: 2, max: 6 },
  order: { type: 'string[]', default: [] },
} as const satisfies Fields

export const SPEC = { namespace: 'my-plugin', fields: FIELDS, version: 1 }
```

```ts
// src/index.ts — Host half, so the fields become writable
import { definePrefs } from 'dsh-plugin-prefs/server'
import { FIELDS, SPEC } from './prefs.ts'

export const name = 'my-plugin'
export const Config = definePrefs(FIELDS, { version: SPEC.version })
export function apply() {}
```

```ts
// src/client.ts — browser half
import { openPrefs } from 'dsh-plugin-prefs/client'
import { SPEC } from './prefs.ts'

export default {
  name: 'my-plugin',
  inject: ['slots', 'locale', 'configForms'], // configForms is what writes
  apply(ctx) {
    const prefs = openPrefs(ctx, SPEC)
    prefs.subscribe((value, { reason }) => render(value, reason))
    render(prefs.read(), 'hydrated')
  },
}
```

`openPrefs` returns `read()`, `subscribe(listener)`, `update(patch)`, `reset()`, `status()`, and `dispose()`. The value is served synchronously: the Host section when it is ready, otherwise the cache, otherwise the declared defaults. `subscribe` also reports `reason: 'hydrated' | 'external' | 'local'`, so a view can tell its own edit from another window's.

Framework-free consumers (tests, a non-React client) use `createPrefs(spec, port)` from `dsh-plugin-prefs/store` and supply their own port.

## Version rules

1. The storage key never carries a version. `schemaVersion` lives inside the document, so a bump never orphans a value.
2. Bump `version` only for a **breaking** layout change: a renamed or removed field, or a field whose meaning changed. Adding an optional field with a default is not breaking.
3. `migrate[n]` upgrades a document written by version `n` to `n + 1`. Steps are pure, one per version, and run in order.
4. A missing step degrades instead of throwing: repair fills the current layout, so a partial chain still lands on a usable value.
5. A stored version **higher** than this build means the document came from a newer build. Serve it, never write it.
6. The cache key may be deleted at any time; it is only a first frame.
7. `adopt()` imports the layout a plugin used before it moved here, at most once, and only while the Host document still holds nothing but defaults.

## Cache key

`dsh-prefs:cache:<namespace>` holds `{ schemaVersion, ...fields }`. It is never read after the Host answers, and losing it costs one frame of the default layout.

## Development

```bash
pnpm install
pnpm build     # esbuild bundles + tsc declarations, then rewrites .ts specifiers
pnpm test      # node --test test/*.test.mjs
pnpm typecheck
```

Consumers bundle this package into their own client entry, so build it before building a plugin that depends on it.
