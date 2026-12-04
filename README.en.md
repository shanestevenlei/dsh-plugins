# dsh-plugins

[中文](README.md) · English

A collection of DeepSeek Harness plugins. Each plugin has its own directory under `plugins/` and is released and installed independently.

## Plugins

| Plugin | Description |
| --- | --- |
| [dsh-panel-grid](plugins/dsh-panel-grid/README.en.md) | Arranges the global panel shortcuts into a configurable icon grid with automatic tiling, manual order, and a live preview. |
| [dsh-workspace-pins](plugins/dsh-workspace-pins/README.en.md) | Pin frequently used workspace folders in the sidebar and mark them with a 📌. |

## Shared packages

| Package | Description |
| --- | --- |
| [dsh-plugin-i18n](packages/dsh-plugin-i18n/README.en.md) | Plugin localization: key-set validation, registration with the official locale service, and cleanup when the plugin unloads. |
| [dsh-plugin-prefs](packages/dsh-plugin-prefs/README.en.md) | Shared plugin preferences: the profile settings document is authoritative, `localStorage` is only a first-frame cache, with version migration and a read-only guard for newer documents. |

Both packages are published to npm ([dsh-plugin-i18n](https://www.npmjs.com/package/dsh-plugin-i18n), [dsh-plugin-prefs](https://www.npmjs.com/package/dsh-plugin-prefs)); plugins depend on `^0.1.0` and esbuild inlines them into each plugin's own `client.js`. Publish a new shared package version to npm before updating the plugins’ lockfiles.

## Installation

See each plugin’s README for installation instructions.
