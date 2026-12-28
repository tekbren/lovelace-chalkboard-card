// One scenario per page load, picked by the #hash. Each returns what it saw.
localStorage.clear();
const host = document.getElementById("host");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (id) => "chalkboard-card:" + id;

async function board(config = { id: "t", height: "400px" }, parent = host) {
  const card = document.createElement("chalkboard-card");
  card.setConfig(config);
  parent.append(card);
  await wait(200);
  return card;
}
function tools(card) {
  const $ = (s) => card.shadowRoot.querySelector(s);
  const canvas = $(".ink");
  canvas.setPointerCapture = () => {};
  const at = (type, x, y, id = 1, more = {}) => {
    const box = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, button: 0, clientX: box.left + x, clientY: box.top + y, bubbles: true, ...more }));
  };
  const line = (y, x1 = 60, x2 = 400) => { at("pointerdown", x1, y); for (let x = x1 + 10; x <= x2; x += 10) at("pointermove", x, y); at("pointerup", x2, y); };
  // inked pixels in a patch given in screen px
  const inked = (x = 0, y = 0, w = canvas.getBoundingClientRect().width, h = canvas.getBoundingClientRect().height) => {
    const k = canvas.width / canvas.getBoundingClientRect().width;
    const d = canvas.getContext("2d").getImageData(x * k, y * k, w * k, h * k).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++; return n;
  };
  // every pixel with any chalk on it, however faint
  const chalk = () => {
    const d = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n;
  };
  // a block of known strength, painted straight onto the ink, and its strength now
  const paint = (x, y, strength) => { const c = canvas.getContext("2d"); c.fillStyle = `rgba(250,250,245,${strength / 255})`; c.fillRect(x, y, 20, 20); };
  const strength = (x, y) => canvas.getContext("2d").getImageData(x + 10, y + 10, 1, 1).data[3];
  return { $, canvas, at, line, inked, chalk, paint, strength };
}
const refused = (config) => { try { document.createElement("chalkboard-card").setConfig(config); return false; } catch (e) { return true; } };
const clearAll = (t) => { for (let i = 0; i < 4; i++) t.$(".clear").click(); };
const decode = (url) => new Promise((done) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    c.getContext("2d").drawImage(img, 0, 0);
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    // alpha of the pixel at x,y, and the number of bright ink pixels in a patch (old saves are opaque)
    done({ width: c.width, height: c.height, alpha: (x, y) => d[(y * c.width + x) * 4 + 3], inked: (x, y, w, h) => {
      let n = 0; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const p = (j * c.width + i) * 4; if (d[p + 3] > 100 && d[p] > 100) n++; } return n;
    } });
  };
  img.onerror = () => done({ width: 0, height: 0, alpha: () => -1, inked: () => 0 }); // nothing was saved
  img.src = url;
});

