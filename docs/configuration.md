# Configuration and use

## Configuration

| Option | Default | Description |
|---|---|---|
| `id` | `default` | Storage key suffix, only needed if you add more than one chalkboard card to the same dashboard and want them to persist separately |
| `height` | `360px` | Card height (CSS value) |

## Using it

- **Draw**: one finger/stylus/mouse.
- **Pinch-zoom / pan**: two fingers. The board zooms where your fingers are and follows them. Tap ⤢ (shown while zoomed) to return.
- **Erase**: smudges the board rather than fully clearing it — click it
  again for a cleaner pass. This is deliberate, not a bug.
- **Undo**: takes back the last stroke or erase.
- Notes save automatically a few seconds after you stop drawing. If the card's size changes, the drawing keeps its proportions.

## Notes

- Canvas resolution is set from the device's actual pixel density
  (`devicePixelRatio`), so strokes stay crisp rather than blurry regardless
  of the card's on-screen size.
- Persistence is per-browser (`localStorage`), not synced through Home
  Assistant — if you view the same dashboard from a different device, you
  won't see the same board. Fine for a single fixed kiosk; would need a
  different design for multiple synced displays.
- No configuration options beyond size/storage key, no build step, no
  dependencies by design.
