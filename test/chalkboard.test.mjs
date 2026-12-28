// Run: node --test test/*.test.mjs   (needs Node 22+ and Chrome or Chromium; set CHROME to its path if it is somewhere else)
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, chrome, result } from "./chrome.mjs";

test("draws, dots, rubs out, clears, undoes, takes two fingers, pinches and saves", { skip: !CHROME }, () => {
  const out = chrome(new URL("page.html", import.meta.url).href).match(/RESULT(\{.*?\})END/)[1];
  assert.deepEqual(JSON.parse(out), {
    listed: true, undoStartsOff: true, drew: true, undone: true, tapDots: true, rubs: true,
    clearFadesAtOnce: true, clears: true, clearUndone: true, twoFingers: true, pinchNoMark: true, pinchZooms: true, saved: true,
  });
});

// Each scenario in fixes.js, and the things it must report as true.
const scenarios = {
  "a finger left behind does not stick the board": ["stuck", "drawsAfterPinch autosaves"],
  "settings are checked, never run, and applied again when changed": ["config",
    "scriptRefused badTypesRefused numberIsPixels drawsAtNumberHeight reapplied badKeepsOld oldSaved newStartsEmpty newNotOverwritten backAgain noScript"],
  "a slow save does not lose a newer line": ["lateSave", "started keepsLastLine"],
  "notes are saved when the page is hidden": ["hidden", "notYet savedWhenHidden"],
  "resizing does not distort or wear out the drawing": ["resize", "unchanged shrinksEvenly drawsWhereTouched lineKeepsLength waitsForFinger"],
  "only ink is stored, and a full store is reported once": ["storage", "inkOnly small told toldOnce"],
  "blocked storage still gives a working board": ["blocked", "draws told clears noErrors"],
  "other mouse buttons, and undo or clear mid-line": ["buttons", "otherButtonsIgnored undoEndsLine undoStepsRight clearEndsLine clearUndoable"],
  "an unseen card does not poll": ["unseen", "noPolling startsWhenShown"],
  "loading twice is harmless, and the card picker and editor get what they need": ["registration", "noErrors listedOnce docs fields labelled size"],
  "notes saved by the earlier format still load": ["legacy", "everyColour slateGone savedAsInk reloads"],
  "clearing a shrunk board returns it to full size": ["clearShrunk", "fullSizeAgain sameSizeAfterReload undoable"],
  "a large shrunk board is drawable to its edges": ["wide", "bigSheet coversBoard drawsAtRightEdge"],
  "a save that cannot be read is kept, and the board still works": ["unreadable",
    "told draws kept noteGone savesAfterClear drawsAfterFailedConversion keptAfterFailedConversion"],
  "an old save with chalk in every corner is converted": ["corners", "slateGone chalkKept"],
  "each Clear takes off 60%, and Undo gives it back": ["clearFades", "nothingToUndoWhenBlank fadesInSteps undoStepByStep ghostSaved ghostReloads"],
  "an eraser swipe takes off 60% once": ["eraserFades",
    "onceForOneSwipe onlyWhereItWent againForTheNext undoOneSwipe eachFingerIsASwipe togetherUndoTogether goneOnTheFourth"],
  "wipe strength is a setting": ["wipeStrength", "passes eraserUsesIt badRefused"],
  "colours and thickness are settings, checked, and the defaults are unchanged": ["looks",
    "defaults chosenColours boardColour drawsCustomColour thicker fallsBackToOffered emptyMeansAll badRefused badKeepsOld noScript"],
  "stamps are chosen from the drawer and behave like chalk": ["stamps",
    "chalkByDefault drawerShowsAll drawnAsTheyLook chosen allStamp previewOnly dragSetsSize clearFadesStamps undoable eraserLeavesStampMode eraserWorksOnStamps stampEndsErasing inChosenColour backToChalk saved reloads"],
  "a pinch or a cancelled touch leaves no stamp": ["stampTouch",
    "pinchZooms pinchLeavesNoStamp twoFingersTwoStamps cancelLeavesNothing clearDropsPreview removalDropsPreview"],
  "plain chalk comes back after a while": ["stampTime", "thirtyByDefault stampingRestartsIt notMidDrag stampMadeAfterLongHold fallsBack chalkOnReconnect"],
  "the drawer fits, opens the right way and closes": ["drawer",
    "fitsShortNarrowCard reachable veilCoversTheRest tapOutsideCloses tapElsewhereCloses buttonToggles opensUpward closesOnResize scrollsWhenTiny"],
  "stamp settings": ["stampSettings", "subsetInOrder keptIfStillOffered noneHidesButton switchHidesButton allByDefault badRefused"],
  "faint chalk survives a resize": ["ghostKept", "stillThere stillShrunk"],
  "a shrunk board rubbed bare returns to full size": ["rubbedBare", "partKeepsScale bareIsFullSize undoBringsItBack"],
  "a large sheet stays within 4096 x 4096": ["area", "limitReached withinLimit"],
  "a storage warning is not taken down by loading another board": ["fullThenSwitched", "stillTold"],
};
for (const [name, [hash, checks]] of Object.entries(scenarios)) {
  test(name, { skip: !CHROME }, async () => {
    const found = await result(new URL("fixes.html#" + hash, import.meta.url).href);
    assert.deepEqual(found, Object.fromEntries(checks.split(" ").map((c) => [c, true])));
  });
}
