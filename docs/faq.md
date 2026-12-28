# FAQ and troubleshooting

**Do I have to restart Home Assistant?** No. Reload the dashboard after downloading or updating.

**"Custom element doesn't exist".** Check the resource is listed under Settings > Dashboards > Resources, then reload without the browser cache.

**There is still faint chalk after Clear or rubbing out.** That is intended: each Clear tap or eraser swipe takes off 60% of what is there, so the board is completely clean after four. Undo puts a step back. To wipe clean in one go, set **Wipe strength** (`wipe_strength`) to 100.

**My stamp went back to chalk.** That is intended, so the next person gets plain chalk. It happens 30 seconds after the last stamp; set **Stamp time limit** (`stamp_timeout`) for longer, up to five minutes.

**Why are my notes missing on another device?** Drawings are kept in each browser, not in Home Assistant.

**"Notes are not being saved".** The browser's storage for your Home Assistant address is full or blocked (private browsing, or a setting that blocks site data). Clear a board you no longer need (tap until no ghost is left), or allow site data.

**"The saved drawing could not be read".** Reload the dashboard first; the save has not been touched. If the message comes back, tap Clear to start a new board.

**Notes disappeared.** Clearing the browser's data, or a kiosk that starts with a fresh profile, removes them.

**Can two boards be separate?** Yes, give each card its own `id`.

**The page scrolls while I draw.** Please report your device and browser.

**Reporting a problem:** open an [issue](https://github.com/tekbren/lovelace-chalkboard-card/issues) with your Home Assistant version, device and browser.
