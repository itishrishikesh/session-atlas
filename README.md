# Session Atlas — local Codex and Claude Code session graph viewer

Session Atlas is a command line tool that opens a local, interactive graph of **Codex** and **Claude Code** sessions. Browse conversations across folders, search by title or Git branch, zoom into session details, and rearrange individual nodes like a knowledge graph. It runs on your computer and reads your existing session files.

![Graph only view of fictional Codex and Claude Code sessions grouped by folder](docs/media/graph-only.png)

### Graph tour and zoom

![Animated graph zooming into fictional session details](docs/media/graph-tour.gif)

### Drag a node and watch gravity respond

![Animated session node being dragged while its link and nearby nodes respond](docs/media/drag-node.gif)

[Session detail screenshot](docs/media/session-detail.png) · [Colorful close up](docs/media/zoom-detail.png)

All screenshots and GIFs use [fictional demo sessions](scripts/create-demo-data.js). No personal session data is included.

## Quick start

Install the **Linux x86_64 beta** from the GitHub Release with one command:

```sh
curl -fsSL https://raw.githubusercontent.com/itishrishikesh/session-atlas/v0.0.1-beta.0/scripts/install.sh | bash
session-atlas
```

The installer downloads the [standalone executable](https://github.com/itishrishikesh/session-atlas/releases/download/v0.0.1-beta.0/session-atlas-linux-x64.tar.gz), verifies its SHA-256 checksum, and places it in `~/.local/bin`. The executable opens `http://127.0.0.1:4317` in your browser and does not require Node.js. If `~/.local/bin` is not on your `PATH`, add it before running `session-atlas`.

On other platforms, clone the repository and run `npm install -g .` with Node.js 20 or newer. For development, `npm start` runs the app without a global installation.

```sh
session-atlas --port 4321 --no-open
session-atlas --codex-dir /path/to/codex/sessions --claude-dir /path/to/claude/projects
```

By default, the tool reads Codex sessions from `${CODEX_HOME:-~/.codex}/sessions` and Claude Code sessions from `~/.claude/projects`. Missing folders are fine. Press **Refresh** to rescan files.

## Explore the session graph

- **Move individual nodes:** Grab a session or folder node and drag it. Only that node follows your pointer; its connections stretch and nearby nodes respond. Adjust the Gravity slider to control how strongly nodes pull toward their folder and repel close neighbors. Set it to 0 to stop the physics pull. Drag empty graph space to pan.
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

The app has no runtime dependencies. `src/sessions.js` discovers and parses sessions, `src/server.js` serves the local API and static UI, and `public/` contains the graph. See [release guide](docs/releasing.md) for the binary build and GitHub Release process. Licensed under [MIT](LICENSE).
