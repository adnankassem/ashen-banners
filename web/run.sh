#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
# Reuse the portrait until a sculpture, rig or bake setting changes.
if [ ! -s build/wei-portrait.abm ] || [ -n "$(find tools/sculpt scene tools/wei_motion.blood -name '*.blood' -newer build/wei-portrait.abm -print -quit)" ]; then
    BLOOD_THREADS="${BLOOD_THREADS:-4}" mise x -- blood run --release tools.sculpt.wei.main -- portrait build/wei-fine.abm
    mv build/wei-fine.abm build/wei-portrait.abm
fi
mise x -- blood run --release tools.ford.main
cd web
# Prefer the toolchain that rustup installed the wasm target into.
export PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
exec trunk serve --release --port 8127 "$@"
