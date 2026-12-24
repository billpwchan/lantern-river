# 6. A second town in the water

[Guide](README.md) · [中文](zh/06-the-town-in-the-water.md) · [Live page](https://denghe.billpwchan.art/?apart=mirror&lang=en) · Before: [How much sky an eave can see](05-how-much-sky.md) · Next: [Between the lamps there is air](07-air-and-film.md)

![Left: dark water. Right: the bridge closes into a circle and every lantern hangs down into the canal](pictures/mirror.jpg)

In a water town half of the picture is upside down. A round bridge is only a circle because of the canal under it, and one lantern at night is worth two.

The canal is flat, so the reflection can be exact: put a second camera as far below the water as the first is above it, draw the town, and lay that picture on the surface. The rest is about not paying full price for it.

## Spend what the ripples can show

The water shakes the image up anyway, so the mirror gets a rougher town. Tile rows are drawn with their coarse twins at every distance. Beams lose their chamfers. Thousands of pieces too small to survive a ripple, such as the ends of the eaves, jars, flower pots and laundry, are not drawn at all. Walls skip their fine relief: the shader knows it is in the mirror because the camera is below zero.

When the sun's shadow map has to be drawn again, the mirror gives way and keeps its last picture, though never for more than one frame.

That brings the second town to between 1.6 and 3.2 ms, where the first takes 6 to 10.

## Let the hardware do the blur

Still water is a mirror, and rough water a smear, longer towards the viewer than across. Instead of taking many samples, the shader works out how far the ripples' slopes swing the reflected ray and hands that ellipse to one anisotropic fetch:

```glsl
vec3 refl = textureGrad(tReflect, uv, spreadAcross, spreadAlong).rgb;
```

## Lamps are not a blur

At night this gives soft orange clouds, and real canals do not look like that. A lamp on moving water is a column of separate flashes, since each small facet either catches the lamp or misses it.

So whatever glows is taken out of the blurred image and comes back another way. Each pixel follows its own ripple, steeper than before, and shows the lamp's colour where its ray lands on the lamp. Far off, where a facet is smaller than a pixel, it uses the average of the column.

## A trap

One broken pixel in the mirror, a highlight at a grazing angle that came out a thousand times too bright, turns into a white pillar the whole height of the canal, because the columns are drawn out from exactly the brightest pixels. Every pixel is now capped at the brightness of the brightest lamp before it may glow.

## Read on in the code

- `src/land/water.js` has the mirror, the glow and the surface of the canal
- `src/engine/pipeline.js` decides on which frames the mirror is drawn
- `mirrorLod` in `src/town/kit.js` swaps in the coarse twins
