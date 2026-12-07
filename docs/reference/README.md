# Reference pictures

The original (Synthwave City at commit `9e8f90c`) rendered at the fixed views of R3, so this build
can be put beside it. Made by `npm run ref:shots` (task T01) from the original's dev harness in a
scratch copy, on the GPU (Chromium 156, ANGLE on D3D11, an NVIDIA RTX 4070 SUPER), at device scale
1. `npm run compare` reads these pictures for its left side; `tools/ref/README.md` says how both
commands work.

Every view is defined in [`tools/ref/views.json`](../../tools/ref/views.json), which is the list's
authority; this table repeats it with what each picture shows. All views use seed 1984 and time
t = 10 s (time frozen). Cameras are `x, y, z, yaw, pitch` in metres and radians (yaw 0 looks along
-z, towards the sun; positive pitch looks up). Desktop views are 1280 x 720 at High; phone views
are 448 x 998 at Medium. "From" names the original's own harness camera the numbers were read
from (`dev/views.ts` at seed 1984), or "added" for a camera this list adds.

| Picture | What it shows | From | Camera | Mood | Tier | Size |
|---|---|---|---|---|---|---|
| `high.png` | Over the city at 650 m towards downtown and the striped sun: wireframe mountains, the far grid fading out, searchlights and beam fans, two megatowers with crowns and spires, the avenue's traffic river, billboards on the right megatower | high | 4480, 650, 7180, 0, -0.22 | sunset | high | 1280 x 720 |
| `away.png` | The same height looking away from the sun: stars over a purple sky, three megatowers with sign panels, searchlights, the far field of lit roofs | away | 4480, 650, 4180, 3.1416, -0.22 | sunset | high | 1280 x 720 |
| `sun.png` | Level at 300 m straight at the sun between towers: window grids, trim lines, big sign panels, flying craft and their trails, a laser fan | sun | 4480, 300, 6580, 0, 0.03 | sunset | high | 1280 x 720 |
| `canyon.png` | Between the towers of an avenue at 110 m: facades close on both sides, sign art (stripes, nested squares), the traffic river far below, craft in the gap of sky | canyon | 4483, 110, 6200, 0, 0.02 | sunset | high | 1280 x 720 |
| `street.png` | Standing in an avenue: cars and vans with head and tail lights, pedestrians, shop fronts with glyph signs, a street lamp, neon kerb lines, the wet road's reflections, the sun at the avenue's end | street | 4489, 1.8, 5990, 0.04, 0.07 | sunset | high | 1280 x 720 |
| `side.png` | On a street (not an avenue) looking along x: cars close by with headlights mirrored in the road, people, shop fronts, a wire hologram over the left tower | side | 4860, 2.2, 5923, 1.5708, 0.05 | sunset | high | 1280 x 720 |
| `roof.png` | Roof height across the skyline: a round tower with ticker rings, a wordmark panel, rooftop masts, craft and trails, the sun to the right, traffic far below | roof | 4480, 275, 5940, 0.55, -0.12 | sunset | high | 1280 x 720 |
| `plaza.png` | Over a plaza at 26 m: a geodesic wire hologram over a light pillar, the plaza's floor grid and rings, a crowd, kiosks, billboards on the towers around | plaza | 3836, 26, 6080, 0.7854, 0.2 | sunset | high | 1280 x 720 |
| `mega.png` | Looking up at the tallest megatower from 160 m: its stacked setbacks and sign panels, a ticker, searchlights and beams, stars, a craft passing | mega | 5120, 160, 704, -0.1347, 0.28 | sunset | high | 1280 x 720 |
| `top.png` | Straight down from 2400 m: the street grid, roofs, flying traffic streaks; the busiest picture of the set | top | 4560, 2400, 5680, 0, -1.55 (the original harness clamps pitch to 1.55) | sunset | high | 1280 x 720 |
| `low.png` | Low over an avenue at 28 m: two-way traffic with lights, a plaza with people and rings on the left, the sun at the end of the canyon | low | 4474, 28, 6380, 0, -0.06 | sunset | high | 1280 x 720 |
| `far.png` | High over the city at 1500 m: downtown small below, the street grid and lit roofs running out to the far fade, the sun and the mountains | added | 4480, 1500, 8180, 0, -0.35 | sunset | high | 1280 x 720 |
| `edge.png` | Across the tile's edge at x = 0, at 120 m looking along -x: the city continues with no seam, a wire hologram over a plaza, a pyramid hologram, billboards, ships | added | 60, 120, 5680, 1.5708, -0.05 | sunset | high | 1280 x 720 |
| `foot.png` | A megatower from its foot, looking steeply up from the avenue: its corner and sign panel, a street lamp, craft overhead, neighbouring towers | added | 5128, 1.8, 180, -0.669, 0.75 | sunset | high | 1280 x 720 |
| `high-midnight.png` | The `high` view at Midnight: blue-black sky, a pale striped moon, the same city | high | 4480, 650, 7180, 0, -0.22 | midnight | high | 1280 x 720 |
| `away-midnight.png` | The `away` view at Midnight: a dark blue starfield over the megatowers and searchlights | away | 4480, 650, 4180, 3.1416, -0.22 | midnight | high | 1280 x 720 |
| `roof-midnight.png` | The `roof` view at Midnight: the same skyline under a dark starry sky, no sun | roof | 4480, 275, 5940, 0.55, -0.12 | midnight | high | 1280 x 720 |
| `sun-miami.png` | The `sun` view at Miami: a pinker, hazier sky with the sun lower behind the towers | sun | 4480, 300, 6580, 0, 0.03 | miami | high | 1280 x 720 |
| `high-miami.png` | The `high` view at Miami: a warm peach and mauve sky, the sun further left and larger | high | 4480, 650, 7180, 0, -0.22 | miami | high | 1280 x 720 |
| `low-miami.png` | The `low` view at Miami: the avenue and plaza with warmer light | low | 4474, 28, 6380, 0, -0.06 | miami | high | 1280 x 720 |
| `street-phone.png` | The `street` view on the phone at Medium: a car just ahead with its tail lights, the sun down the avenue (Medium's traffic differs from High's) | street | 4489, 1.8, 5990, 0.04, 0.07 | sunset | medium | 448 x 998 |
| `high-phone.png` | The `high` view on the phone: the sun and mountains above, downtown and the traffic river below | high | 4480, 650, 7180, 0, -0.22 | sunset | medium | 448 x 998 |
| `canyon-phone.png` | The `canyon` view on the phone: tall facades, the sun at the end, craft above, traffic below | canyon | 4483, 110, 6200, 0, 0.02 | sunset | medium | 448 x 998 |

Fourteen desktop views and three phone views at Sunset, three at Midnight and three at Miami.
At street level the original's moods differ mainly in the sky, which those views barely show, so
the Midnight and Miami views are the ones with sky in them.

## Refreshing

`npm run ref:setup` (once), then `npm run ref:shots` (all) or `npm run ref:shots -- --view
street,top`. The original is deterministic at a fixed seed, camera and time once the grain is
pinned (`ref:shots` stops the loop and draws until the frame counter is 0 mod 251): two complete
runs on 2026-12-06 differed by at most two pixels by one level per picture. A refresh should change
nothing else unless the GPU driver changes.

The folder is about 31 MB: the pictures are dense with fine detail and do not compress well;
`top.png` is 2.0 MB, every other picture 1.6 MB or less. They are written losslessly.
