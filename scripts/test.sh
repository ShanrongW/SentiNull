#!/usr/bin/env bash
set -eu

CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export PATH="$PWD/.sentinull-tools/bin:$PATH:${CARGO_HOME:-$HOME/.cargo}/bin"

status=0
cargo test --locked --manifest-path sentinel/Cargo.toml || status=$?
node --test --test-isolation=none backend/test/*.test.mjs || status=$?
exit "$status"
