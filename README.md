# dsh-plugins

中文 · [English](README.en.md)

DeepSeek Harness 插件集合，每个插件位于 `plugins/` 下自己的目录，独立发布与安装。

## 在 DSH 中添加插件索引

在 DSH 的「插件 → 发现 → 添加索引源」中粘贴下方地址，即可浏览插件并从 npm 安装。若未显示「发现」，请先在「实验性插件」中启用「自定义插件索引」。

```text
https://raw.githubusercontent.com/shanestevenlei/dsh-plugins/main/index.json
```

## 插件

| 插件 | 说明 |
| --- | --- |
| [dsh-glint](plugins/dsh-glint/README.md) | 侧栏收起后提供可拖动的浮动入口，含图标菜单、展开扇形和展开浮动菜单三种形态，可打开工作区、会话、面板与账号操作。 |
| [dsh-panel-grid](plugins/dsh-panel-grid/README.md) | 把全局面板入口排成可调列数的图标网格，支持自动平铺、手动排序和实时预览。 |
| [dsh-workspace-pins](plugins/dsh-workspace-pins/README.md) | 把常用的工作区目录置顶到左侧栏，置顶的目录带 📌。 |

## 共享包

| 包 | 说明 |
| --- | --- |
| [dsh-plugin-i18n](packages/dsh-plugin-i18n/README.md) | 插件的多语言接入：键集一致性检查、注册进官方的 locale 服务、插件卸载时自动注销。 |
| [dsh-plugin-prefs](packages/dsh-plugin-prefs/README.md) | 插件偏好的统一存储：以配置档案里的 settings 文档为准，`localStorage` 只做首屏缓存，带版本迁移与降级只读保护。 |
