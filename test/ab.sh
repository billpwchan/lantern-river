# frame times of two builds on this screen, turn about, so whatever else the machine is doing falls on both.
# zsh ab.sh OLD_DIST NEW_DIST ROUNDS WIDTH HEIGHT DPR [t = touch]; waits for the graphics card to be free first (test/gpu.local)
H=${0:A:h}; A=${1:A}; B=${2:A}; N=$3; shift 3; T=$(mktemp -d); [ -f $H/gpu.local ] && . $H/gpu.local; L=${L:-$T/lock}
[ -f $L ] || echo 0 > $L
# other work on the graphics card slows both builds and hides the difference: wait for a quiet five seconds, up to 40 minutes
quiet() { local n=0 u; for k in 1 2 3 4 5; do u=$(ioreg -r -d 1 -c IOAccelerator | grep -o '"Device Utilization %"=[0-9]*' | head -1 | cut -d= -f2); n=$((n + ${u:-0})); sleep 1; done; [ $((n / 5)) -lt 35 ]; }
for i in $(seq 1 300); do read e w < $L; [ "${e:-0}" -lt "$(date +%s)" ] && quiet && break; sleep 3; done
[ "${e:-0}" -lt "$(date +%s)" ] || { echo "lock held by $w"; exit 1; }
echo "$(( $(date +%s) + 900 )) lantern-river" > $L
python3 -m http.server 5298 --bind 127.0.0.1 --directory $A >/dev/null 2>&1 & V1=$!
python3 -m http.server 5299 --bind 127.0.0.1 --directory $B >/dev/null 2>&1 & V2=$!
sleep 2
for i in $(seq 1 $N); do echo "== $A"; node $H/perf.mjs http://127.0.0.1:5298/ $T/a $@; echo "== $B"; node $H/perf.mjs http://127.0.0.1:5299/ $T/b $@; done
grep -q lantern-river $L && echo 0 > $L
kill $V1 $V2; echo "pictures in $T"
