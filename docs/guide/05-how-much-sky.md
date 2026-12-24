# 5. How much sky an eave can see

[Guide](README.md) · [中文](zh/05-how-much-sky.md) · [Live page](https://denghe.billpwchan.art/?apart=bounce&lang=en) · Before: [Every lamp casts a shadow](04-every-lamp-casts-a-shadow.md) · Next: [A second town in the water](06-the-town-in-the-water.md)

![Left: the gallery floor is flat and blue. Right: it darkens inwards and its posts stand on something](pictures/bounce.jpg)

By day most of a street is in shade, and what lights the shade is the sky. The usual shortcut gives every surface the same amount of it. You can see the result on the left: the floor of the gallery is as blue as the open bank, and the rooms behind it have no depth.

What a place needs to know is how much sky it can see, and from which side.

## The town as columns of bits

To answer that, rays have to be sent through the town, and a hundred thousand pieces are far too many to test. So the solids are stamped into a much coarser copy. The site is cut into squares of half a metre, and each square is one 32-bit number. Bit 4 says whether something solid stands between 1.6 and 2.0 metres above the lowest ground.

```
square (412, 397):  0000 0000 0000 0000 0000 0111 1000 0011
                                              └ roof ┘        └ plinth
```

All of the town is 2.8 MB. A ray crosses a square with one fetch and tests every height it passes there with one `&`:

```glsl
uint m = column(c) & span(yEnter, yLeave);
if (m != 0u) return true;   // something is in the way
```

## Two fields

From this copy two coarse volumes are filled over the whole site.

**The sky.** At each metre of ground, at sixteen heights, 72 rays go up. The share that gets out is stored, with the average direction. This is worked out while the page loads, and again around a house when one goes up.

**What comes back.** Sunlit paving lights the ceiling above it, and a white wall lights the lane in front. For that, rays are followed to what they hit, and the answer is the colour of that surface times the sun on it. The sun moves, so this field is never finished. It is redone in tiles of 26 metres, six a frame, the ones near the eye and the ones left longest first.

A surface then reads both at its own position and adds them up. That costs about 0.2 ms, and the tiles up to 0.3 more while the light is changing.

Because the volumes belong to the town and not to the camera, nothing swims or flickers when the view turns.

## A trap

Read the volume exactly at a wall and the wall gets a mixture of the lane outside and the dark room behind it. Every lookup is therefore moved three quarters of a metre along the surface's normal, into the open.

Another one, for anyone writing into volumes in WebGL: rendering into a true 3D texture is one pass a slice, and the passes cost more than what is drawn in them. The sixteen heights lie side by side on one flat sheet here, and the shader blends between two of them by hand.

## Read on in the code

- `src/engine/bounce-light.js` has all of it: the stamping, the rays, both fields
- `lrGiRead` in `src/engine/glsl.js` is the lookup every material makes
