// What every piece of every building shares: the clock and pointer of the building show, and the names of its modes.


// uTileLod: from this distance (m, plus up to TILE_LOD_BAND more, row by row) tile rows draw with the coarse far strip
// uHour: the hour of the day (0-24), for the rooms whose lamps go out late at night and the few lit again before dawn
export const BU = { uBuildT: { value: 0 }, uTileLod: { value: 44 }, uHour: { value: 12 } };
export const TILE_LOD_BAND = 8;
// VANISH: standing until its start, then sinks away (the timber centering under an arch once the keystone is in)
export const MODE = { RISE: 0, DROP: 1, LAY: 2, POP: 3, SET: 4, VANISH: 5 };
// interiors are not drawn beyond this distance from the eye (m)
export const IN_FAR = 35;
// within these distances the eaves' ends and the lanterns are drawn in full detail (m)
export const EAVE_NEAR = 14, LANTERN_NEAR = 18;
