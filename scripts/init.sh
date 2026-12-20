#!/usr/bin/env bash
set -euo pipefail

CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
tools_bin="$PWD/.sentinull-tools/bin"
cargo_bin="${CARGO_HOME:-$HOME/.cargo}/bin"
export PATH="$tools_bin:$PATH:$cargo_bin"

fail() {
  printf 'SentiNull: %s\n' "$*" >&2
  exit 1
}

download() {
  curl --fail --silent --show-error --location --proto '=https' "$1" --output "$2"
}

node_ready() {
  command -v node >/dev/null 2>&1 &&
    node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'
}

if ! command -v cargo >/dev/null 2>&1 || ! node_ready; then
  command -v curl >/dev/null 2>&1 || fail 'Install curl to download the missing tools.'
  case "$(uname -s)" in
    Linux) platform=linux ;;
    Darwin) platform=darwin ;;
    MINGW*|MSYS*) platform=win ;;
    *) fail 'Install Rust and Node.js 22 or later for this operating system, then rerun ./scripts/init.sh.' ;;
  esac
  case "$(uname -m)" in
    x86_64|amd64) node_arch=x64; rust_arch=x86_64 ;;
    aarch64|arm64) node_arch=arm64; rust_arch=aarch64 ;;
    *) fail 'Install Rust and Node.js 22 or later for this architecture, then rerun ./scripts/init.sh.' ;;
  esac
  mkdir -p "$tools_bin"
  download_dir=$(mktemp -d "$tools_bin/.init.XXXXXXXX")
  trap 'rm -rf -- "$download_dir"' EXIT
fi

if ! command -v cargo >/dev/null 2>&1; then
  printf 'Installing the Rust toolchain with rustup.\n'
  if [[ "$platform" == win ]]; then
    download "https://static.rust-lang.org/rustup/dist/${rust_arch}-pc-windows-msvc/rustup-init.exe" "$download_dir/rustup-init.exe"
    "$download_dir/rustup-init.exe" -y --profile minimal --no-modify-path
  else
    download https://sh.rustup.rs "$download_dir/rustup-init.sh"
    sh "$download_dir/rustup-init.sh" -y --profile minimal --no-modify-path
  fi
fi

if ! node_ready; then
  printf 'Installing Node.js 24 for this checkout.\n'
  node_release=https://nodejs.org/dist/latest-v24.x
  sums="$download_dir/SHASUMS256.txt"
  download "$node_release/SHASUMS256.txt" "$sums"
  if [[ "$platform" == win ]]; then
    artifact="win-$node_arch/node.exe"
  else
    artifact=$(awk -v suffix="-$platform-$node_arch.tar.gz" '
      $2 ~ /^node-v24\.[0-9]+\.[0-9]+-/ &&
      substr($2, length($2) - length(suffix) + 1) == suffix { print $2; exit }
    ' "$sums")
    [[ -n "$artifact" ]] || fail 'The Node.js release does not contain an archive for this machine.'
  fi
  expected=$(awk -v name="$artifact" '$2 == name { print $1; exit }' "$sums")
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || fail 'The Node.js release is missing a valid checksum.'

  payload="$download_dir/node-download"
  download "$node_release/$artifact" "$payload"
  if command -v sha256sum >/dev/null 2>&1; then
    actual=$(sha256sum < "$payload")
  else
    actual=$(shasum -a 256 < "$payload")
  fi
  [[ "${actual%% *}" == "$expected" ]] || fail 'The Node.js download failed checksum verification.'

  if [[ "$platform" == win ]]; then
    mv -f -- "$payload" "$tools_bin/node.exe"
  else
    node_member="${artifact%.tar.gz}/bin/node"
    tar -xzf "$payload" -C "$download_dir" "$node_member"
    mv -f -- "$download_dir/$node_member" "$tools_bin/node"
  fi
  hash -r
  node_ready || fail 'The installed Node.js binary could not run on this machine.'
fi

cargo build --release --locked --manifest-path sentinel/Cargo.toml --target-dir sentinel/target
printf 'Setup complete. Start the dashboard with ./scripts/run.sh\n'
