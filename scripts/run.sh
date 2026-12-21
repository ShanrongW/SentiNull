#!/usr/bin/env bash
set -eu

CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export PATH="$PWD/.sentinull-tools/bin:$PATH:${CARGO_HOME:-$HOME/.cargo}/bin"

if ! command -v node >/dev/null 2>&1; then
  printf 'SentiNull requires Node.js. Run ./scripts/init.sh to install it.\n' >&2
  exit 1
fi

collector_kind=$(node --input-type=module -e 'import { readConfig } from "./backend/src/config.mjs"; console.log(readConfig().collector.kind)')
if [[ "$collector_kind" == rust ]]; then
  cargo build --release --locked --manifest-path sentinel/Cargo.toml --target-dir sentinel/target
fi

exec node backend/src/index.mjs
