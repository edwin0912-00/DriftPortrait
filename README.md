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
      <code>?sample=0&amp;edge=mist&amp;palette=silver&amp;mode=1</code>
    </td>
    <td align="center" width="33%">
      <img src="docs/wave.gif" alt="Drift Portrait — Wave mode" width="100%" /><br />
      <strong>Wave</strong><br />
      <code>?sample=0&amp;edge=feather&amp;palette=amber&amp;mode=2</code>
    </td>
    <td align="center" width="33%">
      <img src="docs/focus.gif" alt="Drift Portrait — Focus mode" width="100%" /><br />
      <strong>Focus</strong><br />
      <code>?sample=1&amp;edge=thin&amp;palette=iris&amp;mode=3</code>
    </td>
  </tr>
</table>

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
http://localhost:8000/index.html?sample=0&edge=mist&palette=silver&mode=1
```

| Parameter | Options | Description |
| :--- | :--- | :--- |
| `sample` | `0`, `1` | Built-in demo portrait (see [CREDITS.md](CREDITS.md)) |
| `edge` | `feather`, `thin`, `gaussian`, `mist` | Portrait edge extraction and falloff |
| `palette` | `silver`, `amber`, `iris` | Particle color palette |
| `mode` | `0` (`gravity`), `1` (`dust`), `2` (`wave`), `3` (`focus`), `4` (`light`) | Motion and shading mode |

## Use Cases

- **Portfolio & intro backdrops:** `?sample=0&edge=mist&palette=silver&mode=1` for subtle ambient drift behind headings.
- **Editorial loops & cover teasers:** `?sample=0&edge=feather&palette=amber&mode=2` for warm directional wave captures.
- **Interactive bio & focus reveals:** `?sample=1&edge=thin&palette=iris&mode=3` for sharp feature convergence.
- **Lighting & kinetic studies:** `?sample=1&edge=gaussian&palette=amber&mode=4` (`light`) or `?sample=0&edge=thin&palette=silver&mode=0` (`gravity`).
- **Offline private portrait previews:** Load local photos straight into `index.html` with zero uploads and zero runtime dependencies.

See [docs/use-cases.md](docs/use-cases.md) for full scenarios, portrait selection tips, and reproducible presets.

## Demo Portraits

Source details and credits for the bundled demo portraits (`sample=0` and `sample=1`) are listed in [CREDITS.md](CREDITS.md).

## Rendering details

The demo places luminance samples on a shallow curved surface. It does not infer a 3D scan. The image is cropped to a centered 3:4 window, so keep the face near the center. For the built-in images the framing is set in [demo.js](demo.js).

[particles.js](particles.js) measures distance to the source boundary. Feather fades brightness, Thin drops individual samples, Gaussian smooths an inset mask with a separable Gaussian kernel, and Mist adds seeded displacement to a sparse falloff. The random seed stays fixed during animation. Particle budgets are measured before masking.

Select WebGPU on a compatible browser over HTTPS or localhost. Press Escape to hide or restore the controls. Add `&clean` to a preset URL for an unobstructed capture. To check the masks with Node.js 22.16 or later, run `node test.mjs`.
