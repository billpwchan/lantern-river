#!/bin/zsh
# enc.sh WEBP_DIR WORK_DIR [NAME…]: the ground, wood, stone and plaster maps (Poly Haven, CC0) as KTX2, at 2048 (2k/) and
# at 1024 (1k/: what the town opens with, and all a phone gets). Flipped here: a compressed texture cannot be flipped on
# upload. ETC1S at its best quality: a fifth of UASTC's size, and beside the original at twice its size the two can hardly
# be told apart on ground, plaster and wood
S=${1:?webp dir}; W=${2:?work dir}; shift 2; mkdir -p $W/png $W/2k $W/1k
all=(concrete_floor_worn_001_diff granular_concrete_diff granular_concrete_nor rock_boulder_dry_diff rock_boulder_dry_nor rough_wood_diff rough_wood_nor white_rough_plaster_diff white_rough_plaster_nor worn_mossy_plasterwall_diff weathered_brown_planks_diff weathered_brown_planks_nor bark_willow_diff bark_willow_nor grass_ground_diff grass_ground_nor grass_ground_arm sparse_grass_diff sparse_grass_nor dirt_diff dirt_nor dirt_arm brown_mud_leaves_01_diff brown_mud_leaves_01_nor mossy_rock_diff)
for n in ${@:-$all}; do
  case $n in *_diff) c=(-srgb -mip_srgb); a=(-colorspace RGB); b=(-colorspace sRGB);; *_nor) c=(-linear -mip_linear -mip_renorm); a=(); b=();; *) c=(-linear -mip_linear); a=(); b=();; esac
  magick $S/$n.webp -flip PNG24:$W/png/$n.png
  magick $W/png/$n.png $a -virtual-pixel tile -filter Box -resize 50% $b PNG24:$W/png/${n}_h.png
  basisu -ktx2 -q 255 -comp_level 2 -mipmap $c -file $W/png/$n.png -output_file $W/2k/$n.ktx2 > $W/2k/$n.log 2>&1 || echo "FAIL $n 2k"
  basisu -ktx2 -q 200 -comp_level 2 -mipmap $c -file $W/png/${n}_h.png -output_file $W/1k/$n.ktx2 > $W/1k/$n.log 2>&1 || echo "FAIL $n 1k"
done
