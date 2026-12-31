# Read one snapshot per line. Draw Han last so a nearby troop cannot cover her.
def mark:
  if .kind == "self" then "@"
  else ({"tower":"T","citadel":"C","hero":"H","troop":"+"}[.kind]) as $symbol
    | if .ally then $symbol else ($symbol | ascii_downcase) end
  end;

if .error then .error else
  (reduce (.units | sort_by(.kind == "self")[]) as $u
    ({}; .[([$u.x, $u.y] | map(. / 7 | round) | tostring)] = ($u | mark))) as $cells
  | "\u001b[2J\u001b[HHan Lian    Tick \(.tick)    Level \(.level)    K/D \(.kills)/\(.deaths)    \(.winner)",
    (range(32; -1; -1) as $y |
      [range(33) as $x | $cells[([$x,$y] | tostring)] // " "] | join(" ")),
    "@ Han   H/h heroes   T/t towers   C/c citadels   + troops",
    "Uppercase Jade, lowercase Cinder. Coordinates increase right and up."
end
