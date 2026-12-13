<div align="center">
  <img src="docs/mark.svg" alt="Drift Portrait mark" width="48" height="48" />
  <h1>Drift Portrait</h1>
  <p>
    Browser portrait particle renderer built on <strong>WebGL2</strong> with optional <strong>WebGPU</strong>.<br />
    Static app · No runtime dependencies · Local images stay in your browser and are never uploaded.
  </p>
</div>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/dust.gif" alt="Drift Portrait — Dust mode" width="100%" /><br />
      <strong>Dust</strong><br />
      <code>?sample=0&amp;edge=deep&amp;palette=silver&amp;mode=1</code>
    </td>
    <td align="center" width="33%">
      <img src="docs/wave.gif" alt="Drift Portrait — Wave mode" width="100%" /><br />
      <strong>Wave</strong><br />
      <code>?sample=0&amp;edge=soft&amp;palette=amber&amp;mode=2</code>
    </td>
    <td align="center" width="33%">
      <img src="docs/focus.gif" alt="Drift Portrait — Focus mode" width="100%" /><br />
      <strong>Focus</strong><br />
      <code>?sample=1&amp;edge=medium&amp;palette=iris&amp;mode=3</code>
    </td>
  </tr>
</table>

Press and drag through the face to pull nearby points into orbit. A touch lights nearby particles, then the glow travels through connected cells and fades. Particles travel past the camera on a separate depth path. Use **Music** to select a local audio file. Bass affects the motion and launches soft waves. The portable checkout ships without an audio file.

## Quick Start

Serve the directory locally with Python's built-in static server:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/index.html` in a WebGL2-capable browser (WebGPU is used optionally when supported). You can also open any local portrait image from disk directly inside the page—files are processed locally in browser memory and never uploaded.

## Palettes

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/silver.jpg" alt="Silver palette" width="100%" /><br />
      <strong>Silver</strong> (<code>palette=silver</code>)
    </td>
    <td align="center" width="33%">
      <img src="docs/amber.jpg" alt="Amber palette" width="100%" /><br />
      <strong>Amber</strong> (<code>palette=amber</code>)
    </td>
    <td align="center" width="33%">
      <img src="docs/iris.jpg" alt="Iris palette" width="100%" /><br />
      <strong>Iris</strong> (<code>palette=iris</code>)
    </td>
  </tr>
</table>

## Reproducible URL Settings

Configure the initial view directly through the query string:

```text
http://localhost:8000/index.html?sample=0&edge=deep&palette=silver&mode=1
```

| Parameter | Options | Description |
| :--- | :--- | :--- |
| `sample` | `0`, `1` | Built-in demo portrait (see [CREDITS.md](CREDITS.md)) |
| `edge` | `soft`, `medium`, `deep` | Portrait edge extraction and falloff |
| `palette` | `silver`, `ice`, `amber`, `iris`, `jade`, `ember` | Particle color palette |
| `mode` | `0` (`gravity`), `1` (`dust`), `2` (`wave`), `3` (`focus`), `4` (`light`) | Motion and shading mode |

## Use Cases

- **Portfolio & intro backdrops:** `?sample=0&edge=deep&palette=silver&mode=1` for subtle ambient drift behind headings.
- **Editorial loops & cover teasers:** `?sample=0&edge=soft&palette=amber&mode=2` for warm directional wave captures.
- **Interactive bio & focus reveals:** `?sample=1&edge=medium&palette=iris&mode=3` for sharp feature convergence.
- **Lighting & kinetic studies:** `?sample=1&edge=medium&palette=amber&mode=4` (`light`) or `?sample=0&edge=medium&palette=silver&mode=0` (`gravity`).
- **Offline private portrait previews:** Load local photos straight into `index.html` with zero uploads and zero runtime dependencies.

See [docs/use-cases.md](docs/use-cases.md) for full scenarios, portrait selection tips, and reproducible presets.

## Demo Portraits

Source details and credits for the bundled demo portraits (`sample=0` and `sample=1`) are listed in [CREDITS.md](CREDITS.md).

## Rendering details

The demo places luminance samples on a shallow curved surface. It does not infer a 3D scan. The image is cropped to a centered 3:4 window, so keep the face near the center. For the built-in images the framing is set in [demo.js](demo.js).

[particles.js](particles.js) measures distance to the source boundary. Each depth preset combines feathering, a separable Gaussian mask and seeded 3D scatter. Edge thinning is limited to 3–9% within the visible transition. The random seed stays fixed during animation. Particle budgets are measured before masking.

Select WebGPU on a compatible browser over HTTPS or localhost. Press Escape to hide or restore the controls. Add `&clean` to a preset URL for an unobstructed capture. To check the masks with Node.js 22.16 or later, run `node test.mjs`.

The six round swatches change the palette while the scene keeps playing. Two square color inputs set the base and the local glow. The URL keeps these choices as six-digit RGB values (`base`, `cold`). Press R to replay. Demo surface depth is synthesized from the photo coordinates. Near-camera particles follow separate paths across the camera plane.

## Motion controls

Tap the canvas on a phone and allow motion access if requested. Your starting orientation defines the neutral camera. The orbit is limited to ±25° horizontally and ±15° vertically. Double tap to recenter. Add `gyro=off` to the query string to skip sensor activation. Use HTTPS or localhost. Mouse and touch attraction remain available without motion access.

## Interactive audio

The demo accepts a single local music file. For an interactive arrangement, add a local parts/ directory with seven 24-second stereo FLAC loops named bed, space, pulse, bowl, turn, touch and tail. Open index.html?parts=1 to use them. The playback clock starts all parts together. Tilt changes the counterline and room, contact opens the rhythm, and the same wave events that drive the particles feed a decaying return. The portable checkout excludes the private audio assets.

## Local illumination

A single contact seeds a damped wave in an occupied 3D grid. Each cell exchanges energy with up to six neighbors. The default particle and glow colors are #82a6cf and #a1d6ff from PartyCLIs V7. The input and release still control the interactive sound.

## Authorship and rights

Original project code by [Edwin Novak](https://github.com/edwin0912-00). Publication grants no additional license to reuse, modify or redistribute this work. Existing licenses, contributor rights and third-party notices remain in effect. See [portrait credits](CREDITS.md) for the sample images.
