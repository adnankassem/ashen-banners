#!/bin/sh
# Run from anywhere. Leave stdout to the match protocol.
set -eu
cd "$(dirname "$0")/.."
usage() {
    echo "Usage: sh tools/han.sh {auto|agent|live|watch} [seed]" >&2
    exit 2
}
[ "$#" -ge 1 ] && [ "$#" -le 2 ] || usage
seed=${2-5}
case "$seed" in ''|*[!0-9]*) usage ;; esac
[ "$seed" -le 4294967295 ] || usage
case "$1" in
    auto|agent)
        mkdir -p build
        mise x -- blood build headless --release -o build/han >&2
        exec build/han "$1" "$seed"
        ;;
    watch)
        exec mise x -- jq -r --unbuffered -f tools/han-map.jq
        ;;
    live)
        export ASHEN_HAN="$seed"
        exec sh play/run.sh --open
        ;;
    *) usage ;;
esac
