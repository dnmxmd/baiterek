# baiterek — ascii

The Baiterek monument in Astana, drawn as a cloud of shaded points that are folded into
a grid of source-code characters: the splayed diagrid shaft, the golden egg in its crown,
the stylobate and plaza, and Samruk birds circling overhead.

Open `index.html` in a browser. It runs from the file system, but a static server is
nicer (`python3 -m http.server`, then visit the port).

## What it does

Dust flies in along the lead bird's path and builds the tower from the plaza upwards,
the egg arriving last. Then a 13 second loop: the camera orbits with an eased slow-down,
the egg warms from night to lit, the lift runs up the shaft and back down, and one pass
pushes in on the glazing.

By the legend the monument retells, the poplar Baiterek holds the golden egg that the
bird Samruk lays each year — hence the birds and the egg rather than a sphere.

## Controls

The page is nothing but the canvas; everything is on the keyboard, and `h` shows the
list over the render.

| key | action |
| --- | --- |
| `space` | play / pause |
| `r` | restart the loop |
| `s` | start / stop a WebM recording of the canvas |
| `p` | save the current frame as PNG |
| `[` `]` | step the resolution down / up |
| `h` | show / hide the key list |
| `f` | fullscreen |

Changing the resolution rebuilds the scene at a different canvas size — the character
grid and the point spacing are both derived from it, so lower values are much faster.

## The monument

Heights are metres / 10, so the tower stands 9.7 tall and the egg is 2.2 across.

| part | how it is made |
| --- | --- |
| shaft | two counter-rotating helix families of 7 members each, swept along the waisted radius profile in `PROFILE_Y` / `PROFILE_R`, crossed by 9 rings |
| crown | 12 bezier branches leaving the shaft, flaring out and closing back in around the egg |
| egg | a fibonacci sphere glazed with a diagrid of panels, with a lit observation band under the equator |
| stylobate | three steps and a plinth, each a wedged cylinder so the far side culls |
| plaza | a paved disc, fading out well before its rim |
| flag | a cloth sheet on the mast, rippling each frame, its field painted once: ornament band at the hoist, a 32-rayed sun and the steppe eagle |

Member count is the one number tuned by eye rather than by the real structure: the
lattice has to stay open at the width of a character cell, or it reads as a solid tube.

## Layout

| file | role |
| --- | --- |
| `js/config.js` | every tunable, the material ids and the token table |
| `js/core.js` | seeded RNG, vectors, frames, bezier/resample, sheet normals, the `Points` accumulator, `tube` |
| `js/build.js` | the monument: plaza, stylobate, shaft, crown, egg, mast |
| `js/flyers.js` | Samruk birds, the lift capsule, the flag and the intro dust |
| `js/scene.js` | chunk culling, projection, per-cell depth buffer, shading, gap filling |
| `js/painter.js` | glyph atlas and the cell grid -> pixels composition, plus the HUD |
| `js/main.js` | sizing, the animation loop, keys, capture |

The engine is shared with `../lily-bouquet-web`: `core.js` is the same file and
`painter.js` differs only in its HUD line. `scene.js` drops that project's per-frame
petal sweep and gains material emission, so the egg can light up.

https://baiterek-three.vercel.app
