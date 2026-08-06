<div align="center">

# 📐 FigGrid V3.0 — Figma Plugin

**Automated Logo Construction Overlays & Vector Geometry Generator for Figma**

[![Figma](https://img.shields.io/badge/Figma_Plugin-F24E1E?style=for-the-badge&logo=figma&logoColor=white)](https://www.figma.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Geometry](https://img.shields.io/badge/Math-Bezier_Curves-blueviolet?style=for-the-badge)]()

**FigGrid** is a powerful Figma plugin that transforms selected vector logos and artwork into live, editable brand construction overlays. It calculates vector path geometry, rendering anchor points, control handles, bounding boxes, tangential construction circles, and Golden Ratio gridlines inside your Figma frame.

</div>

---

## 🌟 Key Features

- 🎯 **Vector Path Analysis**: Instantly parses complex SVG path data, Bezier control handles, and anchor vertices.
- ⭕ **Construction Guides**: Generates tangential circles, center-line guides, and modular bounding box grids (1x, 2x, Golden Ratio $\phi$).
- 🎨 **Live Editable Figma Layers**: All overlays are created as native Figma vector groups—never static rasters.
- 🎛️ **Customizable Overlay Specs**: Configure line weights, handle dot radii, guide color palettes, and layer opacity.
- ⚡ **Non-Destructive**: Generates overlays in a isolated layer group named `[FigGrid] Overlays` above your original artboard.

---

## 🏗️ Architecture & File Structure

```
FigGrid/
├── code.ts                          # Main plugin script: path math, node parsing, & Figma scene tree generation
├── ui.html                          # Plugin control panel interface & event messaging
├── manifest.json                    # Figma plugin specification & permission manifest
├── docs/
│   └── cover.png                    # Cover artwork for Figma Community publishing
├── package.json                     # Plugin package manifest & build scripts
├── tsconfig.json                    # TypeScript configuration for Figma API
└── webpack.config.js                # Webpack bundler compiling TypeScript & HTML UI
```

---

## 🛠️ Tech Stack

- **Platform**: Figma Plugin API (`@figma/plugin-typings`)
- **Language**: TypeScript
- **Bundler**: Webpack / ts-loader
- **Math Engine**: Custom Bezier path & vector curve geometry solver

---

## 🚀 Quick Start (Development & Installation)

### Prerequisites
- Desktop Figma App installed
- Node.js 18+

### Setup

1. **Clone Repository**
   ```bash
   git clone https://github.com/nurfarhad/FigGrid.git
   cd FigGrid
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Build the Plugin**
   ```bash
   npm run build
   # Or for continuous development mode:
   npm run watch
   ```

4. **Import into Figma**
   - Open Figma Desktop App.
   - Go to **Plugins > Development > Import plugin from manifest...**
   - Select the `manifest.json` file in the `FigGrid/` project directory.
   - Select any vector frame in Figma and launch **FigGrid**!

---

## 📜 License

MIT License © [Nur Farhad](https://github.com/nurfarhad)
