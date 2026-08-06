![FigGrid V3.0 Banner](docs/cover.png)

# FigGrid V3.0 — Figma Plugin

**FigGrid V3.0** is a Figma plugin that generates editable construction overlays from any selected vector logo or artwork. It reveals anchor points, Bezier handles, outlines, and custom gridlines — all as live, editable Figma layers right inside your frame.

---

## ✨ Features

- **Anchors** — Editable square markers at every anchor point
- **Handles** — Bezier control arm lines and endpoint circles
- **Outlines** — Full vector outline of the artwork
- **Gridlines** — Smart construction lines connecting key points at any angle (not just 0°/90°)
- **Boxer** — Square pixel grids sized by logo percentage or an exact box count across the selected width or height
- **Safer** — Clear-space diagrams measured from a logo element, symbol, or percentage fallback
- Generated layers are placed **inside the same Frame** as the original artwork
- Clean, premium dark UI built for Figma's plugin panel
- 100% offline — no internet connection required

---

## 📸 Module Previews

| **Grider** | **Boxer** | **Safer** |
|:---:|:---:|:---:|
| ![Grider Module](docs/grider.png) | ![Boxer Module](docs/boxer.png) | ![Safer Module](docs/safer.png) |

---

## 🚀 How to Run the Plugin (No Build Needed)

The plugin is **pre-built** — `dist/code.js` and `dist/ui.html` are already included. You only need to download the folder and point Figma at `manifest.json`.

> **You must download the ENTIRE folder, not just `manifest.json`.**
>
> `manifest.json` is just a pointer — it references `dist/code.js` and `dist/ui.html` which must exist **in the same folder** next to it. If you copy only `manifest.json` to another location the plugin will fail to load with an `ENOENT` / "Unable to load code" error.
>
> ✅ Correct: Download the whole repo → keep all files together → import `manifest.json` from inside that folder
> ❌ Wrong: Copy only `manifest.json` to your Desktop or Downloads

### Step-by-Step

**Step 1 — Download the full repository**

Click the green **Code** button → **Download ZIP** → Extract the ZIP file to any folder on your computer.

Or clone it:
```bash
git clone https://github.com/nurfarhad/FigGrid.git
```

After extracting, your folder should look like this:
```
FigGrid/
├── manifest.json      ← you will import this
├── dist/
│   ├── code.js        ← must exist
│   └── ui.html        ← must exist
├── src/
├── package.json
└── ...
```

**Step 2 — Open the Figma desktop app**

> ⚠️ You must use the **Figma desktop app**. The browser version of Figma does NOT support loading development plugins from a local folder.

**Step 3 — Import the plugin**

In Figma: **Main Menu → Plugins → Development → Import plugin from manifest…**

Navigate to the `FigGrid` folder you extracted and select `manifest.json`.

**Step 4 — Use the plugin**

Open any Figma file, select a vector shape, then run:  
**Main Menu → Plugins → Development → FigGrid V3.0**

---

## 🛠 Development Setup (Only if you want to modify the source)

```bash
# Install dependencies
npm install

# Build both UI and plugin backend
npm run build

# Type-check without building
npm run typecheck

# Run geometry unit tests
npm run test
```

After building, reload the plugin in Figma via **Plugins → Development → FigGrid V3.0 → Reload plugin**.

---

## 📖 How to Use

1. Open a Figma file with a vector logo or artwork
2. Select **one** vector, group, frame, or component
3. Open **FigGrid V3.0** from Plugins → Development
4. Toggle the modules you want: **Anchors**, **Handles**, **Outlines**, **Gridlines**
5. Adjust **Stroke Size**, **Anchor Points size**, and **Extend %** for gridlines
6. Click **Generate** (active modules only) or **Generate All** (all four modules)
7. Use **Clear** to remove previously generated overlays

In **Boxer**, the default **Box Count** mode generates an exact number of square cells across the logo's width or height. Switch to **Size %** to size cells as an exact percentage of that axis. Both modes share the Width/Height dimension picker and accept slider, stepper, and typed input.

In **Safer**, choose a nested logo element such as a symbol, icon, or outlined letter to define **X**. Its width or height can be multiplied from 0.5× to 4× to create the clear space. The generated diagram includes the protected logo bounds, outer boundary, margin areas, and repeated reference marks. Percentage remains available as a fallback for single-path artwork.

---

## 🗂 Project Structure

```
FigGrid/
├── manifest.json          ← Figma loads this (no build needed)
├── dist/
│   ├── code.js            ← Pre-built plugin backend (Figma sandbox)
│   └── ui.html            ← Pre-built plugin UI (fully self-contained)
├── src/
│   ├── main/              ← Figma Plugin API: selection, overlay, settings
│   ├── ui/                ← React plugin UI (App.tsx, styles.css)
│   ├── geometry/          ← Pure TS: SVG parsing, path geometry, gridlines
│   └── shared/            ← Types, defaults, branding
├── tests/
│   ├── geometry/          ← Vitest unit tests for geometry engine
│   └── shared/            ← Vitest unit tests for settings and defaults
└── docs/                  ← Release notes, test plan
```

---

## ⚠️ Known Limitations

- Only **one node** can be selected at a time — group artwork first if needed
- **Live text** must be converted to outlines before generating
- **Raster images** are not supported
- Very complex vectors may produce noisy gridlines — reduce **Extend %** or disable Diagonals
- SVG `arc` (`A`) path commands are approximated as straight segments

---

## 🐛 Troubleshooting

### "Unable to load code" / `ENOENT: no such file or directory, lstat '...\dist\code.js'`

This is the most common error. It means `manifest.json` cannot find the `dist/` folder.

**Cause:** You moved `manifest.json` out of the project folder, or you only downloaded `manifest.json` without the rest of the files.

**Fix:**
1. Download the **entire repository** (not just `manifest.json`)
2. Keep all files in the same folder — never move `manifest.json` out
3. Re-import `manifest.json` in Figma from inside the full project folder

---

### "This plugin is disabled" or "plugin not found"

Re-import the plugin: **Plugins → Development → Import plugin from manifest…**

---

### Works on one PC but not another

- Make sure the **entire folder** (including `dist/`) is on the new computer — not just `manifest.json`
- Use the **Figma desktop app** on the new machine, not the browser
- Re-import `manifest.json` on the new machine

---

### "SVG export failed. TextDecoder is not defined"

Reload the development plugin — this fix is already included in the current build.

---

## 👤 Author

**Nur Farhad** — UI/UX Designer & Developer  
[LinkedIn](https://www.linkedin.com/in/nurfarhad/) · [GitHub](https://github.com/nurfarhad)

---

## 📄 License

MIT — free to use, share, and modify.
