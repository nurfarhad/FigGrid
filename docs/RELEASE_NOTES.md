# Gridsmith Release Notes

## 3.1.0

- **Text layer support**: Live text layers now work directly without converting text to outlines, and stay editable after generation. Text with missing fonts skips grey recolouring and shows a clear warning.
- **Stroke & effect alignment fix**: Geometry export now measures a temporary clone's render bounds with drop shadows/blurs stripped and container backgrounds cleared, so overlays align accurately to stroked edges and skip frame corner anchors.
- **Auto-layout & instance parent fix**: Overlays skip instance parents, resolve a safe container, and use absolute positioning inside auto-layout frames so siblings stay put.
- **Safer error recovery**: Failed generations clean up any partial layers, preserve previously generated overlays, and always clear the busy indicator.
- **Performance & responsiveness**: Straight handle, gridline, Boxer, and Safer lines now use native Figma vector nodes instead of per-line SVG imports; selection checks are debounced, single-pass, skip hidden layers, and stop early on huge selections; settings saves are debounced.
- **Cap warnings**: When complex artwork exceeds the 500-anchor or 500-handle display limit, the UI now displays a formatted warning.

## Rebrand — plugin renamed from its previous name to Gridsmith to comply with Figma Community naming guidelines. No functional changes.

- New Gridsmith logo (Anchor Curve mark) added to the plugin header and brand assets.

## Unreleased

- Restored the stable 380 x 560 plugin shell with a scrollable content area and a persistent, unclipped action footer.
- Removed tab-dependent window auto-resizing that caused clipped controls and excessive empty space.
- Replaced Boxer and Safer stepper text glyphs with crisp SVG icons and repaired malformed helper separators.
- Restored the creator LinkedIn icon and profile link beside the Refresh control.
- Renamed Outer to Safer and migrated existing Outer preferences automatically.
- Added logo-element clear-space sizing using a nested symbol, icon, group, or outlined letter as X.
- Added Width/Height measurement, 0.5×–4× clearance multipliers, and a percentage fallback.
- Rebuilt Safer output as a complete 3×3 clear-space diagram with subtle margin areas, dashed guide boundaries, and repeated reference artwork.
- Made all Safer diagram layers permanent and removed their redundant toggles.
- Added the selected percentage as a label in every corner cell when Percentage mode is used.
- Added Boxer sizing modes for percentage-based cells and exact box counts.
- Made Box Count the first and default Boxer sizing mode.
- Added a shared Width/Height axis choice for both Boxer sizing modes.
- Replaced the tab-like axis control with distinct horizontal/vertical dimension cards.
- Upgraded Size % and Box Count with matching sliders, typed input, and increment/decrement controls.
- Removed Boxer preset rows to keep the panel focused and uncluttered.
- Added live calculated cell-size/count feedback and safe limits for high-density grids.
- Added backward-compatible Boxer axis migration and geometry regression tests.

## 0.1.0 MVP

- Added Vite + React + TypeScript Figma plugin scaffold.
- Added main/UI message passing and settings persistence.
- Added selection validation for supported vector-like nodes, live text, raster image fills, empty selections, and multi-selection.
- Added local SVG export through the Figma Plugin API.
- Added local SVG/path parsing for path, rect, circle, ellipse, line, polyline, and polygon elements.
- Added anchor, handle, outline, and gridline overlay generation.
- Added density, sensitivity, color, opacity, stroke width, point size, placement, locking, and clear preferences.
- Added unit tests for parser, Bezier extrema, clustering, SVG parsing, and gridline generation.
- Added manual QA checklist.
