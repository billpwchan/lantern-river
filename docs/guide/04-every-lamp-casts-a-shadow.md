# 4. Every lamp casts a shadow

[Guide](README.md) · [中文](zh/04-every-lamp-casts-a-shadow.md) · [Live page](https://denghe.billpwchan.art/?apart=shadows&lang=en) · Before: [The town remembers when](03-the-town-remembers-when.md) · Next: [How much sky an eave can see](05-how-much-sky.md)

![Left: the lanterns shine through eaves and walls. Right: they do not](pictures/shadows.jpg)

A street here has a few hundred lamps in sight. The lights that come with three.js are not made for that: every pixel works through every light, and a point light's shadow is six more drawings of the scene. Two ideas make it affordable.

## Ask only the lamps nearby

The town is divided into squares of two metres. For each square a texture holds the lamps whose light reaches it, strongest first, six at most. A pixel looks up its square and adds up four to six lamps, however many there are in town.

```glsl
vec4 head = texelFetch(tLamps, cellOf(wp.xz), 0);
for (int k = 0; k < 6; k++) {
  Lamp l = lampAt(head, k);
  E += l.color * falloff(l, wp) * max(dot(n, dirTo(l)), 0.0);
}
```

That alone gives the left half of the picture. It is bright and wrong. Light passes through the eaves on to the storey above, and the white gable next door is orange although a wall stands between it and the lamps.

## Draw each shadow once

Houses do not move. So a lamp needs to look around only once.

Each of the nearest lamps, up to 240 of them, gets a small depth picture of what stands around it: six faces of 128 pixels, all packed into one large sheet. The picture is drawn when the lamp comes into range, with at most 0.8 ms of work a frame, and kept. It is drawn again only if something is built or taken down beside it.

From then on a shadow is a lookup. The pixel asks the lamp's own picture whether anything stands in between, with four soft taps, because a paper lantern is a wide source.

On the frame above this costs 0.7 ms. Drawing the same shadows afresh every frame would mean 1,440 views of the street.

## People walk

Someone passing a lamp has to darken the paving, and no stored picture knows about them. Their shadows are worked out directly: each person is a slim upright shape, a small grid holds the four nearest people for each square, and the pixel checks how close the line to the lamp passes to them.

## A trap

The nearest 240 lamps change as you move, and the lamp that drops out loses its shadows in one frame. You see it: a wall flashes on at the end of the street. The shader fades all lamp shadows out before the distance of the first lamp that has no picture, so nothing ever pops.

## Read on in the code

- `src/engine/lamp-grid.js` sorts lamps into squares
- `src/engine/lamp-shadows.js` hands out the pictures and draws them
- `lrLamps`, `lrLampSeen` and `lrWalkers` in `src/engine/glsl.js` read them
