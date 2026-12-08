// Lovelace Chalkboard Card
// https://github.com/tekbren/lovelace-chalkboard-card
//
// A freeform notes card styled as a real chalkboard - dark textured
// background, grainy chalk-style strokes instead of clean vector lines,
// an eraser that smudges rather than fully resetting (like a real board),
// and pinch-to-zoom/pan for finer writing or reading detail. Single
// dependency-free JS file, no build step.
//
// This is deliberately for casual notes, not permanent artwork: there is
// no save/export/history (just one level of undo). It auto-persists to this browser's
// own localStorage (per-card-id) so it survives reloads/reboots on this
// device, and nothing more - the whole point is to encourage writing over
// whatever's there rather than treating it as precious.
(function () {
  "use strict";

  // Muted/pastel tones so they read as real chalk dust on the green slate,
  // not saturated screen colours.
  const CHALK_COLORS = [
    "#f5f5f0", // white
    "#f4e04d", // yellow
    "#f28fb0", // pink
    "#ec5f5f", // red
    "#bd93d8", // purple
    "#7db4e0", // blue
    "#efa35c", // orange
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
  const PINCH_GRACE_MS = 250; // a second finger this soon after the first means pinch, not drawing
  const ERASE_ALPHA = 0.78; // <1 = smudge, doesn't fully clear in one pass

  class ChalkboardCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._color = CHALK_COLORS[0];
      this._zoom = 1;
      this._panX = 0;
      this._panY = 0;
      this._pointers = new Map();
      this._pinchStart = null;
      this._drawing = false;
      this._lastPoint = null;
      this._saveTimer = null;
      this._dirty = false;
      this._undoCanvas = null;
      this._strokePending = false;
      this._canUndo = false;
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
      this.shadowRoot.innerHTML = `
        <style>
          ha-card { overflow: hidden; }
          .wrap {
            position: relative;
            box-sizing: border-box;
            width: 100%;
            height: ${this._config.height || "360px"};
            overflow: hidden;
            touch-action: none;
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
          canvas {
            position: absolute;
            top: 0; left: 0;
            width: 100%; height: 100%;
            cursor: crosshair;
          }
          .toolbar {
            position: absolute;
            top: 8px; right: 8px;
            display: flex;
            gap: 8px;
            z-index: 2;
          }
          .swatch {
            width: 28px; height: 28px;
            border-radius: 50%;
            border: 2px solid rgba(255,255,255,0.5);
          }
          .swatch.active { border-color: #fff; box-shadow: 0 0 0 2px rgba(0,0,0,.4); }
          .btn {
            background: rgba(0,0,0,0.4);
            color: #eee;
            border: 1px solid rgba(255,255,255,0.3);
            border-radius: 6px;
            font-size: 13px;
            padding: 4px 10px;
          }
          .btn:disabled { opacity: 0.4; }
          .btn[hidden] { display: none; }
          .eraser-icon {
            width: 18px; height: 12px;
            vertical-align: -2px;
            margin-right: 2px;
          }
        </style>
        <ha-card>
          <div class="wrap">
            <canvas></canvas>
            <div class="toolbar">
              ${CHALK_COLORS.map((c, i) => `<button class="swatch${i === 0 ? " active" : ""}" data-color="${c}" style="background:${c}"></button>`).join("")}
              <button class="btn reset" hidden title="Reset view">⤢</button>
              <button class="btn undo" disabled>↩ Undo</button>
              <button class="btn erase">${ERASER_ICON} Erase</button>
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
          this.shadowRoot.querySelectorAll(".swatch").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
        });
      });
      this.shadowRoot.querySelector(".erase").addEventListener("click", () => this._erase());
      this.shadowRoot.querySelector(".undo").addEventListener("click", () => this._undo());
      this.shadowRoot.querySelector(".reset").addEventListener("click", () => this._resetView());
    }

    // One level of undo. The copy is canvas-to-canvas, which stays on the GPU;
    // reading the pixels back (getImageData) was slow on small kiosk hardware.
    _snapshotForUndo() {
      if (!this._undoCanvas) {
        this._undoCanvas = document.createElement("canvas");
        this._undoCanvas.width = this._canvas.width;
        this._undoCanvas.height = this._canvas.height;
      }
      const u = this._undoCanvas.getContext("2d");
      u.globalCompositeOperation = "copy";
      u.drawImage(this._canvas, 0, 0);
      this._setCanUndo(true);
    }

    _setCanUndo(value) {
      this._canUndo = value;
      this.shadowRoot.querySelector(".undo").disabled = !value;
    }

    _undo() {
      if (!this._canUndo) return;
      this._ctx.drawImage(this._undoCanvas, 0, 0);
      this._setCanUndo(false);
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

    _pinchState() {
      const [a, b] = Array.from(this._pointers.values());
      return {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: this._boardPoint((a.x + b.x) / 2, (a.y + b.y) / 2),
      };
    }

    _onPointerDown(e) {
      this._canvas.setPointerCapture(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._pointers.size === 2) {
        // a pinch must not leave a mark: take back what the first finger just drew
        if (this._drawing && !this._strokePending) {
          if (performance.now() - this._strokeStart < PINCH_GRACE_MS) this._undo();
          else this._scheduleSave();
        }
        this._drawing = false;
        const start = this._pinchState();
        this._pinchStart = {
          dist: start.dist,
          zoom: this._zoom,
          // the spot on the drawing that is under the fingers
          x: (start.mid.x - this._panX) / this._zoom,
          y: (start.mid.y - this._panY) / this._zoom,
        };
      } else if (this._pointers.size === 1) {
        this._drawing = true;
        this._strokePending = true;
        this._strokeStart = performance.now();
        this._lastPoint = this._canvasPoint(e);
      }
    }

    _onPointerMove(e) {
      if (!this._pointers.has(e.pointerId)) return;
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._pointers.size === 2 && this._pinchStart) {
        const now = this._pinchState();
        const start = this._pinchStart;
        this._zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, start.zoom * (now.dist / start.dist)));
        // keep that spot under the fingers, so two fingers both zoom and move
        this._panX = now.mid.x - start.x * this._zoom;
        this._panY = now.mid.y - start.y * this._zoom;
        this._applyTransform();
        return;
      }

      if (this._drawing && this._pointers.size === 1) {
        const p = this._canvasPoint(e);
        if (this._strokePending) {
          this._snapshotForUndo();
          this._strokePending = false;
        }
        this._drawChalkSegment(this._lastPoint, p);
        this._lastPoint = p;
      }
    }

    _onPointerUp(e) {
      this._pointers.delete(e.pointerId);
      if (this._pointers.size < 2) this._pinchStart = null;
      if (this._pointers.size === 0) {
        if (this._drawing && !this._strokePending) this._scheduleSave();
        this._drawing = false;
        this._lastPoint = null;
      }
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

    // Grainy, slightly-irregular stroke instead of one smooth vector line -
    // several jittered overlapping sub-strokes at partial opacity.
    _drawChalkSegment(from, to) {
      if (!from || !to) return;
      const ctx = this._ctx;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const dpr = window.devicePixelRatio || 1;

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < 4; i++) {
        const jitter = (Math.random() - 0.5) * 1.6 * dpr;
        ctx.beginPath();
        ctx.moveTo(from.x + nx * jitter, from.y + ny * jitter);
        ctx.lineTo(to.x + nx * jitter, to.y + ny * jitter);
        ctx.strokeStyle = this._color;
        ctx.globalAlpha = 0.18 + Math.random() * 0.12;
        ctx.lineWidth = (1.5 + Math.random() * 1.2) * dpr;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Eraser pass: blend the chalkboard texture back over the top at less
    // than full opacity, so it smudges old content rather than a pristine
    // reset - matches a real chalkboard eraser, which never fully cleans in
    // one pass either.
    _erase() {
      this._snapshotForUndo();
      const ctx = this._ctx;
      ctx.globalAlpha = ERASE_ALPHA;
      ctx.drawImage(this._texture, 0, 0);
      ctx.globalAlpha = 1;
      this._scheduleSave();
    }
  }

  customElements.define("chalkboard-card", ChalkboardCard);

  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "chalkboard-card",
    name: "Chalkboard Card",
    description: "A chalkboard-style freeform notes card - grainy chalk strokes, textured slate background, smudgy eraser, pinch-to-zoom."
  });
})();
