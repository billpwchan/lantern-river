# stalls on a machine that has never seen the shaders: a copy of DIST with its hash constants nudged, so the driver
# compiles every program anew. zsh cold.sh DIST
H=${0:A:h}; T=$(mktemp -d); cp -R ${1:A}/. $T; k=$((RANDOM % 9 + 1))
sed -i '' -E "s/([^0-9])\.1031/\1.103$k/g; s/43758\.5453/43758.54$k/g" $T/assets/*.js
python3 -m http.server 5297 --bind 127.0.0.1 --directory $T >/dev/null 2>&1 & V=$!; sleep 1
STALLS=1 node $H/perf.mjs http://127.0.0.1:5297/ $T/out 1920 1000 2 2>&1 | cut -c1-1800; kill $V
