// Run: node --test test/*.test.mjs   (needs Chrome or Chromium; set CHROME to its path if it is somewhere else)
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, chrome } from "./chrome.mjs";

test("draws, dots, rubs out, clears, undoes, takes two fingers, pinches and saves", { skip: !CHROME }, () => {
  const out = chrome(new URL("page.html", import.meta.url).href).match(/RESULT(\{.*?\})END/)[1];
  assert.deepEqual(JSON.parse(out), {
    listed: true, undoStartsOff: true, drew: true, undone: true, tapDots: true, rubs: true,
    clearAsks: true, clears: true, clearUndone: true, twoFingers: true, pinchNoMark: true, pinchZooms: true, saved: true,
  });
});
