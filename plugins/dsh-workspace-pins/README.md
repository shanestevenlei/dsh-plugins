# dsh-workspace-pins

中文 · [English](README.en.md)

<img src="assets/icon.png" alt="工作区置顶插件图标" width="80">

把常用的工作区目录置顶到 DeepSeek Harness 左侧栏。右键选择「置顶」，目录就会移到同级列表顶部，右侧显示 📌。

![DeepSeek Harness 左侧栏中的三个目录：「产品规划」置顶后排在首位并显示图钉，下面两个普通目录没有图钉](assets/workspace-pins.png)

上图中「产品规划」已置顶，排在同级目录最前面并带 📌；「发布文档」和「设计规范」未置顶，按正常顺序排列。

## 使用

1. 在左侧栏右键点击工作区目录标题，选择 **置顶「目录名」**。
2. 再次右键点击同一目录，选择 **取消置顶「目录名」**。图钉会消失，插件不再将该目录固定在前面。

同级目录可以置顶多个，最近置顶的排在最前。子目录会在父目录下置顶。新增同级目录时，已置顶的目录仍排在前面。

置顶记录随 DSH 配置档案保存。升级后，旧记录会在打开原来的浏览器或桌面客户端时自动导入该档案。导入后，清除浏览器数据或更换 Web 端口仍可恢复置顶。

## 安装

插件发布到 npm 后，可以按包名安装。

```sh
# 桌面版
dsh plugin --profile desktop add dsh-workspace-pins

# Web 版
dsh plugin --profile web add dsh-workspace-pins
```

安装后，桌面版请完全退出应用再打开。Web 版请重启 DSH，再重新打开页面。
