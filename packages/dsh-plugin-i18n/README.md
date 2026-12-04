# dsh-plugin-i18n

中文 · [English](README.en.md)

DSH 插件的 TypeScript 本地化接入。`defineLocales` 以英文词典推导消息键，并检查各语言的键是否一致。`installLocales` 将词典注册进官方 `@deepseek-ai/dsh-client-locale` 服务，在插件卸载时自动注销。语言选择、回退和占位符替换由宿主处理。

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

插件清单的 `dsh.client.inject` 应包含 `@deepseek-ai/dsh-client-locale`。各插件维护自己的 `locale/*.json`。导出 `./locale/*.json` 并将文件纳入 npm 包，DSH 插件管理页即可读取 `meta.title` 和 `meta.description`。
