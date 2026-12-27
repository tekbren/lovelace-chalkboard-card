# Configuration and use

## Configuration

| Option | Default | Description |
|---|---|---|
| `id` | `default` | Storage key suffix, only needed if you add more than one chalkboard card to the same dashboard and want them to persist separately |
| `height` | `360px` | Card height (CSS value) |
| `toolbar` | `top` | Where the chalk tray sits: `top` or `bottom` |

## Using it

- **Draw**: finger, stylus or mouse. A tap leaves a dot. Several fingers each draw their own line.
- **Pinch-zoom / pan**: put two fingers down together. The board zooms where your fingers are and follows them. Tap ⤢ (shown while zoomed) to return. A finger that arrives after you have started writing draws instead.
- **Eraser**: tap the eraser, then rub. Tap it again, or a chalk colour, to write.
- **Clear**: wipes the whole board. It asks "Sure?" first.
- **Undo**: up to 8 steps. Lines drawn at the same time come off together.
- Notes save automatically a few seconds after you stop drawing. If the card's size changes, the drawing keeps its proportions.

## Notes

- Canvas resolution is set from the device's actual pixel density
  (`devicePixelRatio`), so strokes stay crisp rather than blurry regardless
  of the card's on-screen size.
- Persistence is per-browser (`localStorage`), not synced through Home
  Assistant — if you view the same dashboard from a different device, you
  won't see the same board. Fine for a single fixed kiosk; would need a
  different design for multiple synced displays.
- No build step, no
  dependencies by design.
