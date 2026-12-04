# dsh-panel-grid

中文 · [English](README.en.md)

<img src="assets/icon.png" alt="入口网格插件图标" width="80">

将 DeepSeek Harness 左侧栏工作区上方的面板入口排成图标网格。可以指定每行图标数，也可以按侧栏宽度自动平铺。

![DeepSeek Harness 左侧栏中，插件、自动化任务和更多按钮横向排列在工作区上方](assets/panel-grid.png)

上图中，插件、自动化任务和「更多」按钮排在同一行，下方仍可直接访问工作区和会话。

## 使用

1. 打开 **设置 → 入口网格**，或在 **插件** 中打开入口网格的详情页。调整时可查看实时预览。
2. 选择 **仅图标**，每行默认 4 个，可指定 2–6 个或选择 **自动平铺**。选择 **图标加文字** 可切回单列布局。
3. 选择 **手动** 排序，用拖动手柄或上下箭头调整顺序。切回 **自动** 时会沿用 DSH 的顺序，并保留你的手动顺序。

设置保存在当前 DSH 配置档案。使用同一档案时，更换浏览器或 Web 端口后仍可读取。

## 安装

插件发布到 npm 后，可以按包名安装。

```sh
# 桌面版
dsh plugin --profile desktop add dsh-panel-grid

# Web 版
dsh plugin --profile web add dsh-panel-grid
```

需要 DeepSeek Harness `>=0.2.2-rc.2 <0.3.0-0`。

安装后，桌面版请完全退出应用再打开。Web 版请重启 DSH，再重新打开页面。
