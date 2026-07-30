# FigGrid — Figma Plugin

**FigGrid** is a Figma plugin that generates editable construction overlays from any selected vector logo or artwork. It reveals anchor points, Bezier handles, outlines, and custom gridlines — all as live, editable Figma layers right inside your frame.

> 🔄 The plugin is currently under Figma Community review. Until it is publicly available, you can run it directly in Figma using the steps below.

---

## ✨ Features

- **Anchors** — Editable square markers at every anchor point
- **Handles** — Bezier control arm lines and endpoint circles
- **Outlines** — Full vector outline of the artwork
- **Gridlines** — Smart construction lines connecting key points at any angle (not just 0°/90°)
- Generated layers are placed **inside the same Frame** as the original artwork
- Clean, premium dark UI built for Figma's plugin panel

---

## 🚀 Run the Plugin (No Build Needed)

The plugin is **pre-built** — `dist/code.js` and `dist/ui.html` are already included. You only need to point Figma at `manifest.json`.

### Steps

1. **Download or clone this repository**

   ```bash
   git clone https://github.com/nurfarhad/FigGrid.git
   ```

   Or click **Code → Download ZIP**, then extract it anywhere on your computer.

2. **Open Figma desktop app** (the browser version does not support development plugins)

3. Go to **Plugins → Development → Import plugin from manifest…**

4. Navigate to the downloaded folder and select **`manifest.json`**

5. Open any Figma file, select a vector shape, and run **FigGrid** from **Plugins → Development → FigGrid**

> ⚠️ You must use the **Figma desktop app** — the web version does not support loading development plugins from a local manifest.

---

## 🛠 Development Setup

Only needed if you want to modify the source code and rebuild.

```bash
# Install dependencies (only needed once)
npm install

# Build both the UI and plugin code
npm run build

# Type-check without building
npm run typecheck

# Run geometry unit tests
npm run test
```

After building, reload the plugin in Figma via **Plugins → Development → FigGrid → Reload plugin**.

---

## 📖 How to Use

1. Open a Figma file with a vector logo or artwork
2. Select one vector, group, frame, or component
3. Open **FigGrid** from Plugins → Development
4. Toggle the modules you want: **Anchors**, **Handles**, **Outlines**, **Gridlines**
5. Adjust **Stroke Size**, **Anchor Points**, and **Extend %** as needed
6. Click **Generate** (active modules only) or **Generate All** (all modules)
7. Use **Clear** to remove previously generated overlays

---

## 🗂 Project Structure

```
FigGrid/
├── manifest.json          ← Figma loads this (no build needed to use)
├── dist/
│   ├── code.js            ← Pre-built plugin backend (Figma sandbox)
│   └── ui.html            ← Pre-built plugin UI (fully self-contained)
├── src/
│   ├── main/              ← Figma Plugin API: selection, overlay, settings
│   ├── ui/                ← React plugin UI (App.tsx, styles.css)
│   ├── geometry/          ← Pure TS: SVG parsing, path geometry, gridlines
│   └── shared/            ← Types, defaults, branding
├── tests/
│   └── geometry/          ← Vitest unit tests
└── docs/                  ← Release notes, test plan
```

---

## ⚠️ Known Limitations

- Only **one node** can be selected at a time — group artwork first if needed
- **Live text** must be converted to outlines before generating
- **Raster images** are not supported
- SVG arc commands are approximated as straight segments
- Very complex vectors may produce noisy gridlines — reduce **Extend %** or disable Diagonals

---

## 🐛 Troubleshooting

**Plugin shows error on load / "Unable to load code"**
- Make sure both `dist/code.js` and `dist/ui.html` exist in the folder
- Re-import `manifest.json` in Figma if it cached a previous failed load
- You must use the **Figma desktop app**, not the browser version

**Works on one PC but not another**
- No internet connection is required — the plugin is 100% offline
- Make sure the entire folder (not just `manifest.json`) is present on the new computer
- Re-import `manifest.json` on the new machine via **Plugins → Development → Import plugin from manifest…**

---

## 👤 Author

**Nur Farhad** — UI/UX Designer & Developer  
[LinkedIn](https://www.linkedin.com/in/nurfarhad/) · [GitHub](https://github.com/nurfarhad)

---

## 📄 License

MIT — free to use, share, and modify.
