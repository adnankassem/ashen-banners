#!/bin/sh
# Run from the project root. Keep the full game short by requesting long turns.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
player=./tools/arena/advance.sh
sh tools/arena.sh "$player" "$player" 5 600 > "$tmp/turns"
arena=build/arena/release/ashen-arena
build/han duel 5 < "$tmp/turns" > "$tmp/replay"
mise x -- jq -es '
    length > 1 and last.done and
    all(.jade.tick == .cinder.tick and .jade.winner == .cinder.winner and
        .jade.side == "jade" and .cinder.side == "cinder")
' "$tmp/replay" >/dev/null

# A human can take a seat and leave without adding an extra turn.
if printf '112 112 walk\nquit\n' | "$arena" build/han human "$player" 5 6 > "$tmp/play" 2>"$tmp/log"; then exit 1; fi
grep -q 'player left' "$tmp/log"
grep -q '^turn 0 6 112 112 walk ' "$tmp/play"
[ "$(wc -l < "$tmp/play")" -eq 1 ]

# An old reply or an unresponsive player cannot move the game forward.
printf '%s\n' '#!/bin/sh' 'echo "1 112 112 walk"' > "$tmp/stale"
printf '%s\n' '#!/bin/sh' 'exec sleep 10' > "$tmp/slow"
chmod +x "$tmp/stale" "$tmp/slow"
for bad in stale slow; do
    if ASHEN_TIMEOUT=1 "$arena" build/han "$tmp/$bad" "$player" 5 6 > "$tmp/out" 2>"$tmp/log"; then exit 1; fi
    [ ! -s "$tmp/out" ]
    grep -q 'jade at tick 0' "$tmp/log"
done
echo "Arena checks passed"
