# Configuration and use

## Configuration

Every option can be set in the dashboard's card editor or in YAML.

| Option | Default | Description |
|---|---|---|
| `id` | `default` | Board name. Cards with different names keep separate drawings; needed only if you have more than one. Changing it shows that board and leaves the old one saved |
| `height` | `360px` | Card height: a number of pixels (`456`) or a CSS height (`456px`, `60vh`) |
| `toolbar` | `top` | Where the chalk tray sits: `top` or `bottom` |

A value the card cannot use is reported as a configuration error.

## Using it

- **Draw**: finger, stylus or left mouse button. A tap leaves a dot. Several fingers each draw their own line.
- **Pinch-zoom / pan**: put two fingers down together. The board zooms where your fingers are and follows them. Tap ⤢ (shown while zoomed) to return. A finger that arrives after you have started writing draws instead.
- **Eraser**: tap the eraser, then rub. Tap it again, or a chalk colour, to write.
- **Clear**: wipes the whole board. It asks "Sure?" first, and can be undone.
- **Undo**: up to 8 steps. Lines drawn at the same time come off together.
- Notes save automatically a few seconds after you stop drawing, and when the page is hidden or closed.
- If the board gets smaller (rotating the screen, a narrower window), the whole drawing is shown smaller, with its shape kept; it returns to full size when there is room again. A drawing is never enlarged, and is anchored top left. Below a quarter size, or sooner on a very large board, part of it is off the board until there is more room.

## Notes

- Canvas resolution is set from the device's actual pixel density
  (`devicePixelRatio`), so strokes stay crisp rather than blurry regardless
  of the card's on-screen size.
- Only the chalk is stored, not the slate. Drawings saved by earlier versions are converted when loaded.
- If the browser's storage is full or blocked, the card says so once. The board still works, but new notes are not kept.
- If a saved drawing cannot be read, the card says so and leaves the save alone. The board still works; tap Clear to replace the save and start saving again.
- Persistence is per-browser (`localStorage`), not synced through Home
  Assistant — if you view the same dashboard from a different device, you
  won't see the same board. Fine for a single fixed kiosk; would need a
  different design for multiple synced displays.
- No build step, no dependencies by design.
