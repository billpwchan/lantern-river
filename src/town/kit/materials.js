// The surfaces of the town, one shader to a trade: granite, timber, whitewash, tile, lattice, paper, silk. Each knows
// how it ages, wets, takes snow and carries lamplight.
import { makeGranite } from './materials/granite.js';
import { makePlaster } from './materials/plaster.js';
import { makeTimber } from './materials/timber.js';
import { makeRoof } from './materials/roof.js';
import { makeLattice } from './materials/lattice.js';
import { makeLantern } from './materials/lantern.js';
import { makeCloth } from './materials/cloth.js';
import { makeIndoors } from './materials/indoors.js';
import { makeSeasons } from './materials/seasons.js';

export const makeMaterials = (tex) => ({
  ...makeGranite(tex),
  ...makePlaster(tex),
  ...makeTimber(tex),
  ...makeRoof(),
  ...makeLattice(),
  ...makeLantern(),
  ...makeCloth(),
  ...makeIndoors(tex),
  ...makeSeasons(),
});
