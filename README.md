# Synthwave City 64k

An endless 80s-synthwave megacity you fly through, in **one HTML file of 65,268 bytes**.

**Try it:** https://highsierralabs.github.io/Synthwave_City_64k/

| | |
|---|---|
| ![The skyline at sunset: towers, searchlights and flying traffic in front of the striped sun](docs/screenshots/skyline.jpg) | ![Street level: traffic, shop fronts, people and wet asphalt](docs/screenshots/street.jpg) |
| ![A plaza with a wire hologram over a beacon pillar](docs/screenshots/plaza.jpg) | ![Among the rooftops, with sign panels and flying traffic](docs/screenshots/rooftops.jpg) |
| ![The city from above in the Midnight mood](docs/screenshots/midnight.jpg) | ![Over an avenue and a plaza in the Miami mood](docs/screenshots/miami.jpg) |

Neon towers with lit windows and rooms behind the glass. Rivers of flying traffic stacked between
them. Searchlights, beacon pillars and laser fans in the haze. Holographic billboards hanging in the
air. Streets full of headlights, shop fronts and people, mirrored in wet asphalt. A striped sun that
never sets, and a radio that is synthesized while you listen.

This is [Synthwave City](https://github.com/highsierralabs/Synthwave_City) rebuilt under a hard cap
of 65,536 bytes, with two aims: stay as close to the original as that size allows, and ask much less
of the device, so it runs cool on a phone. The original's site is 980,538 bytes in 11 files; this
is one file a fifteenth of that size. There is no server, install, library or asset file. The whole
program is packed inside the page, and everything you see and hear is generated when it opens.

## Run it

**In the browser:** https://highsierralabs.github.io/Synthwave_City_64k/ serves the release file
as it is.

**From the file:** download
[`docs/release/synthwave-city-64k.html`](docs/release/synthwave-city-64k.html) (the download button
on that page) and open it: double-click it on a computer, or open it from Downloads on a phone. It
needs a current browser with WebGL2. Move it as a file, never as pasted text: it is UTF-16, and
pasting breaks it. A web server must send it as `text/html`.

The title shows over the city, already flying. **ENTER** starts the ride and the sound; nothing
plays before it.

On a phone or tablet it starts at Medium detail and never draws more than 60 frames a second; on a
desktop it starts at High and follows the display. When frames run late it lowers its own
resolution, then its detail, and raises the resolution again when they recover.

## Controls

The city starts on an automatic tour.

| | Keyboard and mouse | Touch |
|---|---|---|
| Look around on the tour | Drag; the view drifts back a few seconds after you let go | Drag one finger |
| Zoom on the tour | Mouse wheel | Pinch |
| Take the controls | Double-click, or press a movement key | Double tap |
| Fly | `W` `A` `S` `D`, or the arrow keys | Hold a finger down; drag it to steer |
| Look in free flight | Click the city to capture the pointer, then move the mouse | Drag |
| Down / up | `Q` / `E` | |
| Boost | Hold `Shift` | A second finger |
| Back to the tour | `Space` | The Back to tour button |
| Viewpoints | `1` to `6` | |
| Next mood | `T` | In the menu |
| Next radio station | `R` | In the menu |
| Mute | `M` | In the menu |
| Menu | `Esc` | The ≡ button |

Buildings are solid in free flight: you slide along them.

The menu has three moods (Sunset, Midnight, Miami), three detail levels (applied at once, no
reload), a frame rate cap (30, 60, or the display's own on a desktop), sound, the radio, the city
and full screen. Choices are remembered in the browser.

**Radio.** Three stations play in the city, all of it synthesized as it plays: Sunset FM 88.8
(outrun), Obsidian 93.3 (darksynth) and Velvet 97.1 (chillwave). Pick one in the menu's Radio row or
press `R` to turn the dial. The neon pulses on the beat.

**Other cities.** Every city grows from one number, its seed; the original is 1984. The menu's City
row shows the number of the city you are in, and New loads a random one. The number can also go in
the address, as `?seed=7`, so a city you like can be bookmarked or shared. The street grid, the sun
and the mountains are the same in every city; districts, towers, signs, traffic, the tour and the
music change.

**In the address.** `?seed=7` another city, `?q=low`, `?q=medium` or `?q=high` a detail level for
this visit, `?mood=sunset`, `?mood=midnight` or `?mood=miami`, and `?autostart=1` to skip the title
(without sound).

**Full screen.** The menu has a Full screen row, and on a touchscreen a button beside the menu
button does the same while you fly. Where the browser offers no full screen, the menu says how to
add the page to the home screen instead.

## Beside the original

The same seed grows the same city: the same districts, towers and megatowers on the same 6.4 km
street grid, checked stage by stage for six seeds. The original, in the top half, and this file, in
the bottom half, with the same seed, camera, time and mood:

![The original above and this build below, at street level](docs/compare/pairs/street.jpg)

Of the original's 159 features, 100 are kept, 41 are simplified and 18 are cut
([docs/FIDELITY.md](docs/FIDELITY.md) has a row for each;
[docs/compare/README.md](docs/compare/README.md) has 26 pairs like the one above and what differs
in each). What did not fit:

- **In the menu:** the stats overlay, photo mode, the gamepad, typing a city number, and the table
  of keys.
- **On the radio:** two of the five stations (Starport and Plaza). The three that remain share one
  set of instruments, each with its own tempo, scale, keys, groove and patterns.
- **In the picture:** the detail on the six big ships, the weave and bank of flying traffic, the
  pools of light under the street lamps, and eleven smaller details such as film grain and exhaust
  plumes.

Two differences are on purpose. There are about one and a half times as many billboards as in the
original, because the original's felt sparse. And one billboard in each city is not the original's:
an Easter egg, on a single panel, for whoever finds it.

## Lighter on a phone

By its owner's reading, the original at Medium takes a Pixel 9 Pro XL past 105 °F. Ten minutes of
this build on the same phone, at Medium, took the battery from 81.5 to 87.8 °F, and it held 60
frames a second at full resolution.

Measured on the build machine at the phone's screen size, Medium, on the tour, against the original
measured the same way:

| | This build | The original |
|---|---|---|
| Triangles a frame | 37,500 | 2,106,429 |
| Draw calls a frame | 41 | 60 |
| GPU time a frame, GPU at full clock | 0.227 ms | 1.507 ms |
| Audio nodes made a second | 1.4 to 4 | 42 to 178 |

These figures and the phone's are from the build as it stood before the last size pass, which
turned 16 picture features back on; they were not taken again. [docs/PERF.md](docs/PERF.md) has
the method and the cautions.

## How it fits

| | The original | This build | |
|---|---|---|---|
| Files | 11 | 1 | |
| Size | 980,538 bytes | 65,268 bytes | 6.7%, a fifteenth |
| Sent over the network, with gzip | 285,024 bytes | 65,171 bytes | 23%, under a quarter |

Both are the sites as served, the original's on 7 December 2026 and this build's on 8 December;
the original's is one page and ten scripts. The second row is what each site sent with gzip on,
which gains this build almost nothing because the file is already compressed. How it got there:

- **No library.** TypeScript and GLSL on raw WebGL2, the Web Audio API, and Canvas 2D for the
  billboard art. The original builds on three.js and a post-processing library, and two thirds of
  its bytes are the one script that holds three.js and the app's core.
- **One tile, wrapped.** The city is a single 6.4 km square that repeats. Every shader places its
  geometry relative to the camera, wrapped to the nearest copy, so you can fly forever in any
  direction. Fog and a far fade hide the repeat.
- **Draw only what can be seen.** Building boxes, vehicles and lights are records in textures, and
  their shapes are built in the vertex shader. Each frame the engine lists the records in view and
  draws only those. A frame has about one fiftieth of the original's triangles.
- **Motion on the GPU.** Vehicles are placed along their lanes in the vertex shader from one clock
  value, so traffic costs the CPU nothing per frame.
- **A frugal radio.** A small sequencer writes drums, bass, pads and a lead for Web Audio, and makes
  a handful of audio nodes a second where the original makes dozens.
- **A packer of its own.** The program is bundled, minified, and its shaders are minified by a tool
  written for this build, which renames everything, merges declarations and writes frequent words
  as macros. The result is deflated with zopfli and written as UTF-16 text that the page turns
  back into a program with the browser's own `DecompressionStream`. The wrapper costs 832 bytes.
- **Every optional feature behind a switch.** Each was measured in packed bytes, and the ones that
  bought the least picture per byte were switched off until the file fit
  ([docs/SIZE.md](docs/SIZE.md)). 268 bytes are free.

## Build

Needs [Node.js](https://nodejs.org) 24.

```
npm ci
npm run build      # dist/synthwave-city-64k.html, with its size and the room under 65,536
npm run gate       # types, unit tests, the build under the cap, the packed file against its sources
npm run smoke      # the packed file from disk in Chromium, Firefox and WebKit
npm run input      # the controls, with real mouse, key and touch events
npm run dev -- --layers sky,buildings    # a harness that mounts any set of layers, rebuilt on save
```

The design is in [architecture.md](architecture.md), how to work on the code in
[AGENTS.md](AGENTS.md), and each of the 18 tasks has a plan with its evidence in [plans/](plans).
[docs/BUILD.md](docs/BUILD.md) has the long version of this page: how the build was run and
reviewed, every measurement, and the full list of what was and was not checked.

## Where it came from

[Synthwave City](https://github.com/highsierralabs/Synthwave_City) is the original and the reference
for everything here. The packer and the shader minifier began in
[Synthwave City HTML](https://github.com/highsierralabs/Synthwave_City_html), an earlier single-file
build that made the city as small as it would go, 17,208 bytes; this one spends the whole 64k on
likeness instead.

The original is a different take on [Afterglow City](https://github.com/J-o-h-n-M/afterglow-city) by
John (MIT), a dusk city you fly through, drawn with raw WebGPU in a single HTML file, itself based
on [Abyssal Garden](https://github.com/Noniv/abyssal-garden) by Maksymilian Dendura. The idea of a
procedural city you fly through, with viewpoints on the number keys, detail levels and a
synthesized soundscape, comes from there. No code of either is used.

## What has and has not been tested

It was built and measured on one machine: an RTX 4070 SUPER on Windows. There the automated checks
pass: unit tests, the packed file compared with its sources pixel for pixel at 16 views, a run of
the file from disk in Chromium and in the test builds of Firefox and WebKit, and a scripted pass
over the controls in Chromium. The author has flown it on that desktop and on one Android phone, a
Pixel 9 Pro XL in Chrome, both from a server and as a downloaded file.

It has not been tried in Safari or on an iPhone, on other phones, or on other GPUs. The sound was
checked by measurement and by one listener. The phone's frame rate and temperature were read before
the last size pass and not again. The full record is the last part of
[docs/BUILD.md](docs/BUILD.md).

## Build cost

What the build took, from Claude Code's own records of the session: its usage meter, and the
transcripts of the main session and its 46 subagents, summed by the End of week challenge's
[`build-cost.mjs`](https://github.com/highsierralabs/End_of_week_challenge/blob/main/tools/build-cost.mjs).
The run started on 6 December 2026 at 15:47 Pacific. The figures stop at 17:47 on 7 December, when
this section was written: versions 1.0.0 and 1.0.1 were released and this page was rewritten;
publishing the repository and version 1.1.0 came after.

| | |
|---|---|
| Elapsed, wall clock | 26 h 1 min, waits for the author included (below) |
| Model time, as metered (API time, subagents included; many ran in parallel) | 17 h 10 min |
| Models | Claude Fable 5.2 (`claude-fable-5-2`) for the main session, which designed, orchestrated, checked and released; Claude Opus 5.5 (`claude-opus-5-5`) for all 46 subagents, which wrote nearly all of the code. Review by Codex (`gpt-6.2-astra`) is not in these figures |
| API responses | 5,855 |
| Output tokens | 6,191,534 |
| Input tokens: uncached / written to cache / read from cache | 12,092 / 21,419,672 / 1,598,546,165 |
| Cost at API prices, as metered by Claude Code | $595.75 |
| The account's weekly meter (all models) during the run | from 2% to 28% |

How to read these:

- **The dollar figure is an estimate, not a bill.** The run was on a subscription. $595.75 is what
  Claude Code's meter says the same calls would cost at API prices.
- **The wall clock includes waiting.** The run stopped for the author from 06:35 to 08:08 on
  7 December, and waited on them again for the phone tests and the review after the release. The
  model time is the better measure of the work.
- **The review is not counted.** Eight rounds of code review ran in Codex, which keeps its own
  records; nothing of them is in the table.
- The figures per agent are in [docs/BUILD.md](docs/BUILD.md).

## License

[MIT](LICENSE). Nothing third-party ships in the file; the tools that build it are listed in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
