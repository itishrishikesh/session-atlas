# Session Atlas usage guide

Session Atlas is a local viewer for Codex and Claude Code session history. Start it with `session-atlas`, or run `npm start` from the repository. The browser opens a local graph at `http://127.0.0.1:4317`.

## Controls

| Action | Result |
| --- | --- |
| Drag a session node | Move that session alone; its link follows. |
| Drag a folder node | Move that folder node alone; sessions stay where they are. |
| Drag empty graph space | Pan the graph. |
| Adjust Gravity | Set the strength of folder attraction and node repulsion. At 0, physics is off; at higher values, released nodes settle back toward their group. |
| Scroll or use `+` and `−` | Zoom; session cards reveal more details as you get closer. |
| Click a node | Open its detail panel. |
| Click a folder outline | Open the folder's session list. |
| Click `⌗` or Fit graph | Recenter all visible nodes. |
| Click `▣` | Toggle Graph only view, which fills the browser window. |
| Click `⛶` | Enter or leave browser Full screen. The browser's Escape key also exits Full screen. |
| Click Folder groups | Toggle folder outlines and the flat session layout. |
| Click Colorful theme | Change between dark and colorful palettes. |
| Click the copy icon by a path | Copy the full working directory path. |

Graph only view, folder grouping, theme choice, and gravity strength are saved in the browser. Dragged positions last until you reload the page. Use Fit graph to bring moved nodes back into view; it does not reset their positions. The system's reduced motion setting stops automatic physics and visual drift.

## What each session contains

The graph uses the first readable user message as a short title. The detail panel includes the provider, working directory, start time, message and tool counts, Git details when available, and readable conversation events. Long individual event bodies are truncated at 16,000 characters in the UI.

Codex session metadata may include the branch, repository URL, and commit hash. Claude Code records may include a branch. For either provider, if the log has no repository URL and the working directory still exists as a Git checkout, the viewer reads its **current** `origin` URL. That URL can differ from the remote used when the session was recorded.

The viewer does not modify session files. A refresh reads new and changed `.jsonl` files. To choose other roots, pass `--codex-dir PATH` and `--claude-dir PATH`. `--no-open` leaves the browser closed, and `--port NUMBER` changes the local port.

## Privacy

The server listens only on loopback and serves assets locally. A GitHub repository link opens that site only when you click it. Session logs can contain private prompts, code, and tool inputs; use the [fictional demo fixture](demo.md) for screenshots and recordings.
