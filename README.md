# Lovelace Chalkboard Card

<img src="images/icon.png" alt="" width="96">

> **Beta.** Used on one touch kiosk so far. Interfaces and behavior may still change before a stable 1.0.

A freeform notes card for Home Assistant dashboards, styled as an actual
chalkboard rather than a plain drawing canvas — textured slate background,
solid grainy chalk strokes, a rub-out eraser and a Clear button that fade the
chalk like a real board, a tray of big chalk buttons, a drawer of 14 stamps, and
several fingers drawing at once. Board and chalk colours, thickness, wipe strength
and stamps can be set in the card editor.

![Chalkboard card with its stamp drawer open below a tray of chalk colours, stamp, eraser, undo and clear buttons, over chalk writing and stamped shapes](screenshot.png)

This is built for casual notes, not permanent artwork. There is
deliberately no save/export/history (a few steps of undo only) — it's meant to be written over,
not preserved. It quietly persists to this browser's own `localStorage` so
it survives reloads and reboots on this specific device, and nothing more.

## Install

<!-- ha-marketplace:exclude-start -->
[![Open in Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=tekbren&repository=lovelace-chalkboard-card&category=plugin)

In **Settings > Marketplace** (HACS on older versions), add `https://github.com/tekbren/lovelace-chalkboard-card` as a custom repository of type **Dashboard**, then download it.

**By hand:** copy `chalkboard-card.js` to `config/www/` and add `/local/chalkboard-card.js` (JavaScript module) under Settings > Dashboards > Resources.
<!-- ha-marketplace:exclude-end -->

Add it to a view:

```yaml
type: custom:chalkboard-card
id: kitchen
height: 456px
```

Or add it with **Add card**: search for "Chalkboard Card" and fill in the form.

Options and behaviour: [docs/configuration.md](docs/configuration.md). Example view: [examples/dashboard.yaml](examples/dashboard.yaml).

## Help

[FAQ and troubleshooting](docs/faq.md) · [Changes](CHANGELOG.md) · [Report a problem](https://github.com/tekbren/lovelace-chalkboard-card/issues)

## Tests

`node --test test/*.test.mjs` (needs Node 22 or newer, and Chrome or Chromium).

## License

MIT
