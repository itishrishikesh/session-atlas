#!/usr/bin/env bash
set -euo pipefail

version='v0.0.1-beta.0'
asset='session-atlas-linux-x64.tar.gz'
base="${SESSION_ATLAS_RELEASE_BASE:-https://github.com/itishrishikesh/session-atlas/releases/download/$version}"
bin_dir="${SESSION_ATLAS_BIN_DIR:-$HOME/.local/bin}"

if [[ "$(uname -s)" != 'Linux' || "$(uname -m)" != 'x86_64' ]]; then
  printf 'This beta binary supports Linux x86_64. Build from source for this platform.\n' >&2
  exit 1
fi
for command in curl tar sha256sum install; do
  if ! command -v "$command" >/dev/null 2>&1; then
    printf 'Required command not found: %s\n' "$command" >&2
    exit 1
  fi
done

work_dir="$(mktemp -d)"
staged=''
cleanup() { rm -rf "$work_dir"; if [[ -n "$staged" ]]; then rm -f "$staged"; fi; }
trap cleanup EXIT
curl -fsSL --retry 3 "$base/$asset" -o "$work_dir/$asset"
curl -fsSL --retry 3 "$base/SHA256SUMS" -o "$work_dir/SHA256SUMS"
if ! (cd "$work_dir" && sha256sum -c SHA256SUMS --status); then
  printf 'Release checksum verification failed. Installation stopped.\n' >&2
  exit 1
fi
tar -xzf "$work_dir/$asset" -C "$work_dir" session-atlas
mkdir -p "$bin_dir"
staged="$bin_dir/.session-atlas-$$"
install -m 755 "$work_dir/session-atlas" "$staged"
mv -f "$staged" "$bin_dir/session-atlas"
staged=''
printf 'Installed Session Atlas %s to %s/session-atlas\n' "$version" "$bin_dir"
case ":$PATH:" in
  *":$bin_dir:"*) printf 'Run: session-atlas\n' ;;
  *) printf 'Add %s to PATH, then run session-atlas.\n' "$bin_dir" ;;
esac
