# Gridsmith Manual QA Checklist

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
   - Expected: one `Gridsmith / ...` parent group is created with editable overlay content.

3. Anchors only
   - Enable Anchors only.
   - Click Generate.
   - Expected: anchor points appear under `Gridsmith - Anchors`.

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
   - Expected: generated Gridsmith overlays are removed and original artwork remains.

8. Live text layer
   - Select a live text node (or a logo containing live text) and click Generate All.
   - Expected: overlays align to the letter shapes, the text layer remains live and editable, and the text is tinted `#bfbfbf`.

9. Text layer with a missing font
   - Select a text layer whose font is missing on the machine and click Generate All.
   - Expected: overlays still generate from the rendered letter shapes, the text keeps its original colour, and the UI displays the missing-font warning.

10. Text letter used as the Safer reference
   - Select a lockup containing a text node, open Safer → Logo Element, and choose the text layer/letter as Spacing Element.
   - Expected: the text node is selectable as X and Safer generates corner reference marks from it.

11. Logo with strokes or effects
   - Select a logo with thick outside/centre strokes and a drop shadow or blur, then click Generate All.
   - Expected: overlays align to the outer visual edge of the strokes and are not shifted or shrunk by the shadow/blur.

12. Logo inside an auto-layout frame
   - Select a logo inside a horizontal or vertical auto-layout frame and generate overlays.
   - Expected: the overlay group uses absolute positioning, aligns over the logo, and auto-layout siblings do not move.

13. Logo inside a frame with a background colour
   - Select a frame containing a logo and give the frame itself a background fill or border stroke, then click Generate All.
   - Expected: overlays wrap the logo artwork inside the frame with no anchors placed at the frame corners.

14. Anchor and handle cap warnings
   - Select artwork with more than 500 anchors or handles and click Generate All.
   - Expected: generation succeeds at 500 items and the UI displays `Showing 500 of ...` warnings.

15. Large selection and hidden unsupported layers
   - Select a frame with a hidden text/slice/image child (or > 3,000 nodes).
   - Expected: hidden unsupported layers do not block generation; selections over 3,000 nodes stay responsive and warn to select just the logo.

16. Raster image
   - Select an image-filled rectangle.
   - Expected: UI says raster tracing is not supported in v1.

17. Complex vector
   - Select a detailed illustration.
   - Expected: UI warns about complexity; plugin should not crash.

11. Boxer percentage sizing
   - Open Boxer, select Size %, choose Width, and change the value using the slider, plus/minus buttons, and typed input.
   - Switch to Height and generate again.
   - Expected: the square cell size is the selected percentage of the chosen axis, all controls stay synchronized, and saved percentage/axis settings persist.

12. Boxer exact count across width
   - Open Boxer, select Box Count and Width, then enter 24 using the numeric field.
   - Expected: exactly 24 square cells span the selected logo width before margin extension.

13. Boxer exact count across height
   - Switch the count axis to Height and enter a different count.
   - Expected: exactly the selected number of square cells span the logo height, with whole cells centered on the other axis.

14. Boxer count controls and limits
   - Change the count using the slider, plus/minus buttons, typed input, and keyboard arrows on the slider.
   - Expected: every control stays synchronized and values are constrained to 2–100.

15. Boxer shared axis preference
   - Choose Height in Size %, switch to Box Count, then switch back.
   - Expected: Height remains selected in both modes and the live cell-size feedback updates for the current mode.

16. Safer logo-element source
   - Select a grouped logo with a named symbol or icon layer, open Safer, and inspect the Spacing Element menu.
   - Expected: nested vector elements are available, meaningful compact elements are ranked first, and the entire selection remains a fallback.

17. Safer reference measurement
   - Choose an element, switch between Width and Height, and test 0.5×, 1×, and 2× clearance.
   - Expected: the calculated pixel clearance and generated margin match the chosen dimension multiplied by the displayed value.

18. Safer diagram output
   - Generate in Logo Element mode.
   - Expected: a dashed outer boundary and four logo-edge guides form a 3×3 diagram; corner areas are subtly shaded and contain repeated copies of the chosen reference element.

19. Safer percentage fallback
   - Select Percentage, enter 25%, and generate.
   - Expected: the margin is 25% of the shorter logo side; the guide grid and areas render with “25%” centered in all four corner cells.

20. Outer migration
   - Open a file with settings saved by the previous Outer implementation.
   - Expected: the Safer tab opens, percentage sizing and stroke preferences are preserved, and no stale Outer controls appear.
