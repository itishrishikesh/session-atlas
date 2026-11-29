# Publishing the npm beta

The npm package name is `@itishrishikesh/session-atlas`; the unscoped `session-atlas` name is already used by another package. The CLI command remains `session-atlas`.

The first release is `0.0.1-beta.0` under npm's `beta` distribution tag. The package's `publishConfig` sets public access, the `beta` tag, and the npm registry. The npm account used to publish must own the `@itishrishikesh` scope and be signed in on this machine.

```sh
npm login
npm whoami
npm test
npm pack --dry-run
npm publish --access public --tag beta
npm view @itishrishikesh/session-atlas@beta version dist-tags --json
```

Users can then install with `npm install -g @itishrishikesh/session-atlas@beta` or run `npx @itishrishikesh/session-atlas@beta`.

The package contains the executable, parser, server, UI, README, and MIT license. Demo media and development scripts stay in GitHub and are excluded from the npm tarball. Published name and version pairs cannot be reused; future beta builds need a new prerelease version.
