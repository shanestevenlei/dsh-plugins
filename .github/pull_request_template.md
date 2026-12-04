## Scope / 变更范围

<!-- List the affected plugin packages or the repository files. Briefly describe the change and why it is needed.
列出受影响的插件包或仓库文件，简述改了什么、为什么改。 -->

## Commits / 提交

<!-- Use `type(scope): summary` for new commits and squash commits. Example: `fix(panel-grid): preserve the saved column count`. Keep the header within 72 characters. Run `pnpm install --frozen-lockfile` at the repository root to enable the local Commitlint hook.
新提交和 squash 合并后的标题使用 `type(scope): summary`，例如 `fix(panel-grid): preserve the saved column count`。标题最长 72 个字符。在仓库根目录运行 `pnpm install --frozen-lockfile` 启用本地 Commitlint 校验。 -->

- [ ] Each package version bump has its own release commit, if applicable. / 如涉及升版，每个包的版本变更各有一条独立发版提交。

## Related issues / 关联 Issue

<!-- Use `Closes #123` when this PR resolves an issue. / 如果这个 PR 解决了某个 Issue，可写 `Closes #123`。 -->

## Verification / 验证

<!-- From each affected plugin directory, report the relevant results from `pnpm run build`, `pnpm test`, or `npm pack --dry-run`.
请在受影响插件的目录中执行适用命令并记录结果。涉及界面行为时，请注明验证所用的 DSH 版本与桌面版或网页版。 -->

## Compatibility and installation / 兼容性与安装

<!-- If applicable, describe changes to supported DSH versions, existing user settings, install commands, or packaged files. Update the Chinese and English READMEs when user-facing instructions change.
如有影响，请说明 DSH 兼容版本、已有用户设置、安装命令或 npm 打包文件的变化。用户操作说明变更时，同步更新中英文 README。 -->
