<p>
  <a href="../README.md">← Back to Drift Portrait</a>
</p>

# Drift Portrait — Use Cases & Reproducible Settings

Practical ways to use **Drift Portrait** locally in the browser with reproducible query-string presets. The app is a static page with no runtime dependencies, runs on **WebGL2** (with optional **WebGPU**), and keeps any local portrait image strictly inside the browser—nothing is uploaded.

## Running Locally

Start a static file server from the repository root:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/index.html` with any of the preset query strings below.

---

## Practical Use Cases

### 1. Portfolio Hero & Ambient Intro Backdrop

Use a restrained, atmospheric particle field behind a personal portfolio header, about page, or speaker intro screen.

- **Reproducible preset:** `index.html?sample=0&edge=deep&palette=silver&mode=1`
- **Motion reference:** [dust.gif](dust.gif) · **Palette reference:** [silver.jpg](silver.jpg)
- **Why this setup works:**
  - `mode=1` (`dust`) provides gentle ambient drift without competing with foreground typography.
  - `edge=deep` softens outer portrait boundaries so the subject blends into a dark canvas.
  - `palette=silver` stays neutral alongside monochrome or minimal UI themes.

---

### 2. Editorial Loops, Release Teasers & Cover Art Captures

Record short canvas loops or stills for music releases, zine headers, newsletters, or social teaser cards.

- **Reproducible preset:** `index.html?sample=0&edge=soft&palette=amber&mode=2`
- **Motion reference:** [wave.gif](wave.gif) · **Palette reference:** [amber.jpg](amber.jpg)
- **Why this setup works:**
  - `mode=2` (`wave`) creates coherent directional ripple motion suited to seamless short loops.
  - `edge=soft` preserves facial structure while keeping perimeter falloff smooth.
  - `palette=amber` adds warm tonal contrast reminiscent of tungsten studio lighting.

---

### 3. Interactive Portrait Inspection & Bio Reveals

Pair a portrait with cursor-driven focus for studio team rosters, creative credits, or interactive exhibition kiosks.

- **Reproducible preset:** `index.html?sample=1&edge=medium&palette=iris&mode=3`
- **Motion reference:** [focus.gif](focus.gif) · **Palette reference:** [iris.jpg](iris.jpg)
- **Why this setup works:**
  - `mode=3` (`focus`) tightens particle convergence so details resolve cleanly on demand.
  - `edge=medium` emphasizes crisp silhouette and feature lines.
  - `palette=iris` adds cool chromatic separation across depth and highlight transitions.

---

### 4. Lighting & Tonal Mood Studies

Test highlight separation and stylized shading before committing to a full compositing, illustration, or color-grading pass.

- **Reproducible preset:** `index.html?sample=1&edge=medium&palette=amber&mode=4`
- **Why this setup works:**
  - `mode=4` (`light`) highlights luminance structure across the portrait field.
  - `edge=medium` produces smooth, continuous edge falloff without harsh clipping.
  - Swap `palette=silver`, `palette=amber`, or `palette=iris` to compare monochrome, warm, and cool treatments side by side.

---

### 5. Kinetic Poster & Title-Sequence Motion Tests

Explore dramatic silhouette breakup and falling particle dynamics for poster concepts, motion boards, or title-card look development.

- **Reproducible preset:** `index.html?sample=0&edge=medium&palette=silver&mode=0`
- **Why this setup works:**
  - `mode=0` (`gravity`) introduces downward pull and dispersion for high-energy transitions.
  - `edge=medium` keeps the initial portrait contour graphic and readable before breakup.

---

### 6. Private Client & Offline Portrait Previews

Open a local portrait directly in `index.html` when reviewing unreleased photography, client headshots, or personal images.

- **Privacy guarantee:** Local image inputs are decoded and rendered entirely in browser memory and are **never uploaded**.
- **Zero runtime dependencies:** Works offline once served from `http://localhost:8000/index.html`.
- **Recommended starting point for custom portraits:** Begin with `?edge=soft&palette=silver&mode=1`, then test `edge=medium` for crisp line-driven portraits or `edge=deep` for softer dark-background framing.

---

## Palette & Motion Presets at a Glance

<table>
  <tr>
    <td align="center" width="33%">
      <img src="silver.jpg" alt="Silver palette example" width="100%" /><br />
      <strong>Silver</strong><br />
      <code>?sample=0&amp;edge=deep&amp;palette=silver&amp;mode=1</code>
    </td>
    <td align="center" width="33%">
      <img src="amber.jpg" alt="Amber palette example" width="100%" /><br />
      <strong>Amber</strong><br />
      <code>?sample=0&amp;edge=soft&amp;palette=amber&amp;mode=2</code>
    </td>
    <td align="center" width="33%">
      <img src="iris.jpg" alt="Iris palette example" width="100%" /><br />
      <strong>Iris</strong><br />
      <code>?sample=1&amp;edge=medium&amp;palette=iris&amp;mode=3</code>
    </td>
  </tr>
</table>

---

## Reproducible URL Parameter Reference

Combine parameters in the query string to share or bookmark an exact configuration:

```text
http://localhost:8000/index.html?sample=0&edge=deep&palette=silver&mode=1
```

| Parameter | Valid Values | Purpose |
| :--- | :--- | :--- |
| `sample` | `0`, `1` | Selects one of the built-in demo portraits (see [CREDITS.md](../CREDITS.md)) |
| `edge` | `soft`, `medium`, `deep` | Controls portrait edge extraction and boundary falloff |
| `palette` | `silver`, `ice`, `amber`, `iris`, `jade`, `ember` | Sets the particle color palette |
| `mode` | `0` (`gravity`), `1` (`dust`), `2` (`wave`), `3` (`focus`), `4` (`light`) | Selects particle motion and shading behavior |

## Choosing Good Local Portraits

- **Clean subject-background separation** produces stronger silhouette edges across all `edge` presets.
- **Even or directional key lighting** gives `mode=4` (`light`) and `edge=medium` richer midtone gradients.
- **High-contrast studio portraits** pair especially well with `edge=medium` and `mode=3` (`focus`) or `mode=0` (`gravity`).

## Demo Portrait Credits

Source details and attributions for the bundled demo portraits (`sample=0` and `sample=1`) are documented in [CREDITS.md](../CREDITS.md).
