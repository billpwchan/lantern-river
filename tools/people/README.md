# How the people are made

Everybody in town comes out of these scripts: two bodies from Blender Studio's Human Base Meshes, clothes cut flat and draped by a cloth solver, faces painted over the clay. What the game loads is in `public/assets/people`; you need none of this to run it.

You need Blender, a Python with numpy and opencv, `basisu` and ImageMagick on the path, and the Human Base Meshes bundle from blender.org. `BLENDER=/path` tells `build.sh` where Blender is. `WORK` is a folder for what lies in between.

```sh
B="blender -b --factory-startup"
$B --disable-autoexec -P dump.py -- bundle.blend WORK     # the two bodies as plain arrays
$B -P rig.py -- WORK                                      # joints, and which bone carries what
$B -P drape.py -- WORK GARMENT                            # each garment, cut and left to settle
$B -P cloth.py -- WORK GARMENT                            # …sewn and brought to the resting pose
$B -P headviews.py -- WORK FACE VIEWS                     # the clay of a face, from the angles to paint it from
./build.sh WORK PAINTED PYTHON                            # skirts, bodies, textures, heads, and the files the game loads
```

`acts.py` draws what people do as outlines, before anything is dressed. If an action cannot be told from its outline at 50 pixels, it is not worth making.

The painted faces themselves are not in the repository. Without them `heads.py` draws the further faces from the ones it has.
