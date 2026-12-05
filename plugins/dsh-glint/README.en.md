# dsh-glint

[中文](README.md) · English

<img src="assets/icon.png" alt="Glint plugin icon" width="80">

Glint adds floating shortcuts when the DeepSeek Harness sidebar is collapsed. Open panels, switch workspaces and sessions, or start a new session.

![Glint’s floating icon menu and the actions for a recent session](assets/session-menu.png)

Use the ellipsis on a session row to rename or fork the session, copy its ID, archive it, or restore it from the archive.

## Usage

1. Collapse the sidebar. Hover over or click a Glint icon to see its contents. Click the new session icon to start a session.
2. Select a workspace to see its sessions, or click the search icon to find a session. Both workspace session lists and Recent sessions can show active, archived, or all sessions.
3. Pin sessions directly from their rows. To archive a running session, confirm that it should stop first.
4. Open Glint settings to choose the icon dock, fan button, or menu button and to show, hide, or reorder shortcuts. Drag Glint to move it. The icon dock becomes horizontal when placed along the bottom edge.

![Glint’s workspace list with the add workspace button and expanded session search](assets/workspaces.png)

![Glint settings showing three menu styles and controls to show, hide, and reorder shortcuts](assets/preferences.png)

## Installation

Requires DeepSeek Harness `>=0.2.2-rc.2 <0.3.0-0`.

```bash
# Desktop
dsh plugin --profile desktop add dsh-glint

# Web
dsh plugin --profile web add dsh-glint
```

Restart the corresponding DeepSeek Harness client after installation.
