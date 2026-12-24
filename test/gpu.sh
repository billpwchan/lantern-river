#!/bin/zsh
# gpu.sh COMMAND …: runs it at once, or, on a machine whose card is shared, when nobody else holds it.
# test/gpu.local (not in git) names the lock: L=/tmp/some.lock, a file with "<until, unix seconds> <who>".
# Waits up to 100 s, else gives up with 75
[[ -f ${0:A:h}/gpu.local ]] && . ${0:A:h}/gpu.local
[[ -z "$L" ]] && exec "$@"
for i in {1..50}; do
  read e who < $L 2>/dev/null || e=0
  if [[ -z "$e" || "$e" = 0 || "$e" -lt $(date +%s) || "$who" = lantern-river ]]; then exec "$@"; fi
  sleep 2
done
echo "card held by $who until $(date -r $e +%H:%M:%S); not run"; exit 75
