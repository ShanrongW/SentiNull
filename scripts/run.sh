#!/usr/bin/env bash
set -eu

CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export PATH="$PWD/.sentinull-tools/bin:$PATH:${CARGO_HOME:-$HOME/.cargo}/bin"

for dependency in cargo node; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'SentiNull requires %s on PATH.\n' "$dependency" >&2
    exit 1
  fi
done

cargo build --release --locked --manifest-path sentinel/Cargo.toml --target-dir sentinel/target
exec node backend/src/index.mjs
