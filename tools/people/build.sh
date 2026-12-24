#!/bin/zsh
# build.sh <work> <painted sheets> <venv python> : cut, bake and pack everybody (after drape.py and cloth.py)
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}; T=${0:a:h}; w=$1; c=$2; py=$3; O=$T/../../public/assets/people
$B -b --factory-startup -P $T/skirt.py -- $w 2>&1 | grep -i 'skirt \|error'
for a in man worker child woman; do $B -b --factory-startup -P $T/geo.py -- $w $a 2>&1 | grep -i 'error\|level 0' & done; wait
$py $T/tex.py $w man $c $O & $py $T/tex.py $w woman $c $O & wait
$py $T/heads.py $w $O $c && for a in man worker child woman; do $py $T/pack.py $w $a $O & done; wait
