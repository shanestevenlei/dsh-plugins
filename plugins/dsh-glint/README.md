# dsh-glint

中文 · [English](README.en.md)

<img src="assets/icon.png" alt="Glint 插件图标" width="80">

Glint 在 DeepSeek Harness 侧栏收起时显示浮动快捷入口。你可以打开面板、切换工作区和会话，也可以直接新建会话。

![Glint 浮动图标菜单和最近会话的更多操作](assets/session-menu.png)

在会话行点击「⋯」，可以重命名、分叉、复制 Session ID、归档或取消归档。

## 使用

1. 收起侧栏。悬停或点击 Glint 图标可打开对应内容。点击新会话图标直接创建会话。
2. 在「工作区」中点击工作区名称进入会话列表，或点击搜索图标搜索会话。工作区会话列表和「最近会话」都可在未归档、仅已归档和全部会话之间切换。
3. 会话行可直接置顶。运行中的会话会在确认停止后归档。
4. 在「Glint 设置」选择图标菜单、扇形按钮或菜单按钮，并调整入口的显隐和顺序。拖动入口可调整位置，图标菜单贴近底边时会横排。

![Glint 工作区列表，显示添加工作区按钮和展开的会话搜索框](assets/workspaces.png)

![Glint 设置中的三种菜单形态、入口显隐和排序控件](assets/preferences.png)

## 安装

需要 DeepSeek Harness `>=0.2.2-rc.2 <0.3.0-0`。

```bash
# 桌面版
dsh plugin --profile desktop add dsh-glint

# Web 版
dsh plugin --profile web add dsh-glint
```

安装后重启对应的 DeepSeek Harness 客户端。
