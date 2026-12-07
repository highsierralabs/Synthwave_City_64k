// The feature switches (architecture.md 4.1, 5.1). Written by T00 with every switch on; owned by
// T16 from then on. One build-time boolean per optional feature a plan names in its "Optional,
// first to go" list. Wrap the feature in `if (FEAT_X)` in TypeScript and `#ifdef FEAT_X` in GLSL;
// the build defines FEAT_X in every shader for each switch that is on here and not turned off on
// its command line (`npm run build -- --off FEAT_X`, repeatable), and replaces the export below
// with false for each one turned off. Imports nothing.

// post (T03)
export const FEAT_GRAIN = true;
export const FEAT_CA = true;
export const FEAT_CRT = true;
// sky (T04)
export const FEAT_SKY_BAND = true;
export const FEAT_SKY_LIGHTS = true;
export const FEAT_SKY_CLOUDS = true;
export const FEAT_SKY_RANGE3 = true;
// ground (T05)
export const FEAT_GND_STOP = true;
export const FEAT_GND_FLOOR = true;
export const FEAT_GND_SLABS = true;
export const FEAT_GND_ZEBRA = true;
export const FEAT_GND_POOLS = true;
export const FEAT_GND_POSTS = true;
// buildings (T06)
export const FEAT_BLD_PLANT = true;
export const FEAT_BLD_HELIPADS = true;
export const FEAT_BLD_SHOP_ROOMS = true;
export const FEAT_BLD_SHAPES = true;
export const FEAT_BLD_ROOMS = true;
export const FEAT_BLD_BARS = true;
export const FEAT_BLD_REVEAL = true;
export const FEAT_BLD_GLASS = true;
export const FEAT_BLD_RING_SIGNS = true;
export const FEAT_BLD_LED_EXTRA = true;
// street life (T07)
export const FEAT_WHEEL_RING = true;
export const FEAT_BUS_WINDOWS = true;
export const FEAT_CAR_TRIM = true;
export const FEAT_COAT = true;
export const FEAT_UNDERGLOW = true;
export const FEAT_BLOCK_PEOPLE = true;
export const FEAT_BIKES = true;
// air traffic (T08)
export const FEAT_BEACON = true;
export const FEAT_SWAY = true;
export const FEAT_HULL_DETAIL = true;
export const FEAT_AIRSHIP_SCREEN = true;
export const FEAT_PATROL_LIGHT = true;
export const FEAT_PLUMES = true;
export const FEAT_HERO_DETAIL = true;
// beams (T09)
export const FEAT_BEAM_MOTES = true;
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
export const FEAT_AMBIENCE = true;
export const FEAT_SWING = true;
export const FEAT_VARIANTS = true;
export const FEAT_STATIONS5 = true;
// camera (T12)
export const FEAT_GAMEPAD = true;
export const FEAT_PHOTO = true;
export const FEAT_LOOK = true;
export const FEAT_VIEW5 = true;
export const FEAT_VIEWS = true;
// app (T13)
export const FEAT_STATS = true;
export const FEAT_KEYS = true;
export const FEAT_LOGO = true;
export const FEAT_SEED = true;
// governor (T14)
export const FEAT_PROBE = true;
