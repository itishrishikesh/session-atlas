# Session Atlas — local Codex and Claude Code session graph viewer

Session Atlas is a command line tool that opens a local, interactive graph of **Codex** and **Claude Code** sessions. Browse conversations across folders, search by title or Git branch, zoom into session details, and rearrange individual nodes like a knowledge graph. It runs on your computer and reads your existing session files.

![Session Atlas showing fictional Codex and Claude Code sessions](docs/media/overview.png)

**Watch:** [Graph tour and zoom](docs/media/graph-tour.mp4) · [Individual node dragging](docs/media/drag-node.mp4) · [Graph only screenshot](docs/media/graph-only.png) · [Session detail screenshot](docs/media/session-detail.png)

All screenshots and videos use [fictional demo sessions](scripts/create-demo-data.js). No personal session data is included.

## Quick start

Requires Node.js 20 or newer. Clone the repository, then run:

```sh
npm install -g .
session-atlas
```

The command opens `http://127.0.0.1:4317` in your browser. For development, `npm start` runs the same app without a global installation.

```sh
session-atlas --port 4321 --no-open
session-atlas --codex-dir /path/to/codex/sessions --claude-dir /path/to/claude/projects
```

By default, the tool reads Codex sessions from `${CODEX_HOME:-~/.codex}/sessions` and Claude Code sessions from `~/.claude/projects`. Missing folders are fine. Press **Refresh** to rescan files.

## Explore the session graph

- **Move individual nodes:** Grab a session or folder node and drag it. Only that node moves; its connections stretch and the folder outline follows its members. Drag empty graph space to pan.
- **Zoom into details:** Session titles appear first, then cards with dates and activity, then Git branch and repository names. Click a node for the conversation and full metadata.
- **Choose a view:** Toggle folder outlines, switch between dark and colorful themes, use Graph only to fill the window, or enter browser Full screen. Motion honors your reduced motion setting.
- **Find context:** Filter by Codex or Claude Code. Search titles, working folders, branches, and repository names. Copy any displayed working path with its adjacent icon.
- **Inspect Git:** See recorded branch, commit, repository URL, and GitHub link where available. When a session has no recorded remote, Session Atlas labels the current checkout's origin as current information.

See the [usage guide](docs/guide.md) for controls and data handling. The [demo guide](docs/demo.md) explains how to run the fictional data and reproduce the media.

## Local data and privacy

Session Atlas is a read only viewer. The server binds to `127.0.0.1`, serves no external assets, and does not upload session content. It reads `.jsonl` files recursively and tolerates incomplete trailing lines. Session logs may contain prompts, code, tool inputs, and other sensitive text, so review anything you choose to share or record.

## Development

```sh
npm test
npm start -- --no-open
```

The app has no runtime dependencies. `src/sessions.js` discovers and parses sessions, `src/server.js` serves the local API and static UI, and `public/` contains the graph. Licensed under [MIT](LICENSE).
