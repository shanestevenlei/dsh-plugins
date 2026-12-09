# dsh-plugins

[中文](README.md) · English

A collection of DeepSeek Harness plugins. Each plugin has its own directory under `plugins/` and is released and installed independently.

## Add the plugin index to DSH

In DSH, go to **Plugins → Discover → Add index source** and paste the URL below to browse the plugins and install them from npm. If **Discover** is missing, enable **Custom plugin indexes** under **Experimental plugins** first.

```text
https://raw.githubusercontent.com/shanestevenlei/dsh-plugins/main/index.json
```

## Plugins

| Plugin | Description |
| --- | --- |
| [dsh-glint](plugins/dsh-glint/README.en.md) | A draggable launcher for the collapsed sidebar with an icon dock, a fan, and a flyout menu for workspaces, sessions, panels, and account actions. |
| [dsh-panel-grid](plugins/dsh-panel-grid/README.en.md) | Arranges the global panel shortcuts into a configurable icon grid with automatic tiling, manual order, and a live preview. |
| [dsh-workspace-pins](plugins/dsh-workspace-pins/README.en.md) | Pin frequently used workspace folders in the sidebar and mark them with a 📌. |

## Shared packages

| Package | Description |
| --- | --- |
| [dsh-plugin-i18n](packages/dsh-plugin-i18n/README.en.md) | Plugin localization: key-set validation, registration with the official locale service, and cleanup when the plugin unloads. |
| [dsh-plugin-prefs](packages/dsh-plugin-prefs/README.en.md) | Shared plugin preferences: the profile settings document is authoritative, `localStorage` is only a first-frame cache, with version migration and a read-only guard for newer documents. |
