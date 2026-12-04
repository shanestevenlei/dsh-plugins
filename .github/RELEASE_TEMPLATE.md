<!--
Create one GitHub Release per plugin version. Copy the sections below into the release body.
每个插件版本创建一条 GitHub Release。把以下章节复制到 Release 正文。
`scripts/release.sh '<package>'` creates a draft with generated notes and attaches that package's `.tgz`. Add the sections below to the draft.
`scripts/release.sh '<包名>'` 会创建草稿和自动说明，并附上该包的 `.tgz`。审阅时把以下章节补进草稿。

Title / 标题: <plugin-name> v<version>
Tag / 标签: <plugin-name>@<version> (for example / 例如 dsh-workspace-pins@0.1.0)
Commit the version bump separately as `chore(release): <package> <version>` and point the tag at that commit.
每个包单独提交版本变更，标题为 `chore(release): <包名> <版本>`，再让标签指向这条提交。
For generated notes, select the previous tag for this plugin and review the PR list for unrelated changes.
使用自动生成说明时，请选择同一插件的上一版标签，并检查 PR 列表是否包含其他插件的变更。
Add an installation command only after confirming that this version is available through that channel.
确认对应渠道已可安装当前版本后，再在正文填写安装命令。
-->

## Changes / 更新内容

<!-- Summarize user-visible changes. / 概述用户能感知的变化。 -->

## Package download / 包下载

<!-- Replace <package> and <version> with the values for this release. / 替换为本次发布的包名和版本。 -->

Download `<package>-<version>.tgz` from **Assets** for the installable package. GitHub generates the **Source code** ZIP and tar.gz from the entire repository at the release tag.

在 **Assets** 中下载 `<包名>-<版本>.tgz` 即可获取可安装的包。GitHub 根据发版标签生成的 **Source code** ZIP 和 tar.gz 包含整个仓库。

## Installation / 安装

<!-- Replace <plugin-name> and keep the commands for supported profiles. / 替换 <plugin-name>，保留已支持的运行环境。 -->

```sh
dsh plugin --profile desktop add <plugin-name>
dsh plugin --profile web add <plugin-name>
```

<!-- For dsh-workspace-pins, desktop users should quit and reopen DSH. Web users should restart DSH and reopen the page.
对于 dsh-workspace-pins，桌面版用户需完全退出后重新打开 DSH，网页版用户需重启 DSH 并重新打开页面。 -->

## Compatibility / 兼容性

<!-- List the verified DSH versions and profiles. Include upgrade instructions if needed. / 列出已验证的 DSH 版本和运行环境，有需要时补充升级说明。 -->
