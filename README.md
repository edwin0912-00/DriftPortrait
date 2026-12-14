<div align="center">

<img src="docs/mark.svg" alt="" width="88" height="88">

# Drift Portrait

**Pull a portrait apart with your finger. Let go and watch it settle.**

A browser instrument for portraits, motion and sound by [Edwin Novak](https://github.com/edwin0912-00).

![Rendering](https://img.shields.io/badge/Rendering-WebGL2%20%2B%20WebGPU-253b51?style=flat-square)
![Audio](https://img.shields.io/badge/Audio-Web%20Audio-35584c?style=flat-square)
![Runtime](https://img.shields.io/badge/Runtime-Zero%20dependencies-41414b?style=flat-square)

[Run it](#run-it) · [Control Room](#control-room) · [Particle motion](#particle-motion) · [Sound](#sound) · [Embed](#embed) · [Measurements](#measurements) · [Six studies](docs/use-cases.md)

</div>

<table>
<tr>
<td width="33%" align="center"><img src="docs/assembly.gif" width="100%" alt="Amber points drift into Vermeer's portrait"><br><b>Assemble</b><br><sub>Dust settles into a face.</sub></td>
<td width="34%" align="center"><img src="docs/contact.gif" width="100%" alt="Points follow a simulated drag across the cheek and spring back"><br><b>Touch</b><br><sub>Drag, release, watch the light fade.</sub></td>
<td width="33%" align="center"><img src="docs/tilt.gif" width="100%" alt="A simulated phone tilt moves the viewpoint around a portrait by Dorothea Lange"><br><b>Orbit</b><br><sub>The camera moves around a fixed subject.</sub></td>
</tr>
</table>

## Run it

Serve the checkout with any static server. With Python 3 installed, run the following command from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the demo](http://127.0.0.1:8000/). Choose **Pearl** or **Mother**, or use **Open image** to try a portrait from your device. The browser decodes local images in memory. There is no upload endpoint.

- Hold and drag to pull nearby points toward your finger. Release to let them drift back.
- On a phone, use HTTPS. Tap the portrait and grant motion access if prompted. Double tap to recenter.
- Round swatches switch palettes. Two square controls edit the particle and glow colors independently.
- **R** replays the entrance. **Escape** hides or restores the interface.

## Control Room

Open [Control Room V8.1](http://127.0.0.1:8000/editor/) on the same local server or choose **Control Room** in the demo. This is the original PartyCLIs WebGL2 editor adapted for Drift Portrait. It requires floating-point render targets. The demo and the editor have independent renderers.

![Control Room with the Pearl sample and the particle settings panel](docs/control-room.jpg)

- **Швидко** gives you the main controls. **Детально** opens searchable settings for motion, physics, focus, touch, color and rendering.
- **Аудіо** lets you select a local track and route seven frequency bands to waves or motion. Press the music button to play it.
- **Зберегти** and **Завантажити** store and recall a preset in this browser. **Експорт** and **Імпорт** exchange PartyCLIs V8 JSON files with all 80 settings, bands and routes. They contain no image or audio.
- **Свій портрет** opens a local image. **Інший приклад** switches between the two sample portraits. The editor derives a curved depth surface from the image in memory. A fitted private mesh and soundtrack are not required.

## Particle motion

[The sampler](particles.js) reads a 256 × 256 luminance grid. A distance field and a Gaussian mask soften the crop. Seeded offsets distribute points in depth on a shallow curved surface. A single photo supplies color and shape cues, so the view is best from the front.

| Interaction | How it works |
| --- | --- |
| [Drag and release](motion.js) | Each point keeps velocity and displacement. A damped spring pulls it home after release. |
| [Contact light](resonance.js) | An impulse travels through occupied cells of a 3D grid at a fixed 120 Hz simulation step. Empty gaps interrupt the wave. |
| [Phone tilt](orbit.js) | Relative orientation drives a smoothed orbit up to ±25° horizontally and ±15° vertically. |
| [Camera pass](gl.js) | A separate stream of particles moves toward the lens and past its near plane. |
| [WebGPU](gpu.js) | A compute pass updates particle state before instanced drawing. Both renderers use the same gesture model. |

### Reproduce a look

Append a query string to the demo URL. Use `&clean` to capture a frame without controls.

<table><tr>
<td width="33%"><img src="docs/silver.jpg" width="100%" alt="Silver portrait"><br><code>?sample=0&amp;edge=deep&amp;palette=silver&amp;mode=1</code></td>
<td width="33%"><img src="docs/amber.jpg" width="100%" alt="Amber portrait"><br><code>?sample=0&amp;edge=soft&amp;palette=amber&amp;mode=2</code></td>
<td width="33%"><img src="docs/iris.jpg" width="100%" alt="Violet portrait"><br><code>?sample=1&amp;edge=medium&amp;palette=iris&amp;mode=3</code></td>
</tr></table>

## Sound

Choose **Music** to play a local track. Bass changes the motion and can trigger light. For an interactive arrangement, supply seven stereo FLAC loops of exactly 24 seconds each under `parts/` and open [the multitrack view](http://127.0.0.1:8000/?parts=1). The public checkout contains the [mixer](loop.js) and no private recordings.

| Files | What you hear |
| --- | --- |
| `bed.flac`, `space.flac`, `pulse.flac`, `bowl.flac` | The underlying arrangement and room sound |
| `turn.flac` | A counterline whose level and stereo position follow movement |
| `touch.flac` | A rhythmic part with a pitched attack when you touch the image |
| `tail.flac` | A return that swells with a wave and fades after release |

All seven sources start at the same Web Audio timestamp. Gestures change gains and stereo position without restarting the loops.

## Embed

Use [embed.js](embed.js) for a portfolio or exhibition page. Supply a dedicated canvas with a CSS width and height, and a flat Float32Array of x, y, z and luminance values. See [readPortrait](demo.js) for a browser-only conversion from a photograph. The embedded renderer uses WebGL2.

```js
import { mountPortrait } from './embed.js'

const portrait = await mountPortrait(document.querySelector('#portrait'), {
  points,
  labels: document.querySelectorAll('.hero-title'),
  player: document.querySelector('#player-dialog'),
  sound: false
})
```

The renderer pauses when the page is hidden, the player dialog opens or less than 12% of the canvas is visible. Vertical touch scrolling remains available. Enable `sound` only when the seven loops are deployed beside the module in `parts/`. Use `portrait.setPaused(true)` for another overlay and `portrait.destroy()` when removing the canvas. Keep navigation outside the canvas so it works even if WebGL is unavailable.

## Measurements

One five-second browser run per renderer on an Apple M4 Pro, Chromium 145, 960 × 660 at 1×. The table measures animation frame callbacks on the Pearl preset. The two presets use different point budgets, so the results describe each preset's performance.

| Renderer | Candidate samples before masking | Mean FPS | 95th percentile frame interval |
| --- | ---: | ---: | ---: |
| WebGL2 | 220,000 | 120.0 | 10.1 ms |
| WebGPU | 500,000 | 110.8 | 16.5 ms |

The GIFs use browser-rendered frames with scripted gestures and simulated device orientation. Physical phone performance varies. Run the numerical checks with Node.js 22.16 or later.

```sh
npm test
```

[Image sources](CREDITS.md) · [Studio projects](https://github.com/edwin0912-00/studio-projects)

## Authorship and rights

Original project code by [Edwin Novak](https://github.com/edwin0912-00). Publication grants no additional license to reuse, modify or redistribute this work. Existing licenses, contributor rights and third-party notices remain in effect. See [portrait credits](CREDITS.md) for the sample images.
