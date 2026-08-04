# Safer Audit

## Reference-image findings

The supplied brand-guideline examples consistently treat clear space as a documented identity rule rather than a generic percentage. The recurring pattern is:

1. A recognizable unit is taken from the identity: a symbol, icon, diamond, letter height, or an explicit **X**.
2. The rule states a multiplier such as 0.5×, 1×, or 2×.
3. The logo boundary and safe-zone boundary are both visible.
4. Guide lines divide the result into a clear 3×3 structure around the protected artwork.
5. The reference unit is repeated in the margin cells so the measurement can be understood without reading plugin settings.

Percentage-based margins appear useful as a fallback, but communicate less about the identity system.

## Previous Outer implementation

| Area | Previous behavior | Gap |
| --- | --- | --- |
| Naming | “Outer” | Described location, not purpose |
| Source | Percentage of the shorter logo side | Could not use a real identity element as X |
| Controls | Percentage presets and two output toggles | Presentation was configured before the spacing rule was defined |
| Output boundary | One dashed outer rectangle | Protected logo bounds were not communicated |
| Margin cells | Four dark filled squares | Visually heavy and disconnected from the measurement source |
| Reference proof | None | Viewers could not tell why the margin had its size |
| Layer meaning | Generic Outer group | Did not document a reusable clear-space rule |

## Implemented Safer model

- **Logo Element** is the primary source mode. Safer ranks nested vector layers and keeps the full selection as a fallback.
- **Width or Height** determines which element dimension defines X.
- **0.5× to 4×** controls the clear-space multiplier with slider, typed input, and stepper controls.
- **Percentage** remains a secondary fallback based on the shorter side of the selected logo.
- The generated output always uses a dashed outer boundary, four extended logo-edge guides, and subtle corner areas. Logo Element mode repeats the reference artwork; Percentage mode labels every corner with the selected percentage.
- Diagram layers are intentionally permanent, keeping the UI focused on defining the spacing rule instead of hiding parts of its explanation.
- Existing Outer settings migrate to Safer percentage mode so previous files retain their established margin and stroke behavior.
