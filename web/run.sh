#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
mise x -- blood run --release tools.ford.main
cd web
# Prefer the toolchain that rustup installed the wasm target into.
export PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
exec trunk serve --release --port 8127 "$@"