// a blank board as the earlier versions saved it: slate and speckle painted in
function oldSave(width, height) {
  const old = document.createElement("canvas"); old.width = width; old.height = height;
  const ctx = old.getContext("2d");
  const slate = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) / 1.3);
  slate.addColorStop(0, "#1f3a2b"); slate.addColorStop(1, "#132318");
  ctx.fillStyle = slate; ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < (width * height) / 900; i++) {
    ctx.fillStyle = `rgba(255,255,255,${(Math.random() * 0.05).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(Math.random() * width, Math.random() * height, Math.random() * 1.4, 0, 7); ctx.fill();
  }
  return old;
}

const scenarios = {
  // M1
  async stuck() {
    const out = {};
    let card = await board(), t = tools(card);
    t.at("pointerdown", 100, 100, 1); t.at("pointerdown", 200, 100, 2); // mid-pinch
    card.remove(); host.append(card); await wait(100);
    t.line(150);
    out.drawsAfterPinch = t.inked(100, 140, 100, 20) > 0;
    t.at("pointerdown", 60, 200, 5); t.at("pointermove", 200, 200, 5); // mid-line
    card.remove(); host.append(card); await wait(100);
    t.line(250);
    await wait(3600);
    out.autosaves = (await decode(localStorage.getItem(key("t")))).inked(100, 240, 100, 20) > 0;
    return out;
  },
  // M2, M3
  async config() {
    const out = {};
    const bad = (c) => { try { document.createElement("chalkboard-card").setConfig(c); return false; } catch (e) { return true; } };
    window.pwned = 0;
    out.scriptRefused = bad({ height: '1px}</style><img src=x onerror="window.pwned=1">' });
    out.badTypesRefused = [{ height: {} }, { height: true }, { height: -5 }, { height: "tall" }, { toolbar: "left" }, { toolbar: 1 }, { id: {} }].every(bad);
    const card = await board({ id: "a", height: 400 }), t = tools(card);
    const frame = () => t.$(".frame");
    out.numberIsPixels = frame().offsetHeight === 400 && card.getCardSize() === 8;
    t.line(100);
    out.drawsAtNumberHeight = t.inked() > 0;
    card.setConfig({ id: "a", height: "300", toolbar: "bottom" });
    out.reapplied = frame().offsetHeight === 300 && getComputedStyle(frame()).flexDirection === "column-reverse" && card.getCardSize() === 6;
    try { card.setConfig({ id: "a", height: [] }); } catch (e) {}
    out.badKeepsOld = frame().offsetHeight === 300;
    localStorage.removeItem(key("b"));
    await wait(300);
    card.setConfig({ id: "b" }); // before the autosave of "a" has run
    out.oldSaved = (await decode(localStorage.getItem(key("a")))).inked(100, 90, 100, 20) > 0;
    out.newStartsEmpty = t.inked() === 0 && t.$(".undo").disabled && frame().offsetHeight === 360;
    await wait(3600);
    out.newNotOverwritten = localStorage.getItem(key("b")) === null;
    t.line(200);
    card.setConfig({ id: "a" }); await wait(200);
    out.backAgain = t.inked(100, 90, 100, 20) > 0 && t.inked(100, 190, 100, 20) === 0;
    out.noScript = window.pwned === 0;
    return out;
  },
  // S1
  async lateSave() {
    const card = await board(), t = tools(card);
    const encode = t.canvas.toBlob;
    let finish;
    t.canvas.toBlob = (cb, type) => encode.call(t.canvas, (blob) => (finish = () => cb(blob)), type);
    t.line(100);
    await wait(3500);
    const started = !!finish;
    t.line(200); // drawn while the first save is still encoding
    finish(); await wait(300);
    card.remove();
    return { started, keepsLastLine: (await decode(localStorage.getItem(key("t")))).inked(100, 190, 100, 20) > 0 };
  },
  // S2
  async hidden() {
    const card = await board(), t = tools(card);
    t.line(100);
    const out = { notYet: localStorage.getItem(key("t")) === null };
    Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    out.savedWhenHidden = !!localStorage.getItem(key("t"));
    return out;
  },
  // S3
  async resize() {
    const out = {};
    let card = await board({ id: "t", height: 300 }), t = tools(card);
    t.line(100, 20, 500);
    t.at("pointerdown", 450, 30); for (let y = 40; y <= 200; y += 10) t.at("pointermove", 450, y); t.at("pointerup", 450, 200);
    const pixels = () => t.canvas.getContext("2d").getImageData(0, 0, 500, 250).data.join();
    const before = pixels(), width = t.canvas.getBoundingClientRect().width;
    for (const w of [270, 540, 270, 540]) { document.body.style.width = w + "px"; await wait(500); }
    out.unchanged = pixels() === before && t.canvas.getBoundingClientRect().width === width;
    document.body.style.width = "270px"; await wait(500);
    const k = t.canvas.getBoundingClientRect().width / t.canvas.width;
    out.shrinksEvenly = k < 0.6 && Math.abs(t.canvas.getBoundingClientRect().height / t.canvas.height - k) < 0.01;
    t.line(120, 20, 200);
    out.drawsWhereTouched = t.inked(50, 110, 100, 20) > 0;
    // saved narrow, loaded wide, and the other way round
    for (const w of [540, 270, 540]) {
      card.remove(); document.body.style.width = w + "px";
      card = await board({ id: "t", height: 300 }); t = tools(card);
      t.line(230, 20, 40);
    }
    const saved = await decode((card.remove(), localStorage.getItem(key("t"))));
    out.lineKeepsLength = saved.alpha(495, 100) > 100 && saved.alpha(30, 100) > 100;
    // a finger on the board puts the resize off
    document.body.style.width = "540px";
    card = await board({ id: "t", height: 300 }); t = tools(card);
    const size = t.canvas.width;
    t.at("pointerdown", 60, 150);
    document.body.style.width = "700px"; await wait(500);
    const held = t.canvas.width === size;
    t.at("pointerup", 60, 150);
    out.waitsForFinger = held && t.canvas.width > size;
    return out;
  },
  // S4
  async storage() {
    const out = {};
    const card = await board(), t = tools(card);
    t.line(100);
    card.remove();
    const url = localStorage.getItem(key("t"));
    const saved = await decode(url);
    out.inkOnly = saved.alpha(0, 0) === 0 && saved.alpha(saved.width - 1, saved.height - 1) === 0;
    out.small = url.length < 100000;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    host.append(card); await wait(100);
    t.line(150); await wait(3600);
    out.told = !t.$(".note").hidden && warnings.length === 1;
    await wait(8500);
    t.line(200); await wait(3600);
    out.toldOnce = t.$(".note").hidden && warnings.length === 1;
    return out;
  },
  // S5
  async blocked() {
    Object.defineProperty(window, "localStorage", { get: () => { throw new DOMException("no", "SecurityError"); } });
    const card = await board(), t = tools(card);
    t.line(100);
    const out = { draws: t.inked() > 0, told: !t.$(".note").hidden };
    clearAll(t);
    out.clears = t.chalk() === 0;
    card.remove();
    out.noErrors = errors.length === 0;
    return out;
  },
  // S6, S7
  async buttons() {
    const out = {};
    const card = await board(), t = tools(card);
    for (const button of [1, 2]) { t.at("pointerdown", 60, 100, 1, { button }); t.at("pointermove", 200, 100); t.at("pointerup", 200, 100); }
    out.otherButtonsIgnored = t.inked() === 0;
    t.line(60);
    const one = t.inked();
    t.at("pointerdown", 60, 150, 2); t.at("pointermove", 150, 150, 2);
    t.$(".undo").click();
    t.at("pointermove", 300, 150, 2); t.at("pointerup", 300, 150, 2);
    out.undoEndsLine = t.inked() === one;
    t.$(".undo").click();
    out.undoStepsRight = t.inked() === 0 && t.$(".undo").disabled;
    t.at("pointerdown", 60, 150, 3); t.at("pointermove", 150, 150, 3);
    t.$(".clear").click();
    t.at("pointermove", 300, 150, 3); t.at("pointerup", 300, 150, 3);
    out.clearEndsLine = t.inked(200, 140, 50, 20) === 0;
    t.$(".undo").click();
    out.clearUndoable = t.inked(80, 140, 50, 20) > 0 && t.inked(200, 140, 50, 20) === 0;
    return out;
  },
  // S8
  async unseen() {
    const out = {};
    const hiddenBox = document.createElement("div");
    hiddenBox.style.display = "none";
    host.append(hiddenBox);
    let timers = 0;
    const real = window.setTimeout;
    const gone = await board({ id: "t" }, hiddenBox);
    window.setTimeout = (...a) => (timers++, real(...a));
    gone.remove();
    await new Promise((r) => real(r, 2000));
    window.setTimeout = real;
    out.noPolling = timers === 0;
    const later = await board({ id: "t" }, hiddenBox);
    hiddenBox.style.display = ""; await wait(300);
    const t = tools(later);
    t.line(100);
    out.startsWhenShown = t.inked() > 0;
    return out;
  },
  // S9, card picker and editor
  async registration() {
    const entries = window.customCards.filter((c) => c.type === "chalkboard-card");
    const form = customElements.get("chalkboard-card").getConfigForm();
    return {
      noErrors: errors.length === 0,
      listedOnce: entries.length === 1,
      docs: entries[0].documentationURL.startsWith("https://github.com/"),
      fields: form.schema.map((f) => f.name).join() === "id,height,toolbar,board_color,chalk_colors,chalk_thickness,wipe_strength",
      labelled: form.schema.every((f) => form.computeLabel(f)),
      size: (await board({})).getCardSize() === 8,
    };
  },
  // N1
  async clearShrunk() {
    const out = {};
    document.body.style.width = "800px";
    let card = await board({ id: "t", height: 300 }), t = tools(card);
    t.line(100, 20, 760);
    document.body.style.width = "400px"; await wait(500);
    const scale = () => t.canvas.getBoundingClientRect().width / t.canvas.width;
    const shrunk = scale() < 0.6;
    t.$(".clear").click();
    const faintKeepsScale = scale() < 0.6;
    clearAll(t);
    out.fullSizeAgain = shrunk && faintKeepsScale && scale() === 1;
    t.line(100, 20, 160);
    const span = () => {
      const d = t.canvas.getContext("2d").getImageData(0, 0, 400, 200).data;
      let right = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) right = Math.max(right, ((i - 3) / 4) % 400);
      return right * scale();
    };
    const before = span();
    card.remove(); card = await board({ id: "t", height: 300 }); t = tools(card); await wait(300);
    out.sameSizeAfterReload = before > 150 && Math.abs(span() - before) < 2;
    clearAll(t);
    t.$(".undo").click();
    out.undoable = t.chalk() > 0; // the ghost the last tap took
    return out;
  },
  // N2: a large board, shrunk so that the sheet is wider than 4096
  async wide() {
    document.body.style.width = "3840px";
    const card = await board({ id: "t", height: 2160 }), t = tools(card);
    t.line(2040, 20, 200);
    card.setConfig({ id: "t", height: 1900 }); await wait(600);
    const sheet = t.canvas.getBoundingClientRect(), wrap = t.$(".wrap").getBoundingClientRect();
    const out = { bigSheet: t.canvas.width > 4096, coversBoard: sheet.right >= wrap.right - 1 && sheet.bottom >= wrap.bottom - 1 };
    const x = wrap.width - 40;
    t.line(100, x - 100, x);
    out.drawsAtRightEdge = t.inked(x - 80, 90, 60, 20) > 0;
    return out;
  },
  // Clear takes 60% of what is there each time
  async clearFades() {
    const out = {};
    const card = await board(), t = tools(card);
    const clear = () => t.$(".clear").click();
    clear();
    out.nothingToUndoWhenBlank = t.$(".undo").disabled;
    t.paint(20, 20, 255); t.paint(60, 20, 235); t.paint(100, 20, 51);
    const now = () => [20, 60, 100].map((x) => t.strength(x, 20)).join();
    const seen = [now()];
    for (let i = 0; i < 4; i++) { clear(); seen.push(now()); }
    out.fadesInSteps = seen.join(" ") === "255,235,51 102,94,20 41,38,0 16,15,0 0,0,0";
    const back = [];
    for (let i = 0; i < 4; i++) { t.$(".undo").click(); back.push(now()); }
    out.undoStepByStep = back.join(" ") === "16,15,0 41,38,0 102,94,20 255,235,51" && t.$(".undo").disabled;
    for (let i = 0; i < 3; i++) clear();
    card.remove();
    const saved = await decode(localStorage.getItem(key("t")));
    out.ghostSaved = saved.alpha(70, 30) === 15;
    const again = tools(await board()); await wait(300);
    out.ghostReloads = again.strength(60, 20) === 15;
    return out;
  },
  // the eraser does the same under the finger, once per swipe
  async eraserFades() {
    const out = {};
    const card = await board(), t = tools(card);
    t.paint(200, 100, 255); t.paint(200, 250, 255);
    t.$(".rub").click();
    const scrub = (id = 1) => {
      t.at("pointerdown", 150, 110, id);
      for (let pass = 0; pass < 6; pass++) for (let x = 160; x <= 280; x += 7) t.at("pointermove", pass % 2 ? 440 - x : x, 110 + (pass % 3), id);
    };
    const lift = (id = 1) => t.at("pointerup", 160, 110, id);
    scrub(); lift();
    out.onceForOneSwipe = t.strength(200, 100) === 102;
    out.onlyWhereItWent = t.strength(200, 250) === 255;
    scrub(); lift();
    out.againForTheNext = t.strength(200, 100) === 41;
    t.$(".undo").click();
    out.undoOneSwipe = t.strength(200, 100) === 102;
    scrub(1); scrub(2); lift(1); lift(2);
    out.eachFingerIsASwipe = t.strength(200, 100) === 16;
    t.$(".undo").click();
    out.togetherUndoTogether = t.strength(200, 100) === 102;
    for (let i = 0; i < 3; i++) { scrub(); lift(); }
    out.goneOnTheFourth = t.strength(200, 100) === 0;
    return out;
  },
  async wipeStrength() {
    const out = {};
    const card = await board(), t = tools(card);
    // how many taps of Clear it takes to empty a line of full strength
    const taps = (wipe_strength) => {
      card.setConfig({ id: "t", height: "400px", wipe_strength });
      t.paint(20, 20, 255);
      let n = 0; while (t.chalk() && n < 40) { t.$(".clear").click(); n++; }
      return n;
    };
    out.passes = [20, 30, 50, undefined, "70", 90, 100].map(taps).join() === "15,10,5,4,3,2,1";
    card.setConfig({ id: "t", height: "400px", wipe_strength: 100 });
    t.paint(200, 100, 255); t.$(".rub").click();
    t.at("pointerdown", 210, 110); t.at("pointerup", 210, 110);
    out.eraserUsesIt = t.strength(200, 100) === 0;
    out.badRefused = [0, 10, 101, -60, "lots", "60%", true, {}, [60], NaN].every((v) => refused({ wipe_strength: v }));
    return out;
  },
  async looks() {
    const out = {};
    const card = await board(), t = tools(card);
    const swatches = () => Array.from(card.shadowRoot.querySelectorAll(".swatch"));
    const colors = () => swatches().map((b) => b.dataset.color).join();
    const middle = () => {
      const c = t.$(".slate");
      return Array.from(c.getContext("2d").getImageData(c.width / 2 - 20, c.height / 2 - 20, 40, 40).data);
    };
    // speckle only ever lightens, so the darkest pixel is the board colour
    const slate = () => { const d = middle(); return [0, 1, 2].map((n) => Math.min(...d.filter((_, i) => i % 4 === n))); };
    const near = (a, b) => a.every((v, n) => Math.abs(v - b[n]) <= 2);
    const thickness = () => {
      const d = t.canvas.getContext("2d").getImageData(200, 70, 1, 60).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n;
    };
    out.defaults = colors() === "#fafaf5,#ffe85c,#ff9fc0,#ff7b72,#d5a8f5,#8cc8f5,#ffb466" && near(slate(), [31, 58, 43]) &&
      getComputedStyle(t.$(".frame")).backgroundColor === "rgb(20, 37, 27)";
    t.line(100);
    const normal = thickness();
    swatches()[2].click(); // pink
    const set = (more) => card.setConfig({ id: "t", height: "400px", ...more });
    set({ chalk_colors: ["Yellow", "pink", "#0F0", "#00ff00"], board_color: "#402010", chalk_thickness: "extra_thick" });
    out.chosenColours = colors() === "#ffe85c,#ff9fc0,#00ff00" && swatches()[1].classList.contains("active");
    out.boardColour = near(slate(), [64, 32, 16]) && t.inked(100, 90, 100, 20) > 0;
    swatches()[2].click();
    t.$(".clear").click(); t.$(".clear").click(); t.$(".clear").click(); t.$(".clear").click();
    t.line(100);
    const pixel = t.canvas.getContext("2d").getImageData(200, 100, 1, 1).data;
    out.drawsCustomColour = pixel[1] > 240 && pixel[0] < 20;
    out.thicker = normal >= 4 && normal <= 8 && thickness() >= normal + 4;
    set({ chalk_colors: ["white"], board_color: "black" });
    out.fallsBackToOffered = colors() === "#fafaf5" && swatches()[0].classList.contains("active") && near(slate(), [38, 38, 38]);
    set({ chalk_colors: [] });
    out.emptyMeansAll = swatches().length === 7 && near(slate(), [31, 58, 43]);
    const markup = '#fff"><img src=x onerror="window.pwned=1">';
    out.badRefused = [
      { chalk_colors: "white" }, { chalk_colors: ["lime"] }, { chalk_colors: ["constructor"] }, { chalk_colors: [markup] },
      { chalk_colors: [5] }, { chalk_colors: Array(13).fill("white") }, { chalk_colors: ["url(x)"] },
      { board_color: markup }, { board_color: "toString" }, { board_color: "url(x)" }, { board_color: [1, 2, 3] },
      { chalk_thickness: "huge" }, { chalk_thickness: 5 }, { chalk_thickness: "__proto__" },
    ].every(refused);
    out.badKeepsOld = (() => { try { set({ chalk_colors: ["red"], wipe_strength: 5 }); } catch (e) {} return swatches().length === 7; })();
    out.noScript = !window.pwned;
    return out;
  },
  // faint chalk is not cropped or treated as blank when the board is resized
  async ghostKept() {
    document.body.style.width = "800px";
    const card = await board({ id: "t", height: 300 }), t = tools(card);
    t.paint(740, 40, 235);
    document.body.style.width = "400px"; await wait(500);
    for (let i = 0; i < 3; i++) t.$(".clear").click();
    for (const w of [350, 400]) { document.body.style.width = w + "px"; await wait(500); }
    return { stillThere: t.strength(740, 40) === 15, stillShrunk: t.canvas.getBoundingClientRect().width / t.canvas.width < 0.6 };
  },
  // L1
  async rubbedBare() {
    const out = {};
    document.body.style.width = "800px";
    let card = await board({ id: "t", height: 300 }), t = tools(card);
    t.line(100, 20, 760);
    document.body.style.width = "400px"; await wait(500);
    const scale = () => t.canvas.getBoundingClientRect().width / t.canvas.width;
    const shrunk = scale();
    const y = 100 * shrunk;
    t.$(".rub").click();
    t.line(y, 5, 100);
    out.partKeepsScale = scale() === shrunk;
    for (let i = 0; i < 2; i++) t.line(y, 5, 385);
    const faintKeepsScale = t.chalk() > 0 && scale() === shrunk;
    for (let i = 0; i < 2; i++) t.line(y, 5, 385);
    out.bareIsFullSize = shrunk < 0.6 && faintKeepsScale && t.chalk() === 0 && scale() === 1;
    t.$(".undo").click();
    out.undoBringsItBack = t.chalk() > 0 && scale() < 0.6;
    return out;
  },
  // L2: a size at which rounding the sheet used to take it past 4096 x 4096
  async area() {
    document.body.style.width = "1600px";
    const card = await board({ id: "t", height: 3000 }), t = tools(card);
    t.line(2900, 20, 200);
    const around = card.offsetHeight - t.$(".wrap").clientHeight, w = t.$(".wrap").clientWidth;
    let h = 700;
    const over = () => { const k = Math.sqrt((w * h) / 16777216); return Math.round(w / k) * Math.round(h / k) > 16777216; };
    while (!over()) h++;
    card.setConfig({ id: "t", height: h + around }); await wait(600);
    const size = t.canvas.width * t.canvas.height;
    return { limitReached: size > 15000000, withinLimit: size <= 16777216 };
  },
  // L3
  async fullThenSwitched() {
    const card = await board(), t = tools(card);
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    t.line(100);
    card.setConfig({ id: "other" }); // the last save of "t" fails here
    await wait(300);
    return { stillTold: !t.$(".note").hidden && t.$(".note").textContent.includes("full") };
  },
  // N3
  async unreadable() {
    const out = {};
    const broken = "data:image/png;base64,bm90IGEgcGljdHVyZQ==";
    localStorage.setItem(key("t"), broken);
    let card = await board(), t = tools(card);
    out.told = !t.$(".note").hidden;
    t.line(100);
    out.draws = t.inked() > 0;
    await wait(3600);
    card.remove();
    out.kept = localStorage.getItem(key("t")) === broken;
    host.append(card); await wait(300);
    t.$(".clear").click();
    out.noteGone = t.$(".note").hidden;
    t.line(200);
    card.remove();
    out.savesAfterClear = (await decode(localStorage.getItem(key("t")))).inked(100, 190, 100, 20) > 0;
    // the picture decodes, but converting it fails
    const good = oldSave(300, 200).toDataURL("image/png");
    localStorage.setItem(key("u"), good);
    const real = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = () => { throw new RangeError("out of memory"); };
    card = await board({ id: "u" }); t = tools(card); await wait(300);
    CanvasRenderingContext2D.prototype.getImageData = real;
    t.line(100);
    out.drawsAfterFailedConversion = t.inked() > 0 && !t.$(".note").hidden;
    card.remove();
    out.keptAfterFailedConversion = localStorage.getItem(key("u")) === good;
    return out;
  },
  // N4
  async corners() {
    const old = oldSave(540, 340);
    const ctx = old.getContext("2d");
    ctx.fillStyle = "#fafaf5";
    for (const [x, y] of [[0, 0], [520, 0], [0, 320], [520, 320]]) ctx.fillRect(x, y, 20, 20);
    localStorage.setItem(key("t"), old.toDataURL("image/png"));
    const card = await board(), t = tools(card);
    await wait(500);
    const alpha = (x, y) => t.canvas.getContext("2d").getImageData(x, y, 1, 1).data[3];
    return { slateGone: alpha(270, 170) === 0, chalkKept: [[5, 5], [530, 5], [5, 330], [530, 330]].every(([x, y]) => alpha(x, y) === 255) };
  },
  // notes saved by the version that painted the slate into the image
  async legacy() {
    const out = {};
    const probe = await board({ id: "probe", height: 400 });
    const { width, height } = tools(probe).canvas;
    probe.remove();
    const old = oldSave(width, height);
    const ctx = old.getContext("2d");
    const colours = ["#fafaf5", "#ffe85c", "#ff9fc0", "#ff7b72", "#d5a8f5", "#8cc8f5", "#ffb466"];
    ctx.lineWidth = 4.6; ctx.lineCap = "round"; ctx.globalAlpha = 0.92;
    colours.forEach((c, i) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(60, 40 + i * 30); ctx.lineTo(400, 40 + i * 30); ctx.stroke(); });
    localStorage.setItem(key("old"), old.toDataURL("image/png"));
    const card = await board({ id: "old", height: 400 }), t = tools(card);
    await wait(500);
    const rgb = (x, y) => Array.from(t.canvas.getContext("2d").getImageData(x, y, 1, 1).data);
    out.everyColour = colours.every((c, i) => {
      const got = rgb(200, 40 + i * 30), want = [1, 3, 5].map((p) => parseInt(c.slice(p, p + 2), 16));
      return got[3] > 200 && want.every((v, n) => Math.abs(got[n] - v) < 30);
    });
    let stray = 0;
    const d = t.canvas.getContext("2d").getImageData(410, 0, width - 410, height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) stray++;
    out.slateGone = stray === 0;
    t.line(300);
    card.remove();
    const url = localStorage.getItem(key("old"));
    const saved = await decode(url);
    out.savedAsInk = saved.alpha(0, 0) === 0 && url.length < old.toDataURL().length / 3;
    const again = await board({ id: "old", height: 400 });
    out.reloads = tools(again).inked(100, 30, 100, 20) > 0 && tools(again).inked(100, 290, 100, 20) > 0;
    return out;
  },
};

(async () => {
  let out;
  try { out = await scenarios[location.hash.slice(1)](); } catch (e) { out = { threw: String(e.stack || e) }; }
  window.result = out;
})();
