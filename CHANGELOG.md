# Changes

## 1.1.0 (2026-12-29)

- Thicker, brighter, smoother chalk, using every touch position the screen reports.
- A tap leaves a dot.
- The chalks are one rainbow-shaded strip on a single line, with a new green chalk.
- A rub-out eraser, a separate Clear button and 8 steps of undo.
- Clear (one tap, no confirmation) and each eraser swipe take off 60% of what is there, so a ghost stays until the fourth go.
- New settings: `wipe_strength`, `board_color`, `chalk_colors` and `chalk_thickness`.
- Stamps: 14 shapes in a drawer on the tray. Tap to stamp, drag to size; plain chalk comes back after 30 seconds. New settings: `show_stamps`, `stamps` and `stamp_timeout`.
- A second finger draws its own line. Two fingers placed together still pinch-zoom.
- Bigger buttons in a chalk tray, with the chosen colour obvious. New `toolbar` option.
- The chalks are one rainbow-shaded strip that narrows to keep the tray on one line, and there is a new green chalk.
- Settings can be edited in the card editor. `height` also takes a plain number; a bad value is reported as a configuration error, and changes apply without reloading. Changing `id` no longer overwrites the other board.
- Resizing or rotating no longer distorts or shrinks the drawing for good.
- Only the chalk is stored, so saved boards are much smaller. Existing drawings still load. A full or blocked browser storage is reported, and a save that cannot be read is kept rather than written over.
- Fixed: the board could stick after changing view with a finger down; a line drawn during a save could be lost; notes are now also saved when the page is hidden; only the left mouse button draws; Undo and Clear end lines still being drawn; loading the file twice no longer raises an error.
- Fixed: a crafted `height` value could run script.
- Tests, a configuration guide, an example view and an FAQ.

Earlier releases: see the [release notes](https://github.com/tekbren/lovelace-chalkboard-card/releases).
