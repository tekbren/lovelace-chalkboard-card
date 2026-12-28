// Lovelace Chalkboard Card
//
// A freeform notes card styled as a real chalkboard: dark textured
// background, grainy chalk strokes, a rub-out eraser, a chalk tray with big
// buttons, several fingers drawing at once, and pinch-to-zoom/pan. Single
// dependency-free JS file, no build step.
//
// This is deliberately for casual notes, not permanent artwork: there is no
// save/export/history (just a few steps of undo). It auto-persists to this
// browser's own localStorage (per-card-id) so it survives reloads/reboots on
// this device, and nothing more.
(function () {
  "use strict";

  const VERSION = "1.0.0";
  // Muted/pastel tones so they read as real chalk dust on the slate.
  const CHALK_COLORS = {
    white: "#fafaf5",
    yellow: "#ffe85c",
    pink: "#ff9fc0",
    red: "#ff7b72",
    purple: "#d5a8f5",
    blue: "#8cc8f5",
    orange: "#ffb466",
  };
  const MAX_COLORS = 12; // more than this no longer fits a tray
  // slate at the middle of the board and at its edges
  const BOARD_COLORS = {
    green: ["#1f3a2b", "#132318"],
    black: ["#262626", "#161616"],
    blue: ["#24384f", "#152233"],
    grey: ["#45494e", "#2b2e31"],
  };
  const FRAME_FILL = "#14251b"; // behind a green slate
  const CHALK_WIDTHS = { thin: 3, normal: 4.6, thick: 7, extra_thick: 10 }; // board px
  const DEFAULT_WIPE = 60; // percent of the chalk that a Clear or an eraser swipe takes off
  const MIN_WIPE = 20; // below this it takes more than 15 goes to clean the board
  const WIPE_FLOOR = 10; // opacity (of 255) under which chalk left over is just dirt, and goes
  // Old-school chalkboard eraser: felt pad under a wooden block, with a
  // little chalk dust on the felt. Inline SVG so it stays dependency-free.
  const ERASER_ICON =
    '<svg class="eraser-icon" viewBox="0 0 24 16" aria-hidden="true">' +
    '<rect x="1.5" y="8" width="21" height="6.5" rx="1.2" fill="#40454f"/>' +
    '<rect x="1.5" y="12.5" width="21" height="2" rx="1" fill="#2c3038"/>' +
    '<rect x="3.5" y="2.5" width="17" height="6" rx="1.6" fill="#c98a4b"/>' +
    '<rect x="3.5" y="2.5" width="17" height="2.2" rx="1.4" fill="#dda76a"/>' +
    '<circle cx="6" cy="13.2" r="0.7" fill="#f5f5f0" opacity="0.8"/>' +
    '<circle cx="12" cy="13.6" r="0.6" fill="#f5f5f0" opacity="0.7"/>' +
    '<circle cx="17.5" cy="13.1" r="0.7" fill="#f5f5f0" opacity="0.75"/>' +
    '</svg>';
  const MAX_ZOOM = 3;
  const MIN_ZOOM = 1;
  const SAVE_DEBOUNCE_MS = 3000; // encoding the board is the costliest thing here
  const PINCH_GRACE_MS = 300; // two fingers landing this close together pinch; later they each draw
  const PINCH_SLOP = 12; // board px the first finger may have moved and still start a pinch
  const MOVE_SLOP = 2; // less than this is a tap, which leaves a dot
  const ERASER_RADIUS = 22; // board px
  const UNDO_STEPS = 8;
  const DEFAULT_HEIGHT = "360px";
  const RESIZE_SETTLE_MS = 150; // a sidebar sliding open resizes the board many times
  const MIN_FIT = 0.25; // a drawing from a bigger board is never shown smaller than this
  const MAX_AREA = 4000 * 4096; // canvas pixels that shrinking to fit may ask for; under 4096 squared, with room for rounding
  const NOTE_MS = 8000;
  const DOCS_URL = "https://github.com/tekbren/lovelace-chalkboard-card";

  // A number (or a bare number typed into the editor) means pixels.
  function cssHeight(value) {
    if (value === undefined || value === null || value === "") return DEFAULT_HEIGHT;
    let css = typeof value === "number" ? value + "px" : value;
    if (typeof css === "string") {
      css = css.trim();
      if (/^\d+(\.\d+)?$/.test(css)) css += "px";
      if (CSS.supports("height", css)) return css;
    }
    throw new Error("Chalkboard Card: height must be a number of pixels or a CSS height, such as 456px");
  }

  const own = (table, name) => Object.prototype.hasOwnProperty.call(table, name);
  const unset = (value) => value === undefined || value === null || value === "";

  // "#abc" or "#aabbcc", given back as six digits; null for anything else
  function hexColor(value) {
    const found = typeof value === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
    if (!found) return null;
    const digits = found[1].toLowerCase();
    return "#" + (digits.length === 3 ? digits.replace(/./g, "$&$&") : digits);
  }

  function chalkColors(value) {
    const list = unset(value) ? [] : value;
    const bad = () => new Error("Chalkboard Card: chalk_colors must be a list of up to " + MAX_COLORS + " names (" +
      Object.keys(CHALK_COLORS).join(", ") + ") or colours written as #rrggbb");
    if (!Array.isArray(list) || list.length > MAX_COLORS) throw bad();
    const picked = list.map((entry) => {
      const name = typeof entry === "string" ? entry.trim().toLowerCase() : "";
      const color = own(CHALK_COLORS, name) ? CHALK_COLORS[name] : hexColor(entry);
      if (!color) throw bad();
      return { color, label: own(CHALK_COLORS, name) ? name : color };
    });
    const all = picked.length ? picked : Object.entries(CHALK_COLORS).map(([label, color]) => ({ color, label }));
    return all.filter((c, i) => all.findIndex((other) => other.color === c.color) === i);
  }

  // [middle, edge]
  function boardColors(value) {
    if (unset(value)) return BOARD_COLORS.green;
    const name = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (own(BOARD_COLORS, name)) return BOARD_COLORS[name];
    const middle = hexColor(value);
    if (!middle) throw new Error("Chalkboard Card: board_color must be " + Object.keys(BOARD_COLORS).join(", ") + " or a colour written as #rrggbb");
    const edge = "#" + [1, 3, 5].map((i) => Math.round(parseInt(middle.slice(i, i + 2), 16) * 0.62).toString(16).padStart(2, "0")).join("");
    return [middle, edge];
  }

  function chalkWidth(value) {
    if (unset(value)) return CHALK_WIDTHS.normal;
    if (typeof value === "string" && own(CHALK_WIDTHS, value)) return CHALK_WIDTHS[value];
    throw new Error("Chalkboard Card: chalk_thickness must be " + Object.keys(CHALK_WIDTHS).join(", "));
  }

  // What is left of each opacity after one wipe: the same share of whatever is there.
  function wipeTable(value) {
    const percent = unset(value) ? DEFAULT_WIPE : Number(value);
    if ((!unset(value) && typeof value !== "number" && typeof value !== "string") || !(percent >= MIN_WIPE && percent <= 100)) {
      throw new Error("Chalkboard Card: wipe_strength must be a number from " + MIN_WIPE + " to 100");
    }
    return Uint8Array.from({ length: 256 }, (_, alpha) => {
      const left = (alpha * (100 - percent)) / 100;
      return left < WIPE_FLOOR ? 0 : Math.round(left);
    });
  }

  // Boards saved by earlier versions have the slate painted into the image. Keep only
  // what is brighter than any slate, so the notes sit on the ink layer like new ones.
  const SLATE_TOP = [31, 58, 43]; // the lightest slate colour
  const SLATE_MID = [25, 46, 34];
  const SLATE_NOISE = 16; // speckle never gets further than this above SLATE_TOP
  function excessOverSlate(d, i) {
    return Math.max(d[i] - SLATE_TOP[0], d[i + 1] - SLATE_TOP[1], d[i + 2] - SLATE_TOP[2]);
  }
  function inkFromSaved(img) {
    const sheet = document.createElement("canvas");
    sheet.width = img.width;
    sheet.height = img.height;
    const ctx = sheet.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const image = ctx.getImageData(0, 0, sheet.width, sheet.height);
    const d = image.data;
    // an old save is solid all over; an ink-only one has bare places
    for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return sheet;
    for (let i = 0; i < d.length; i += 4) {
      const alpha = Math.min(1, Math.max(0, (excessOverSlate(d, i) - SLATE_NOISE) / 54));
      if (alpha > 0 && alpha < 1) {
        for (let c = 0; c < 3; c++) d[i + c] = SLATE_MID[c] + (d[i + c] - SLATE_MID[c]) / alpha;
      }
      d[i + 3] = Math.round(d[i + 3] * alpha);
    }
    ctx.putImageData(image, 0, 0);
    return sheet;
  }

  class ChalkboardCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._color = CHALK_COLORS.white;
      this._erasing = false;
      this._zoom = 1;
      this._panX = 0;
      this._panY = 0;
      this._pointers = new Map(); // every finger on the board
      this._strokes = new Map(); // the ones that are drawing
      this._pinch = null;
      this._saveTimer = null;
      this._fitTimer = null;
      this._dirty = false;
      this._revision = 0; // counts changes, so a late save can tell it is out of date
      this._loading = false;
      this._keepSave = false; // the save could not be read, so do not write over it
      this._warned = new Set();
      this._boardNumber = 0; // counts loads, so a late image cannot land on another board
      this._undoStack = [];
      this._spare = [];
      this._onHide = () => this._saveNow();
      this._onVisibility = () => { if (document.visibilityState === "hidden") this._saveNow(); };
    }

    // Home Assistant calls this again whenever the card's settings change.
    setConfig(config) {
      const next = config || {};
      const height = cssHeight(next.height);
      const toolbar = next.toolbar || "top";
      if (toolbar !== "top" && toolbar !== "bottom") throw new Error('Chalkboard Card: toolbar must be "top" or "bottom"');
      const id = next.id === undefined || next.id === null ? "" : next.id;
      if (typeof id !== "string" && typeof id !== "number") throw new Error("Chalkboard Card: id must be text");
      const key = "chalkboard-card:" + (id === "" ? "default" : id);
      const colors = chalkColors(next.chalk_colors);
      const board = boardColors(next.board_color);
      const width = chalkWidth(next.chalk_thickness);
      const faded = wipeTable(next.wipe_strength);

      this._config = next;
      this._height = height;
      this._chalkWidth = width;
      this._faded = faded;
      this._render();
      const frame = this.shadowRoot.querySelector(".frame");
      frame.style.height = height;
      frame.classList.toggle("bottom", toolbar === "bottom");
      this._showChalks(colors);
      this._paintBoard(board);
      if (key !== this._storageKey) this._switchBoard(key);
    }

    // Required by Lovelace even though this card doesn't use entity state.
    set hass(hass) {
      this._hass = hass;
    }

    // Masonry view units of 50 px.
    getCardSize() {
      const px = /^([\d.]+)px$/.exec(this._height || DEFAULT_HEIGHT);
      return Math.ceil(parseFloat(px ? px[1] : DEFAULT_HEIGHT) / 50);
    }

    static getConfigForm() {
      const labels = {
        id: "Board name", height: "Height", toolbar: "Chalk tray", board_color: "Board colour",
        chalk_colors: "Chalk colours", chalk_thickness: "Chalk thickness", wipe_strength: "Wipe strength",
      };
      const options = (names) => names.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1).replace("_", " ") }));
      const helpers = {
        id: "Cards with different names keep separate drawings. Leave empty for the default board.",
        height: "Pixels or any CSS height. Default: " + DEFAULT_HEIGHT + ".",
        board_color: "Default: green. Or type your own as #rrggbb.",
        chalk_colors: "Leave empty for all seven. You can also type your own as #rrggbb.",
        chalk_thickness: "Default: normal.",
        wipe_strength: "How much one Clear or eraser swipe takes off. 60 cleans the board in four goes, 100 in one.",
      };
      return {
        schema: [
          { name: "id", selector: { text: {} } },
          { name: "height", selector: { text: {} } },
          {
            name: "toolbar",
            default: "top",
            selector: { select: { mode: "dropdown", options: options(["top", "bottom"]) } },
          },
          { name: "board_color", selector: { select: { custom_value: true, options: options(Object.keys(BOARD_COLORS)) } } },
          { name: "chalk_colors", selector: { select: { multiple: true, custom_value: true, reorder: true, options: options(Object.keys(CHALK_COLORS)) } } },
          { name: "chalk_thickness", selector: { select: { mode: "dropdown", options: options(Object.keys(CHALK_WIDTHS)) } } },
          {
            name: "wipe_strength",
            default: DEFAULT_WIPE,
            selector: { number: { min: MIN_WIPE, max: 100, step: 5, mode: "slider", unit_of_measurement: "%" } },
          },
        ],
        computeLabel: (schema) => labels[schema.name],
        computeHelper: (schema) => helpers[schema.name],
      };
    }

    connectedCallback() {
      window.addEventListener("pagehide", this._onHide);
      document.addEventListener("visibilitychange", this._onVisibility);
      // fires once straight away, and again when a hidden card is first shown: no polling
      this._observer = this._observer || new ResizeObserver(() => this._onResize());
      if (this.shadowRoot.querySelector(".wrap")) this._observer.observe(this.shadowRoot.querySelector(".wrap"));
    }

    disconnectedCallback() {
      window.removeEventListener("pagehide", this._onHide);
      document.removeEventListener("visibilitychange", this._onVisibility);
      this._observer.disconnect();
      clearTimeout(this._fitTimer);
      this._dropPointers(); // their "up" events will never arrive
      this._saveNow();
    }

    _dropPointers() {
      this._pointers.clear();
      this._strokes.clear();
      this._pinch = null;
    }

    _render() {
      if (this.shadowRoot.firstChild) return;
      // nothing from the config goes into this markup
      this.shadowRoot.innerHTML = `
        <style>
          ha-card { overflow: hidden; }
          .frame {
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
            width: 100%;
            border: 7px solid;
            border-image: repeating-linear-gradient(
              95deg,
              #dfc59a 0px, #d2a978 5px,
              #e8d3a8 5px, #e8d3a8 10px,
              #cfa672 10px, #cfa672 12px
            ) 7;
            border-radius: 3px;
          }
          .frame.bottom { flex-direction: column-reverse; }
          .wrap { position: relative; flex: 1; min-height: 80px; overflow: hidden; touch-action: none; }
          .board { position: absolute; top: 0; left: 0; width: 100%; height: 100%; transform-origin: 0 0; }
          canvas { position: absolute; top: 0; left: 0; }
          .slate { width: 100%; height: 100%; }
          .ink { cursor: crosshair; }
          .note {
            position: absolute; left: 8px; right: 8px; bottom: 8px; z-index: 2;
            padding: 8px 10px; border-radius: 8px;
            background: #b3261e; color: #fff; font-size: 14px; pointer-events: none;
          }
          .note[hidden] { display: none; }
          .tray {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 4px;
            padding: 4px 6px;
            background: linear-gradient(#a97c4f, #8a6039);
            touch-action: manipulation;
          }
          .chalks, .tools { display: flex; align-items: center; gap: 4px; }
          .chalks { flex-wrap: wrap; }
          button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
          .swatch {
            width: 36px; height: 36px; padding: 0;
            border-radius: 50%;
            border: 3px solid rgba(0,0,0,.35);
            transform: scale(.82);
          }
          .swatch.active { border-color: #111; box-shadow: 0 0 0 3px #fff; transform: scale(1); }
          .btn {
            min-width: 48px; height: 40px;
            background: #2b2118;
            color: #f4eee4;
            border: 2px solid transparent;
            border-radius: 9px;
            font-size: 14px;
            font-weight: 600;
            padding: 0 8px;
          }
          .btn.active { background: #fff; color: #111; }
          .btn:disabled { opacity: 0.4; }
          .btn[hidden] { display: none; }
          .reset { position: absolute; top: 8px; right: 8px; z-index: 2; font-size: 20px; }
          .eraser-icon { width: 26px; height: 18px; vertical-align: middle; }
        </style>
        <ha-card>
          <div class="frame">
            <div class="tray">
              <div class="chalks">
              </div>
              <div class="tools">
                <button class="btn rub" title="Eraser" aria-label="Eraser" aria-pressed="false">${ERASER_ICON}</button>
                <button class="btn undo" title="Undo" aria-label="Undo" disabled>↩</button>
                <button class="btn clear">Clear</button>
              </div>
            </div>
            <div class="wrap">
              <div class="board">
                <canvas class="slate"></canvas>
                <canvas class="ink"></canvas>
              </div>
              <button class="btn reset" hidden title="Reset view">⤢</button>
              <div class="note" role="status" hidden></div>
            </div>
          </div>
        </ha-card>
      `;
      this._bind();
    }

    _bind() {
      const $ = (selector) => this.shadowRoot.querySelector(selector);
      this._wrap = $(".wrap");
      this._board = $(".board");
      this._slate = $(".slate");
      this._canvas = $(".ink");
      // read back by Clear and the eraser, so it is kept where reading is quick
      this._ctx = this._canvas.getContext("2d", { willReadFrequently: true });
      this._ready = false; // until the board has a size

      this._canvas.addEventListener("pointerdown", (e) => this._onPointerDown(e));
      this._canvas.addEventListener("pointermove", (e) => this._onPointerMove(e));
      this._canvas.addEventListener("pointerup", (e) => this._onPointerUp(e));
      this._canvas.addEventListener("pointercancel", (e) => this._onPointerUp(e));
      this._canvas.addEventListener("lostpointercapture", (e) => this._onPointerUp(e));

      $(".rub").addEventListener("click", () => this._setErasing(!this._erasing));
      $(".clear").addEventListener("click", () => this._clear());
      $(".undo").addEventListener("click", () => this._undo());
      $(".reset").addEventListener("click", () => this._resetView());
      if (this.isConnected && this._observer) this._observer.observe(this._wrap);
    }

    // One button per chalk. Built with the DOM, so nothing from the config is read as markup.
    _showChalks(colors) {
      if (!colors.some((c) => c.color === this._color)) this._color = colors[0].color;
      const buttons = colors.map(({ color, label }) => {
        const button = document.createElement("button");
        button.className = "swatch";
        button.classList.toggle("active", color === this._color);
        button.dataset.color = color;
        button.style.background = color;
        button.setAttribute("aria-label", "Chalk colour " + label);
        button.addEventListener("click", () => {
          this._color = color;
          this._setErasing(false);
          this.shadowRoot.querySelectorAll(".swatch").forEach((b) => b.classList.toggle("active", b === button));
        });
        return button;
      });
      this.shadowRoot.querySelector(".chalks").replaceChildren(...buttons);
    }

    _paintBoard(colors) {
      if (this._boardColors && this._boardColors.join() === colors.join()) return;
      this._boardColors = colors;
      this.shadowRoot.querySelector(".frame").style.backgroundColor = colors === BOARD_COLORS.green ? FRAME_FILL : colors[1];
      if (this._ready) this._buildTexture(this._slate.width, this._slate.height);
    }

    _onResize() {
      clearTimeout(this._fitTimer);
      if (!this._ready) this._fit();
      else this._fitTimer = setTimeout(() => this._fit(), RESIZE_SETTLE_MS);
    }

    // The board's size in screen pixels, or null while it is not on screen.
    _viewSize() {
      const w = this._wrap.clientWidth;
      const h = this._wrap.clientHeight;
      if (w < 10 || h < 10) return null;
      const dpr = window.devicePixelRatio || 1;
      return { w: Math.round(w * dpr), h: Math.round(h * dpr), dpr };
    }

    // How far right and down the drawing reaches, in canvas pixels.
    _inkExtent() {
      const { width, height } = this._canvas;
      const d = this._ctx.getImageData(0, 0, width, height).data;
      let w = 0;
      let h = 0;
      for (let y = 0; y < height; y++) {
        for (let x = width - 1; x >= 0; x--) {
          if (d[(y * width + x) * 4 + 3]) {
            if (x >= w) w = x + 1;
            h = y + 1;
            break;
          }
        }
      }
      return { w, h };
    }

    // Match the canvases to the board. The ink is only ever copied pixel for pixel; a
    // drawing too big for the board is shown smaller, so resizing never wears it out.
    _fit() {
      const view = this._viewSize();
      if (!view) return;
      if (this._pointers.size) { this._fitLater = true; return; } // not under a finger
      this._fitLater = false;
      const first = !this._ready;
      this._ready = true;

      if (this._slate.width !== view.w || this._slate.height !== view.h) this._buildTexture(view.w, view.h);

      // reading the pixels is slow, so only when the board has become smaller than the sheet
      const shrunk = !first && (view.w < this._canvas.width || view.h < this._canvas.height);
      const ink = shrunk ? this._inkExtent() : { w: 0, h: 0 };
      // the limits raise the scale rather than cut the sheet, so it always covers the board
      // (the sheet is at least view / k one way and may have to reach as far as the ink the other)
      const needed = Math.max(Math.sqrt((view.w * view.h) / MAX_AREA), (view.w * ink.h) / MAX_AREA, (view.h * ink.w) / MAX_AREA);
      const smallest = Math.max(MIN_FIT, Math.min(1, needed));
      const k = Math.max(smallest, Math.min(1, view.w / (ink.w || 1), view.h / (ink.h || 1)));
      const width = Math.max(ink.w, Math.round(view.w / k));
      const height = Math.max(ink.h, Math.round(view.h / k));
      if (first) {
        this._canvas.width = width;
        this._canvas.height = height;
      } else this._resizeInk(width, height);
      this._canvas.style.width = (width * k) / view.dpr + "px";
      this._canvas.style.height = (height * k) / view.dpr + "px";
      this._applyTransform();
      if (first) this._load();
    }

    _resizeInk(width, height) {
      if (this._canvas.width === width && this._canvas.height === height) return;
      const keep = document.createElement("canvas");
      keep.width = this._canvas.width;
      keep.height = this._canvas.height;
      keep.getContext("2d", { willReadFrequently: true }).drawImage(this._canvas, 0, 0);
      this._canvas.width = width;
      this._canvas.height = height;
      this._ctx.drawImage(keep, 0, 0);
    }

    // Another id means another drawing: finish with this one before loading it.
    _switchBoard(key) {
      this._dropPointers();
      this._saveNow(); // under the old key
      clearTimeout(this._saveTimer);
      this._storageKey = key;
      this._dirty = false;
      this._revision++;
      this._undoStack = [];
      this.shadowRoot.querySelector(".undo").disabled = true;
      if (!this._ready) return;
      this._ctx.clearRect(0, 0, this._canvas.width, this._canvas.height);
      this._resetView();
      this._fit();
      this._load();
    }

    _setErasing(on) {
      this._erasing = on;
      const btn = this.shadowRoot.querySelector(".rub");
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    }

    // One tap, no question: it only fades the board, and Undo brings it back.
    _clear() {
      if (!this._ready) return;
      this._strokes.clear(); // a line still being drawn stops here
      this._release(); // clearing is the go-ahead to replace a save that could not be read
      const image = this._ctx.getImageData(0, 0, this._canvas.width, this._canvas.height);
      const d = image.data;
      let inked = false;
      for (let i = 3; i < d.length; i += 4) {
        if (!d[i]) continue;
        inked = true;
        d[i] = this._faded[d[i]];
      }
      if (inked) {
        this._snapshotForUndo();
        this._ctx.putImageData(image, 0, 0);
      }
      this._changed();
      this._scheduleSave();
      this._refitIfBare(); // so new notes are written at full size
    }

    // A shrunk board with nothing left on it goes back to full size. Faint chalk counts as something.
    _refitIfBare() {
      const shrunk = this._canvas.width > this._slate.width || this._canvas.height > this._slate.height;
      if (shrunk && !this._inkExtent().w) this._fit();
    }

    // A few levels of undo. Copies are canvas-to-canvas, which stays on the GPU;
    // reading the pixels back (getImageData) was slow on small kiosk hardware.
    _snapshotForUndo() {
      let copy = this._spare.pop() || (this._undoStack.length >= UNDO_STEPS ? this._undoStack.shift() : null);
      if (!copy) copy = document.createElement("canvas");
      if (copy.width !== this._canvas.width || copy.height !== this._canvas.height) {
        copy.width = this._canvas.width;
        copy.height = this._canvas.height;
      }
      const c = copy.getContext("2d", { willReadFrequently: true });
      c.globalCompositeOperation = "copy";
      c.drawImage(this._canvas, 0, 0);
      this._undoStack.push(copy);
      this.shadowRoot.querySelector(".undo").disabled = false;
    }

    _undo() {
      const copy = this._undoStack.pop();
      if (!copy) return;
      this._strokes.clear(); // a line still being drawn stops here
      const resized = copy.width !== this._canvas.width || copy.height !== this._canvas.height; // since the copy
      this._resizeInk(Math.max(copy.width, this._canvas.width), Math.max(copy.height, this._canvas.height));
      this._ctx.globalCompositeOperation = "copy";
      this._ctx.drawImage(copy, 0, 0);
      this._ctx.globalCompositeOperation = "source-over";
      this._spare.push(copy);
      this.shadowRoot.querySelector(".undo").disabled = !this._undoStack.length;
      this._changed();
      this._scheduleSave();
      if (resized) this._fit();
    }

    // Procedural chalkboard texture (slate gradient + speckle), on its own layer
    // under the ink, so it is never saved with the notes.
    _buildTexture(width, height) {
      this._slate.width = width;
      this._slate.height = height;
      const tctx = this._slate.getContext("2d");
      const grad = tctx.createRadialGradient(
        width / 2, height / 2, 0,
        width / 2, height / 2, Math.max(width, height) / 1.3
      );
      grad.addColorStop(0, this._boardColors[0]);
      grad.addColorStop(1, this._boardColors[1]);
      tctx.fillStyle = grad;
      tctx.fillRect(0, 0, width, height);

      const speckleCount = Math.floor((width * height) / 900);
      for (let i = 0; i < speckleCount; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const r = Math.random() * 1.4;
        tctx.fillStyle = `rgba(255,255,255,${(Math.random() * 0.05).toFixed(3)})`;
        tctx.beginPath();
        tctx.arc(x, y, r, 0, Math.PI * 2);
        tctx.fill();
      }
    }

    _load() {
      const number = ++this._boardNumber;
      this._loading = false;
      this._release();
      let saved = null;
      try {
        saved = localStorage.getItem(this._storageKey);
      } catch (e) {
        this._warn("Notes cannot be saved: this browser blocks storage.", e);
      }
      if (!saved) return;
      this._loading = true; // drawing waits, so a save cannot overwrite what is still loading
      const img = new Image();
      // the board stays usable, and the save is left as it is in case it can be read later
      const unreadable = (error) => {
        this._loading = false;
        this._keepSave = true;
        this._warn("The saved drawing could not be read, so it is being kept. New notes are not saved until you tap Clear.", error, true);
      };
      img.onload = () => {
        if (number !== this._boardNumber) return;
        try {
          const ink = inkFromSaved(img);
          this._resizeInk(Math.max(ink.width, this._canvas.width), Math.max(ink.height, this._canvas.height));
          this._ctx.drawImage(ink, 0, 0);
        } catch (e) {
          return unreadable(e);
        }
        this._loading = false;
        this._fit();
      };
      img.onerror = (e) => { if (number === this._boardNumber) unreadable(e); };
      img.src = saved;
    }

    // Allow saving again, and take down the "could not be read" message. Any other
    // message is left to run its time.
    _release() {
      this._keepSave = false;
      if (!this._noteStays) return;
      this._noteStays = false;
      this.shadowRoot.querySelector(".note").hidden = true;
    }

    _changed() {
      this._revision++;
      this._dirty = true;
    }

    _scheduleSave() {
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => {
        // never encode in the middle of a stroke
        if (this._pointers.size) return this._scheduleSave();
        const revision = this._revision;
        this._canvas.toBlob((blob) => {
          if (!blob) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (revision === this._revision) this._store(reader.result);
          };
          reader.readAsDataURL(blob);
        }, "image/png");
      }, SAVE_DEBOUNCE_MS);
    }

    _saveNow() {
      if (!this._dirty || !this._ready) return;
      clearTimeout(this._saveTimer);
      this._store(this._canvas.toDataURL("image/png"));
    }

    _store(dataUrl) {
      if (this._keepSave) return;
      try {
        localStorage.setItem(this._storageKey, dataUrl);
        this._dirty = false;
      } catch (e) {
        this._warn("Notes are not being saved: browser storage is full or blocked.", e);
      }
    }

    // Said once per board: the notes stay on screen, but would not survive a reload.
    _warn(message, error, stays) {
      const said = this._storageKey + message;
      if (!stays && this._warned.has(said)) return;
      this._warned.add(said);
      console.warn("chalkboard-card: " + message, error);
      const note = this.shadowRoot.querySelector(".note");
      note.textContent = message;
      note.hidden = false;
      this._noteStays = !!stays;
      clearTimeout(this._noteTimer);
      if (!stays) this._noteTimer = setTimeout(() => (note.hidden = true), NOTE_MS);
    }

    _canvasPoint(e) {
      // getBoundingClientRect() already reflects the CSS pan/zoom transform:
      // pan is baked into rect.left/top and zoom scales rect.width/height. So
      // mapping the pointer through the rect alone handles both. Applying
      // _panX/_panY and _zoom a second time here (as this used to) double-counts
      // the transform and misplaces strokes once the board is zoomed in.
      const rect = this._canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * this._canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * this._canvas.height;
      return { x, y };
    }

    // Pointer position in the board's own CSS pixels, even when a parent scales the card.
    _boardPoint(x, y) {
      const rect = this._wrap.getBoundingClientRect();
      const k = rect.width / this._wrap.offsetWidth || 1;
      return { x: (x - rect.left) / k - this._wrap.clientLeft, y: (y - rect.top) / k - this._wrap.clientTop };
    }

    _onPointerDown(e) {
      if (e.button > 0 || this._loading || !this._ready) return; // right and middle buttons do not draw
      this._canvas.setPointerCapture(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pinch) return; // extra fingers during a pinch do nothing

      if (this._pointers.size === 2 && this._startsPinch()) {
        // a pinch must not leave a mark: take back what the first finger just drew
        const [first] = this._strokes.values();
        if (first.inked) this._undo();
        this._strokes.clear();
        const ids = Array.from(this._pointers.keys());
        const start = this._pinchState(ids);
        this._pinch = {
          ids,
          dist: start.dist,
          zoom: this._zoom,
          // the spot on the drawing that is under the fingers
          x: (start.mid.x - this._panX) / this._zoom,
          y: (start.mid.y - this._panY) / this._zoom,
        };
        return;
      }

      const p = this._canvasPoint(e);
      this._strokes.set(e.pointerId, {
        start: p, last: p, mid: p, inked: false, travel: 0,
        at: performance.now(), color: this._color, width: this._chalkWidth, erase: this._erasing,
      });
    }

    _startsPinch() {
      if (this._strokes.size !== 1) return false;
      const [s] = this._strokes.values();
      return performance.now() - s.at < PINCH_GRACE_MS && s.travel < PINCH_SLOP;
    }

    _pinchState(ids) {
      const [a, b] = ids.map((id) => this._pointers.get(id));
      return {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: this._boardPoint((a.x + b.x) / 2, (a.y + b.y) / 2),
      };
    }

    // canvas pixels per board pixel
    _unit() {
      return this._canvas.width / this._canvas.offsetWidth;
    }

    // One undo step for the marks made while any finger stays down.
    _beginInk(stroke) {
      if (!Array.from(this._strokes.values()).some((s) => s.inked)) this._snapshotForUndo();
      stroke.inked = true;
    }

    _onPointerMove(e) {
      if (!this._pointers.has(e.pointerId)) return;
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._pinch) {
        if (!this._pinch.ids.every((id) => this._pointers.has(id))) return;
        const now = this._pinchState(this._pinch.ids);
        const start = this._pinch;
        this._zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, start.zoom * (now.dist / start.dist)));
        // keep that spot under the fingers, so two fingers both zoom and move
        this._panX = now.mid.x - start.x * this._zoom;
        this._panY = now.mid.y - start.y * this._zoom;
        this._applyTransform();
        return;
      }

      const stroke = this._strokes.get(e.pointerId);
      if (!stroke) return;
      // a busy tablet bundles several finger positions into one event: use them all
      const bundled = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const each of bundled.length ? bundled : [e]) this._extend(stroke, this._canvasPoint(each));
    }

    // Curves run from midpoint to midpoint, so corners between samples come out round.
    _extend(stroke, p) {
      const unit = this._unit();
      const step = Math.hypot(p.x - stroke.last.x, p.y - stroke.last.y);
      if (!stroke.inked && Math.hypot(p.x - stroke.start.x, p.y - stroke.start.y) < MOVE_SLOP * unit) return;
      if (!step) return;
      stroke.travel += step / unit;
      if (!stroke.inked) this._beginInk(stroke);
      const mid = { x: (stroke.last.x + p.x) / 2, y: (stroke.last.y + p.y) / 2 };
      this._mark(stroke, stroke.mid, stroke.last, mid);
      stroke.mid = mid;
      stroke.last = p;
    }

    _onPointerUp(e) {
      if (!this._pointers.delete(e.pointerId)) return;
      const stroke = this._strokes.get(e.pointerId);
      if (stroke && e.type === "pointerup") {
        if (stroke.inked) this._mark(stroke, stroke.mid, stroke.last, stroke.last);
        else {
          this._beginInk(stroke);
          this._mark(stroke, stroke.start, stroke.start, stroke.start);
        }
      }
      if (stroke && stroke.inked) this._scheduleSave();
      this._strokes.delete(e.pointerId);
      if (!this._pointers.size) {
        this._pinch = null;
        if (this._fitLater) this._fit();
        else if (this._rubbed) this._refitIfBare();
        this._rubbed = false;
      }
    }

    _mark(stroke, from, control, to) {
      if (stroke.erase) this._rub(stroke, from, control, to);
      else this._drawChalk(stroke, from, control, to);
      this._changed();
    }

    _trace(from, control, to) {
      const ctx = this._ctx;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      // a zero-length path draws nothing, so a dot is given a hair of length
      if (from.x === to.x && from.y === to.y && control.x === to.x && control.y === to.y) ctx.lineTo(to.x + 0.01, to.y);
      else ctx.quadraticCurveTo(control.x, control.y, to.x, to.y);
    }

    // The eraser takes one wipe off whatever it passes over, once per swipe however often
    // it goes over the same spot. Canvas blending cannot subtract, so this works on pixels.
    _rub(stroke, from, control, to) {
      const { width, height } = this._canvas;
      const radius = (ERASER_RADIUS * this._unit()) / this._zoom;
      // the curve as short straight pieces
      const length = Math.hypot(control.x - from.x, control.y - from.y) + Math.hypot(to.x - control.x, to.y - control.y);
      const pieces = Math.max(1, Math.ceil(length / radius));
      const points = [];
      for (let n = 0; n <= pieces; n++) {
        const t = n / pieces;
        const u = 1 - t;
        points.push({
          x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
          y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
        });
      }
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const left = Math.max(0, Math.floor(Math.min(...xs) - radius));
      const top = Math.max(0, Math.floor(Math.min(...ys) - radius));
      const right = Math.min(width, Math.ceil(Math.max(...xs) + radius));
      const bottom = Math.min(height, Math.ceil(Math.max(...ys) + radius));
      if (right <= left || bottom <= top) return;

      // the pixels this swipe has already been over (the canvas is not resized under a finger)
      const done = stroke.done || (stroke.done = new Uint8Array(width * height));
      const image = this._ctx.getImageData(left, top, right - left, bottom - top);
      const d = image.data;
      let changed = false;
      for (let n = 0; n < pieces; n++) {
        const a = points[n];
        const b = points[n + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const square = dx * dx + dy * dy || 1;
        const x1 = Math.min(right, Math.ceil(Math.max(a.x, b.x) + radius));
        const y1 = Math.min(bottom, Math.ceil(Math.max(a.y, b.y) + radius));
        for (let y = Math.max(top, Math.floor(Math.min(a.y, b.y) - radius)); y < y1; y++) {
          for (let x = Math.max(left, Math.floor(Math.min(a.x, b.x) - radius)); x < x1; x++) {
            if (done[y * width + x]) continue;
            const px = x + 0.5 - a.x;
            const py = y + 0.5 - a.y;
            const t = Math.max(0, Math.min(1, (px * dx + py * dy) / square));
            if ((px - t * dx) ** 2 + (py - t * dy) ** 2 > radius * radius) continue;
            done[y * width + x] = 1;
            const i = ((y - top) * (right - left) + (x - left)) * 4 + 3;
            if (d[i]) {
              d[i] = this._faded[d[i]];
              changed = true;
            }
          }
        }
      }
      if (changed) this._ctx.putImageData(image, left, top);
      this._rubbed = true;
    }

    _applyTransform() {
      const w = this._board.offsetWidth;
      const h = this._board.offsetHeight;
      this._panX = Math.min(0, Math.max(w - w * this._zoom, this._panX));
      this._panY = Math.min(0, Math.max(h - h * this._zoom, this._panY));
      this._board.style.transform = `translate(${this._panX}px, ${this._panY}px) scale(${this._zoom})`;
      this.shadowRoot.querySelector(".reset").hidden = this._zoom <= 1.01;
    }

    _resetView() {
      this._zoom = 1;
      this._panX = 0;
      this._panY = 0;
      this._applyTransform();
    }

    // A solid core so it reads from across the room, then grain: flecks where the
    // slate shows through the line and chalk dust just outside it.
    _drawChalk(stroke, from, control, to) {
      const color = stroke.color;
      const ctx = this._ctx;
      const unit = this._unit();
      const width = stroke.width * unit;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = width;
      this._trace(from, control, to);
      ctx.stroke();

      const length = Math.hypot(control.x - from.x, control.y - from.y) + Math.hypot(to.x - control.x, to.y - control.y);
      // as thick a grain on a wide line as on a narrow one
      const flecks = Math.ceil(((length / unit / 1.5) * stroke.width) / CHALK_WIDTHS.normal) + 2;
      for (let i = 0; i < flecks; i++) {
        const t = Math.random();
        const u = 1 - t;
        const x = u * u * from.x + 2 * u * t * control.x + t * t * to.x;
        const y = u * u * from.y + 2 * u * t * control.y + t * t * to.y;
        const dust = i % 3 === 0;
        const spread = width * (dust ? 1.3 : 0.8);
        const size = (0.6 + Math.random() * 0.9) * unit;
        ctx.globalCompositeOperation = dust ? "source-over" : "destination-out";
        ctx.fillStyle = color;
        ctx.globalAlpha = dust ? 0.3 : 0.4;
        ctx.fillRect(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, size, size);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
  }

  // Loaded twice (added by hand and from the Marketplace): the first copy stays.
  if (!customElements.get("chalkboard-card")) {
    customElements.define("chalkboard-card", ChalkboardCard);
    console.info("chalkboard-card " + VERSION);
    window.customCards = window.customCards || [];
    window.customCards.push({
      type: "chalkboard-card",
      name: "Chalkboard Card",
      description: "A chalkboard-style freeform notes card - grainy chalk strokes, textured slate background, rub-out eraser, multi-finger drawing, pinch-to-zoom.",
      documentationURL: DOCS_URL,
    });
  }
})();
