// Run: node --test test/*.test.mjs   (needs Chrome or Chromium; set CHROME to its path if it is somewhere else)
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, chrome } from "./chrome.mjs";

test("draws, undoes, smudges on erase and saves on the way out", { skip: !CHROME }, () => {
  const out = chrome(new URL("page.html", import.meta.url).href).match(/RESULT(\{.*?\})END/)[1];
  assert.deepEqual(JSON.parse(out), { listed: true, undoBefore: true, drew: true, undone: true, smudges: true, saved: true });
});
