# FigGrid Manual QA Checklist

## Build Checks

- `npm run build`
- `npm run typecheck`
- `npm run test`

## Figma Manual Tests

1. No selection
   - Open the plugin with nothing selected.
   - Expected: generation is disabled and the UI asks for a vector logo.

2. Simple vector logo
   - Select a simple vector or grouped logo.
   - Click Generate All.
   - Expected: one `FigGrid / ...` parent group is created with editable overlay content.

3. Anchors only
   - Enable Anchors only.
   - Click Generate.
   - Expected: anchor points appear under `FigGrid - Anchors`.

4. Handles only
   - Select a logo with cubic or quadratic curves.
   - Enable Handles only.
   - Expected: control lines and endpoint markers appear only on curves.

5. Outlines only
   - Enable Outlines only.
   - Expected: a stroke-only outline overlay follows the selected artwork.

6. Gridline density
   - Generate with Simple density, then Technical density.
   - Expected: Technical creates more construction lines; duplicate lines are clustered.

7. Clear overlay
   - Generate an overlay, then click Clear.
   - Expected: generated FigGrid overlays are removed and original artwork remains.

8. Live text
   - Select a text node.
   - Expected: UI says to convert text to outlines first.

9. Raster image
   - Select an image-filled rectangle.
   - Expected: UI says raster tracing is not supported in v1.

10. Complex vector
   - Select a detailed illustration.
   - Expected: UI warns about complexity; plugin should not crash.
