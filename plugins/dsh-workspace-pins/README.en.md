# dsh-workspace-pins

[中文](README.md) · English

<img src="assets/icon.png" alt="Workspace pins plugin icon" width="80">

Pin frequently used workspace folders in the DeepSeek Harness sidebar. A pinned folder moves to the top of its group and displays a 📌 on the right.

![Three folders in the DeepSeek Harness sidebar: the pinned Product Planning folder appears first with a pushpin, while the two folders below it show no pushpin](assets/workspace-pins.en.png)

In the screenshot, **Product Planning** is pinned, so it comes first among its siblings and shows a 📌. **Release Docs** and **Design Guidelines** are unpinned and keep their normal order.

## Usage

1. Right-click a workspace folder name in the sidebar and choose **Pin “folder name”**.
2. To unpin it, right-click the same folder and choose **Unpin “folder name”**. The pushpin disappears, and the plugin stops keeping the folder at the top.

You can pin multiple sibling folders. The most recently pinned folder appears first. A nested folder stays under its parent, and newly added siblings appear below pinned folders.

Pins are saved in your DSH profile. After upgrading, open the browser or desktop client where you originally pinned the folders to import them into that profile. Once imported, the pins survive clearing browser data or changing the Web port.

## Installation

Once the plugin is published to npm, you can install it by package name.

```sh
# Desktop
dsh plugin --profile desktop add dsh-workspace-pins

# Web
dsh plugin --profile web add dsh-workspace-pins
```

After installation, quit and reopen the desktop app. On Web, restart DSH and reopen the page.
