// The feature switches (architecture.md 4.1, 5.1). Written by T00 with every switch on; owned by
// T16 from then on. One build-time boolean per optional feature a plan names in its "Optional,
// first to go" list. Wrap the feature in `if (FEAT_X)` in TypeScript and `#ifdef FEAT_X` in GLSL;
// the build defines FEAT_X in every shader for each switch that is on here and not turned off on
// its command line (`npm run build -- --off FEAT_X`, repeatable), and replaces the export below
// with false for each one turned off. Imports nothing.

// post (T03)
export const FEAT_GRAIN = false;
export const FEAT_CA = false;
export const FEAT_CRT = false;
// sky (T04)
export const FEAT_SKY_BAND = false;
export const FEAT_SKY_LIGHTS = false;
export const FEAT_SKY_CLOUDS = false;
export const FEAT_SKY_RANGE3 = true;
// ground (T05)
export const FEAT_GND_STOP = false;
export const FEAT_GND_FLOOR = false;
export const FEAT_GND_SLABS = false;
export const FEAT_GND_ZEBRA = false;
export const FEAT_GND_POOLS = false;
export const FEAT_GND_POSTS = false;
// buildings (T06)
export const FEAT_BLD_PLANT = false;
export const FEAT_BLD_HELIPADS = false;
export const FEAT_BLD_SHOP_ROOMS = false;
export const FEAT_BLD_SHAPES = false;
export const FEAT_BLD_ROOMS = false;
export const FEAT_BLD_BARS = false;
export const FEAT_BLD_REVEAL = false;
export const FEAT_BLD_GLASS = false;
export const FEAT_BLD_RING_SIGNS = false;
export const FEAT_BLD_LED_EXTRA = true;
// street life (T07)
export const FEAT_WHEEL_RING = false;
export const FEAT_BUS_WINDOWS = false;
export const FEAT_CAR_TRIM = false;
export const FEAT_COAT = false;
export const FEAT_UNDERGLOW = true;
export const FEAT_BLOCK_PEOPLE = true;
export const FEAT_BIKES = true;
// air traffic (T08)
export const FEAT_BEACON = false;
export const FEAT_SWAY = false;
export const FEAT_HULL_DETAIL = false;
export const FEAT_AIRSHIP_SCREEN = true;
export const FEAT_PATROL_LIGHT = true;
export const FEAT_PLUMES = false;
export const FEAT_HERO_DETAIL = false;
// beams (T09)
export const FEAT_BEAM_MOTES = false;
export const FEAT_BEAM_STREAK = true;
export const FEAT_BEAM_RINGS = true;
// holograms (T10)
export const FEAT_HOLO_ROLL = true;
export const FEAT_HOLO_FRINGE = true;
export const FEAT_HOLO_GLITCH = true;
export const FEAT_HOLO_BOB = true;
export const FEAT_HOLO_STAGE = true;
export const FEAT_HOLO_WIPE = true;
export const FEAT_MOTIF_BOLT = true;
export const FEAT_MOTIF_EYE = true;
export const FEAT_MOTIF_BOWL = true;
export const FEAT_MOTIF_CASSETTE = true;
export const FEAT_MOTIF_CAN = true;
export const FEAT_MOTIF_PLANET = true;
export const FEAT_MOTIF_CAR = true;
export const FEAT_MOTIF_PALM = true;
export const FEAT_HOLO_TICKERS = true;
export const FEAT_HOLO_SUBLINES = true;
export const FEAT_HOLO_WIRES = true;
export const FEAT_MOTIF_GRID = true;
export const FEAT_MOTIF_SKYLINE = true;
export const FEAT_MOTIF_BULBS = true;
export const FEAT_MOTIF_CHECKER = true;
export const FEAT_MOTIF_LASERS = true;
export const FEAT_MOTIF_BARS = true;
export const FEAT_MOTIF_HALFTONE = true;
export const FEAT_MOTIF_MOON = true;
export const FEAT_MOTIF_SPEED = true;
// audio (T11)
export const FEAT_AMBIENCE = false;
export const FEAT_SWING = false;
export const FEAT_VARIANTS = false;
export const FEAT_STATIONS5 = false;
// camera (T12)
export const FEAT_GAMEPAD = false;
export const FEAT_PHOTO = false;
export const FEAT_LOOK = true;
export const FEAT_VIEW5 = true;
export const FEAT_VIEWS = true;
// app (T13)
export const FEAT_STATS = false;
export const FEAT_KEYS = false;
export const FEAT_LOGO = false;
export const FEAT_SEED = false;
// governor (T14)
export const FEAT_PROBE = false;
