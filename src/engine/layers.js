// Which pass draws what.


export const LAYER_FX = 2; // transparent effects, drawn after the water, not reflected
export const LAYER_NOREFL = 3; // opaque but skipped by the mirror pass (grass, small props)
export const LAYER_FXREFL = 4; // effects that glow (lanterns, wisps, fireflies, fireworks): also drawn in the mirror
