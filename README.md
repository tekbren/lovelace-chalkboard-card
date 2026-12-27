# Lovelace Chalkboard Card

> **Beta.** Used on one touch kiosk so far. Interfaces and behavior may still change before a stable 1.0.

A freeform notes card for Home Assistant dashboards, styled as an actual
chalkboard rather than a plain drawing canvas — textured slate background,
grainy chalk-style strokes, and an eraser that smudges instead of resetting
to pristine, the same way a real chalkboard eraser never fully cleans in
one pass.

![Chalkboard card on a Home Assistant kiosk dashboard, showing coloured chalk notes, the chalk-colour swatches and the dust-board eraser](screenshot.png)

This is built for casual notes, not permanent artwork. There is
deliberately no save/export/history (one level of undo only) — it's meant to be written over,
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

Options and behaviour: [docs/configuration.md](docs/configuration.md). Example view: [examples/dashboard.yaml](examples/dashboard.yaml).

## Help

[FAQ and troubleshooting](docs/faq.md) · [Changes](CHANGELOG.md) · [Report a problem](https://github.com/tekbren/lovelace-chalkboard-card/issues)

## Tests

`node --test test/*.test.mjs` (needs Chrome or Chromium).

## License

MIT
