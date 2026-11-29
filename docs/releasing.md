# Releasing the standalone beta

Session Atlas version `0.0.1-beta.0` is distributed as a Linux x86_64 standalone executable in GitHub Releases. The executable includes the Node.js runtime and web UI, so end users do not need Node.js or an npm account.

## Build and check locally

Building requires an official Node.js 22 binary, `npm`, and the development dependencies from `npm ci`. Some Linux distribution builds of Node.js omit the SEA fuse. If needed, set `SESSION_ATLAS_BUILD_NODE` to an official Node.js 22 executable.

```sh
npm ci
npm test
SESSION_ATLAS_BUILD_NODE=/path/to/official/node npm run build:binary
dist/session-atlas --help
```

The build script bundles the CLI and local web assets, generates a Node.js SEA blob, and injects it into a copy of Node.js. The GitHub release workflow uses an official Node.js 22 runtime to build and verify the binary.

## Publish a beta release

Set `package.json` to the intended prerelease version, commit and push the source, then push a matching `v` tag. The tag workflow runs tests, builds the Linux x64 executable, creates a compressed asset and `SHA256SUMS`, and publishes a GitHub prerelease.

```sh
git tag v0.0.1-beta.0
git push origin v0.0.1-beta.0
```

The [installer](../scripts/install.sh) downloads the tagged release asset, checks its SHA-256 hash, and installs it into `~/.local/bin`. The README curl command fetches the installer from the same tag. For a new beta, update the version in both `package.json` and `scripts/install.sh` before tagging.
