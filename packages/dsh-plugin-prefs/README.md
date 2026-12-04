# dsh-plugin-prefs

中文 · [English](README.en.md)

DeepSeek Harness 插件的偏好存储。一份声明同时驱动宿主设置文档、浏览器端存储和迁移链，插件不必再手写 `localStorage`。

## 为什么不只用 localStorage

浏览器 origin 并不固定，只存在 `localStorage` 里的偏好会无声消失：

| 情况 | `localStorage` 的结果 |
| --- | --- |
| `dsh web` 换了个端口启动 | origin 变成 `http://127.0.0.1:<端口>`，偏好全部丢失 |
| 换成桌面端而不是 `dsh web` | origin 是 `dsh-app://app/`，完全是另一块存储区 |
| 清除站点数据、隐私窗口、换一个浏览器 | 值不存在了 |
| 同一档案开了两个窗口 | 各写各的，后写的覆盖先写的 |
| 宿主升级后客户端也被换掉 | 值还在，但没有任何东西保证它仍然是同一个意思 |

宿主本来就有偏好的正确去处：档案目录里落盘的设置文档。上面所有情况它都能活下来，而且它和内置插件用的是同一套机制。

## 值放在哪里

```
档案（磁盘）                            浏览器
┌──────────────────────────┐          ┌───────────────────────────┐
│ cordis.patch.yml         │  ←写入→  │ configForms.get(namespace)│
│ - id: <插件 id>          │   修订号  │ mutate([{op:'set', ...}]) │
│   config:                │   围栏    │                           │
│     schemaVersion: 1     │          │ localStorage（仅缓存）     │
│     columns: 6           │          │ dsh-prefs:cache:<ns>      │
└──────────────────────────┘          └───────────────────────────┘
        权威                              只用于首帧
```

一次写入等于一次 YAML 重写加一次 Loader 协调，所以客户端会把连续改动合并（默认 200 毫秒）成一次原子的 `mutate` 调用。宿主的修订号围栏会拒绝过期写入，而不是覆盖更新的那份。

## 本包遵守的宿主规则

- **schema 必须是静态的。** 宿主从模块上读 `runtime.Config`，所以字段只能声明一次，位置在模块作用域的 `definePrefs(...)` 里，运行期无法追加。
- **只有 volatile 字段可写。** 声明出的每个字段都标了 `.volatile()`；非 volatile 字段会被宿主拒绝，而一个没有任何 volatile 字段的插件根本不会出现在设置列表里。
- **更新版本写出的文档只读。** 本版本照样读它，但停止写入，所以降级不会破坏新版本的布局。

## 用法

```ts
// src/prefs.ts —— 一份声明，宿主端和浏览器端共用
import type { Fields } from 'dsh-plugin-prefs'

export const FIELDS = {
  mode: { type: 'enum', values: ['compact', 'cozy'], default: 'cozy' },
  columns: { type: 'number', default: 4, min: 2, max: 6 },
  order: { type: 'string[]', default: [] },
} as const satisfies Fields

export const SPEC = { namespace: 'my-plugin', fields: FIELDS, version: 1 }
```

```ts
// src/index.ts —— 宿主端，字段因此可写
import { definePrefs } from 'dsh-plugin-prefs/server'
import { FIELDS, SPEC } from './prefs.ts'

export const name = 'my-plugin'
export const Config = definePrefs(FIELDS, { version: SPEC.version })
export function apply() {}
```

```ts
// src/client.ts —— 浏览器端
import { openPrefs } from 'dsh-plugin-prefs/client'
import { SPEC } from './prefs.ts'

export default {
  name: 'my-plugin',
  inject: ['slots', 'locale', 'configForms'], // configForms 才是负责写入的那个
  apply(ctx) {
    const prefs = openPrefs(ctx, SPEC)
    prefs.subscribe((value, { reason }) => render(value, reason))
    render(prefs.read(), 'hydrated')
  },
}
```

`openPrefs` 返回 `read()`、`subscribe(listener)`、`update(patch)`、`reset()`、`status()` 和 `dispose()`。取值是同步的：宿主就绪就用宿主那份，否则用缓存，否则用声明的默认值。`subscribe` 还会给出 `reason: 'hydrated' | 'external' | 'local'`，视图因此能区分自己改的和另一个窗口改的。

不依赖框架的消费方（测试、非 React 客户端）用 `dsh-plugin-prefs/store` 的 `createPrefs(spec, port)`，自己提供 port。

## 版本规则

1. 存储键永远不带版本号。`schemaVersion` 放在文档里面，所以升版本不会让旧值变成孤儿。
2. 只有**破坏性**布局变更才升 `version`：字段改名、字段删除，或字段含义变了。新增一个带默认值的可选字段不算。
3. `migrate[n]` 把版本 `n` 写出的文档升级到 `n + 1`。每一步都是纯函数，一个版本一步，按顺序执行。
4. 缺少某一步时降级而不是抛错：修补会填成当前布局，所以链不完整也能落到一个可用的值上。
5. 存下来的版本**高于**本版本，说明文档来自更新的版本。照读，永不写入。
6. 缓存键随时可以删除，它只是首帧。
7. `adopt()` 用于导入插件搬到这里之前用的旧布局，最多执行一次，且只在宿主文档仍然只有默认值时才执行。

## 缓存键

`dsh-prefs:cache:<namespace>` 里放 `{ schemaVersion, ...字段 }`。宿主一有答复就不再读它，丢了也只是多一帧默认布局。

## 开发

```bash
pnpm install
pnpm build     # esbuild 打包 + tsc 出声明，然后改写 .ts 说明符
pnpm test      # node --test test/*.test.mjs
pnpm typecheck
```

消费方会把这个包打进自己的客户端入口，所以要构建依赖它的插件之前，先构建它。
