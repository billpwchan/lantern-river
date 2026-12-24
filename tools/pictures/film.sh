#!/bin/zsh
# film.sh FRAMES [WIDTH FPS QUALITY]: cuts the shots of film.mjs (FRAMES/stroke, river, house, taken at 30 frames a
# second) into docs/lantern-river.webp for the README and FRAMES/lantern-river.mp4 for everywhere else.
# Needs ffmpeg, cwebp and webpmux (brew install ffmpeg webp).
set -e
F=${1:A}; W=${2:-800}; R=${3:-12}; Q=${4:-50}; T=$(mktemp -d); H=${0:A:h}/../..
len() { ls $F/$1/*.jpg | wc -l; }
a=$(( $(len stroke) / 30. )); b=$(( $(len river) / 30. )); c=$(( $(len house) / 30. )); x=0.4
in=(-framerate 30 -i $F/stroke/%04d.jpg -framerate 30 -i $F/river/%04d.jpg -framerate 30 -i $F/house/%04d.jpg)
cut="[0][1]xfade=transition=fade:duration=$x:offset=$((a - x))[p];[p][2]xfade=transition=fade:duration=$x:offset=$((a + b - 2 * x))"
ffmpeg -v error -y $in -filter_complex "$cut,format=yuv420p" -c:v libx264 -crf 20 -preset medium -movflags +faststart $F/lantern-river.mp4
ffmpeg -v error -y $in -filter_complex "$cut,fps=$R,scale=$W:-2:flags=lanczos" $T/%04d.png
ls $T/*.png | xargs -P 8 -I{} cwebp -quiet -q $Q -m 5 -sharp_yuv {} -o {}.webp
webpmux ${=$(for f in $T/*.webp; do echo -n "-frame $f +$((1000 / R)) "; done)} -loop 0 -o $H/docs/lantern-river.webp > /dev/null
ls -l $H/docs/lantern-river.webp $F/lantern-river.mp4
