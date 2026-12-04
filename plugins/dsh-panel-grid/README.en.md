# dsh-panel-grid

[中文](README.md) · English

<img src="assets/icon.png" alt="Panel Grid plugin icon" width="80">

Arrange the panel shortcuts above Workspaces in the DeepSeek Harness sidebar as an icon grid. Set the number of icons per row or let the grid fit the sidebar width automatically.

![DeepSeek Harness sidebar with Plugins, Automation and More arranged in a row above Workspaces](assets/panel-grid.en.png)

In the screenshot, Plugins, Automation and More share one row, with workspaces and sessions directly below.

## Usage

1. Open **Settings → Panel grid** or open its details in **Plugins**. The preview updates as you change the layout.
2. Choose **Icons only** to start with four icons per row. Set a fixed count from two to six or choose **Auto fit**. Choose **Icons and labels** to return to a single column.
3. Choose **Manual** sorting and use the drag handles or arrow buttons to reorder the shortcuts. Switching back to **Automatic** restores the DSH order and keeps your manual order saved.

Settings are saved to the current DSH profile and remain available when you change browsers or Web ports while using that profile.

## Installation

Once the plugin is published to npm, you can install it by package name.

```sh
# Desktop
dsh plugin --profile desktop add dsh-panel-grid

# Web
dsh plugin --profile web add dsh-panel-grid
```

Requires DeepSeek Harness `>=0.2.2-rc.2 <0.3.0-0`.

After installation, quit and reopen the desktop app. On Web, restart DSH and reopen the page.
