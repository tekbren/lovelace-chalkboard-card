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
  // Muted/pastel tones so they read as real chalk dust on the green slate.
  const CHALK_COLORS = [
    "#fafaf5", // white
    "#ffe85c", // yellow
    "#ff9fc0", // pink
    "#ff7b72", // red
    "#d5a8f5", // purple
    "#8cc8f5", // blue
    "#ffb466", // orange
  ];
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
  const CHALK_WIDTH = 4.6; // board px
  const ERASER_RADIUS = 22; // board px
  const UNDO_STEPS = 8;
  const CLEAR_CONFIRM_MS = 3000;

  class ChalkboardCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._color = CHALK_COLORS[0];
      this._erasing = false;
      this._zoom = 1;
      this._panX = 0;
      this._panY = 0;
      this._pointers = new Map(); // every finger on the board
      this._strokes = new Map(); // the ones that are drawing
      this._pinch = null;
      this._saveTimer = null;
      this._dirty = false;
      this._undoStack = [];
      this._spare = [];
    }

    setConfig(config) {
      this._config = config || {};
      this._storageKey = "chalkboard-card:" + (this._config.id || "default");
      this._render();
    }

    // Required by Lovelace even though this card doesn't use entity state.
    set hass(hass) {
      this._hass = hass;
    }

    getCardSize() {
      return 4;
    }

    disconnectedCallback() {
      window.removeEventListener("pagehide", this._onHide);
      this._saveNow();
    }

    connectedCallback() {
      this._onHide = this._onHide || (() => this._saveNow());
      window.addEventListener("pagehide", this._onHide);
      if (this._built) return;
      this._built = true;
      requestAnimationFrame(() => this._setupCanvas());
    }

    _render() {
      if (this.shadowRoot.firstChild) return;
      const bottom = this._config.toolbar === "bottom";
      this.shadowRoot.innerHTML = `
        <style>
          ha-card { overflow: hidden; }
          .frame {
            display: flex;
            flex-direction: ${bottom ? "column-reverse" : "column"};
            box-sizing: border-box;
            width: 100%;
            height: ${this._config.height || "360px"};
            background: #14251b;
            border: 7px solid;
            border-image: repeating-linear-gradient(
              95deg,
              #dfc59a 0px, #d2a978 5px,
              #e8d3a8 5px, #e8d3a8 10px,
              #cfa672 10px, #cfa672 12px
            ) 7;
            border-radius: 3px;
          }
          .wrap { position: relative; flex: 1; min-height: 0; overflow: hidden; touch-action: none; }
          canvas { position: absolute; top: 0; left: 0; width: 100%; height: 100%; cursor: crosshair; }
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
          .btn.sure { background: #b3261e; }
          .btn:disabled { opacity: 0.4; }
          .btn[hidden] { display: none; }
          .reset { position: absolute; top: 8px; right: 8px; z-index: 2; font-size: 20px; }
          .eraser-icon { width: 26px; height: 18px; vertical-align: middle; }
        </style>
        <ha-card>
          <div class="frame">
            <div class="tray">
              <div class="chalks">
                ${CHALK_COLORS.map((c, i) => `<button class="swatch${i === 0 ? " active" : ""}" data-color="${c}" style="background:${c}" aria-label="Chalk colour ${i + 1}"></button>`).join("")}
              </div>
              <div class="tools">
                <button class="btn rub" title="Eraser" aria-label="Eraser" aria-pressed="false">${ERASER_ICON}</button>
                <button class="btn undo" title="Undo" aria-label="Undo" disabled>↩</button>
                <button class="btn clear">Clear</button>
              </div>
            </div>
            <div class="wrap">
              <canvas></canvas>
              <button class="btn reset" hidden title="Reset view">⤢</button>
            </div>
          </div>
        </ha-card>
      `;
    }

    _setupCanvas() {
      const wrap = this.shadowRoot.querySelector(".wrap");
      const canvas = this.shadowRoot.querySelector("canvas");
      this._canvas = canvas;
      this._ctx = canvas.getContext("2d");

      if (canvas.offsetWidth < 10 || canvas.offsetHeight < 10) {
        setTimeout(() => this._setupCanvas(), 500);
        return;
      }
      this._wrap = wrap;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(canvas.offsetWidth * dpr);
      canvas.height = Math.round(canvas.offsetHeight * dpr);

      this._buildTexture();
      this._loadOrInit();

      canvas.addEventListener("pointerdown", (e) => this._onPointerDown(e));
      canvas.addEventListener("pointermove", (e) => this._onPointerMove(e));
      canvas.addEventListener("pointerup", (e) => this._onPointerUp(e));
      canvas.addEventListener("pointercancel", (e) => this._onPointerUp(e));

      this.shadowRoot.querySelectorAll(".swatch").forEach((btn) => {
        btn.addEventListener("click", () => {
          this._color = btn.dataset.color;
          this._setErasing(false);
          this.shadowRoot.querySelectorAll(".swatch").forEach((b) => b.classList.toggle("active", b === btn));
        });
      });
      this.shadowRoot.querySelector(".rub").addEventListener("click", () => this._setErasing(!this._erasing));
      this.shadowRoot.querySelector(".clear").addEventListener("click", () => this._askClear());
      this.shadowRoot.querySelector(".undo").addEventListener("click", () => this._undo());
      this.shadowRoot.querySelector(".reset").addEventListener("click", () => this._resetView());
    }

    _setErasing(on) {
      this._erasing = on;
      const btn = this.shadowRoot.querySelector(".rub");
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    }

    // Clearing everything takes two taps, so a stray finger cannot do it.
    _askClear() {
      const btn = this.shadowRoot.querySelector(".clear");
      const reset = () => {
        clearTimeout(this._clearTimer);
        this._clearTimer = null;
        btn.classList.remove("sure");
        btn.textContent = "Clear";
      };
      if (!this._clearTimer) {
        btn.classList.add("sure");
        btn.textContent = "Sure?";
        this._clearTimer = setTimeout(reset, CLEAR_CONFIRM_MS);
        return;
      }
      reset();
      this._snapshotForUndo();
      this._ctx.drawImage(this._texture, 0, 0);
      this._scheduleSave();
    }

    // A few levels of undo. Copies are canvas-to-canvas, which stays on the GPU;
    // reading the pixels back (getImageData) was slow on small kiosk hardware.
    _snapshotForUndo() {
      let copy = this._spare.pop() || (this._undoStack.length >= UNDO_STEPS ? this._undoStack.shift() : null);
      if (!copy) {
        copy = document.createElement("canvas");
        copy.width = this._canvas.width;
        copy.height = this._canvas.height;
      }
      const c = copy.getContext("2d");
      c.globalCompositeOperation = "copy";
      c.drawImage(this._canvas, 0, 0);
      this._undoStack.push(copy);
      this.shadowRoot.querySelector(".undo").disabled = false;
    }

    _undo() {
      const copy = this._undoStack.pop();
      if (!copy) return;
      this._ctx.drawImage(copy, 0, 0);
      this._spare.push(copy);
      this.shadowRoot.querySelector(".undo").disabled = !this._undoStack.length;
      this._scheduleSave();
    }

    // Procedural chalkboard texture (slate gradient + speckle), cached once
    // so we're not regenerating noise on every erase/redraw.
    _buildTexture() {
      const { width, height } = this._canvas;
      const tex = document.createElement("canvas");
      tex.width = width;
      tex.height = height;
      const tctx = tex.getContext("2d");

      const grad = tctx.createRadialGradient(
        width / 2, height / 2, 0,
        width / 2, height / 2, Math.max(width, height) / 1.3
      );
      grad.addColorStop(0, "#1f3a2b");
      grad.addColorStop(1, "#132318");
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
      this._texture = tex;
    }

    _loadOrInit() {
      this._ctx.drawImage(this._texture, 0, 0);
      const saved = localStorage.getItem(this._storageKey);
      if (!saved) return;
      const img = new Image();
      img.onload = () => {
        // keep the drawing's proportions if the board has changed shape since it was saved
        const { width, height } = this._canvas;
        const k = Math.min(width / img.width, height / img.height);
        const w = img.width * k;
        const h = img.height * k;
        this._ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
      };
      img.src = saved;
    }

    _scheduleSave() {
      this._dirty = true;
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => {
        // never encode in the middle of a stroke
        if (this._pointers.size) return this._scheduleSave();
        this._canvas.toBlob((blob) => {
          if (!blob) return;
          const reader = new FileReader();
          reader.onload = () => this._store(reader.result);
          reader.readAsDataURL(blob);
        }, "image/png");
      }, SAVE_DEBOUNCE_MS);
    }

    _saveNow() {
      if (!this._dirty || !this._canvas) return;
      clearTimeout(this._saveTimer);
      this._store(this._canvas.toDataURL("image/png"));
    }

    _store(dataUrl) {
      try {
        localStorage.setItem(this._storageKey, dataUrl);
        this._dirty = false;
      } catch (e) {
        // localStorage full/unavailable - notes just won't persist, not fatal
      }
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
        at: performance.now(), color: this._color, erase: this._erasing,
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
      this._pointers.delete(e.pointerId);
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
      if (!this._pointers.size) this._pinch = null;
    }

    _mark(stroke, from, control, to) {
      if (stroke.erase) this._rub(from, control, to);
      else this._drawChalk(stroke.color, from, control, to);
    }

    _trace(from, control, to) {
      const ctx = this._ctx;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      // a zero-length path draws nothing, so a dot is given a hair of length
      if (from.x === to.x && from.y === to.y && control.x === to.x && control.y === to.y) ctx.lineTo(to.x + 0.01, to.y);
      else ctx.quadraticCurveTo(control.x, control.y, to.x, to.y);
    }

    // The eraser paints the bare board back over whatever it passes.
    _rub(from, control, to) {
      const ctx = this._ctx;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = ERASER_RADIUS * 2 * this._unit() / this._zoom;
      ctx.strokeStyle = ctx.createPattern(this._texture, "no-repeat");
      this._trace(from, control, to);
      ctx.stroke();
    }

    _applyTransform() {
      const w = this._canvas.offsetWidth;
      const h = this._canvas.offsetHeight;
      this._panX = Math.min(0, Math.max(w - w * this._zoom, this._panX));
      this._panY = Math.min(0, Math.max(h - h * this._zoom, this._panY));
      this._canvas.style.transformOrigin = "0 0";
      this._canvas.style.transform = `translate(${this._panX}px, ${this._panY}px) scale(${this._zoom})`;
      this.shadowRoot.querySelector(".reset").hidden = this._zoom <= 1.01;
    }

    _resetView() {
      this._zoom = 1;
      this._panX = 0;
      this._panY = 0;
      this._applyTransform();
    }

    // A solid core so it reads from across the room, then grain: flecks of slate
    // inside the line and chalk dust just outside it.
    _drawChalk(color, from, control, to) {
      const ctx = this._ctx;
      const unit = this._unit();
      const width = CHALK_WIDTH * unit;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = width;
      this._trace(from, control, to);
      ctx.stroke();

      const length = Math.hypot(control.x - from.x, control.y - from.y) + Math.hypot(to.x - control.x, to.y - control.y);
      const flecks = Math.ceil(length / unit / 1.5) + 2;
      for (let i = 0; i < flecks; i++) {
        const t = Math.random();
        const u = 1 - t;
        const x = u * u * from.x + 2 * u * t * control.x + t * t * to.x;
        const y = u * u * from.y + 2 * u * t * control.y + t * t * to.y;
        const dust = i % 3 === 0;
        const spread = width * (dust ? 1.3 : 0.8);
        const size = (0.6 + Math.random() * 0.9) * unit;
        ctx.fillStyle = dust ? color : "#1a3024";
        ctx.globalAlpha = dust ? 0.3 : 0.4;
        ctx.fillRect(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, size, size);
      }
      ctx.globalAlpha = 1;
    }
  }

  customElements.define("chalkboard-card", ChalkboardCard);

  console.info("chalkboard-card " + VERSION);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "chalkboard-card",
    name: "Chalkboard Card",
    description: "A chalkboard-style freeform notes card - grainy chalk strokes, textured slate background, rub-out eraser, multi-finger drawing, pinch-to-zoom."
  });
})();
