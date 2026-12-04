# dsh-plugin-i18n

[中文](README.md) · English

TypeScript localization for DSH plugins. `defineLocales` derives the message keys from the English dictionary and checks that every language carries the same keys. `installLocales` registers the dictionaries with the official `@deepseek-ai/dsh-client-locale` service and removes them when the plugin unloads. Language selection, fallback, and placeholder interpolation stay with the Host.

```ts
import { defineLocales } from 'dsh-plugin-i18n'
import { installLocales } from 'dsh-plugin-i18n/client'
import en from '../locale/en.json'
import zh from '../locale/zh.json'

const locales = defineLocales('my-plugin', en, { zh })

// In apply(ctx), with the host locale service injected
const { t, subscribe, getSnapshot } = installLocales(ctx, locales)
// In a React component
useSyncExternalStore(subscribe, getSnapshot)
const title = t('title')
```

A plugin manifest's `dsh.client.inject` should list `@deepseek-ai/dsh-client-locale`. Each plugin keeps its own `locale/*.json`. Export `./locale/*.json` and ship those files in the npm package, and the DSH plugin manager can read `meta.title` and `meta.description`.
