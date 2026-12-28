# Configuration and use

## Configuration

Every option can be set in the dashboard's card editor or in YAML.

| Option | Default | Description |
|---|---|---|
| `id` | `default` | Board name. Cards with different names keep separate drawings; needed only if you have more than one. Changing it shows that board and leaves the old one saved |
| `height` | `360px` | Card height: a number of pixels (`456`) or a CSS height (`456px`, `60vh`) |
| `toolbar` | `top` | Where the chalk tray sits: `top` or `bottom` |

| `board_color` | `green` | `green`, `black`, `blue`, `grey`, or your own as `"#rrggbb"` |
| `chalk_colors` | all eight | Which chalks are in the tray, in this order: `white`, `pink`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, or your own as `"#rrggbb"`. Up to 12 |
| `chalk_thickness` | `normal` | `thin`, `normal`, `thick` or `extra_thick` |
| `wipe_strength` | `60` | How much of the chalk one Clear or eraser swipe takes off, from `20` to `100` per cent |
| `show_stamps` | `true` | `false` hides the stamp button |
| `stamps` | all 14 | Which shapes the drawer offers, in this order: `heart`, `star`, `circle`, `square`, `triangle`, `smiley`, `flower`, `moon`, `sun`, `cloud`, `house`, `arrow`, `lightning`, `paw_print`. `[]` hides the button |
| `stamp_timeout` | `30` | Seconds after the last stamp before plain chalk comes back, from `5` to `300` |

A value the card cannot use is reported as a configuration error. In YAML, put quotes around a `#rrggbb` colour, or it is read as a comment.

```yaml
type: custom:chalkboard-card
board_color: black
chalk_colors: [white, yellow, "#7cfc00"]
chalk_thickness: thick
wipe_strength: 100
```

### Wipe strength

Each go takes the same share of what is left. Very faint leftovers are removed, so the board does end up clean.

| `wipe_strength` | Goes until a line has gone |
|---|---|
| `20` | 15 |
| `30` | 10 |
| `50` | 5 |
| `60` (default) | 4 |
| `70` or `80` | 3 |
| `90` | 2 |
| `100` | 1 |

## Using it

- **Draw**: finger, stylus or left mouse button. A tap leaves a dot. Several fingers each draw their own line.
- **Stamps**: the tray button with the stick of chalk opens a drawer of shapes. Tap one, then tap the board to stamp it, or drag out from where its middle should be to choose the size. Stamps take the chosen colour and thickness, and Clear, the eraser and Undo treat them like any chalk. The button shows the shape in use. Plain chalk comes back 30 seconds after the last stamp (or choice of shape or colour), when you pick the eraser or the stick of chalk in the drawer, and after a reload. Tap outside the drawer to close it.
- **Pinch-zoom / pan**: put two fingers down together. The board zooms where your fingers are and follows them. Tap ⤢ (shown while zoomed) to return. A finger that arrives after you have started writing draws instead.
- **Eraser**: tap the eraser, then rub. One swipe (finger down to finger up) wipes once, however much you scrub within it. At the default strength a line goes 100%, 40%, 16%, 6%, and is gone on the fourth swipe. Tap the eraser again, or a chalk colour, to write.
- **Clear**: wipes the whole board once, by the same amount, on one tap with no confirmation. At the default strength a ghost stays, like on a real board, until the fourth tap.
- **Undo**: up to 8 steps. Each Clear, eraser swipe or stamp is one step. Lines drawn, or swipes made, at the same time come off together.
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
