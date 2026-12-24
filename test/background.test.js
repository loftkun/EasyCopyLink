import assert from "node:assert/strict";
import test from "node:test";

test("a second successful copy restarts the toolbar badge timer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const noopEvent = { addListener() {} };
  const badge = [];
  let click;
  globalThis.chrome = {
    runtime: { onInstalled: noopEvent, onStartup: noopEvent, onMessage: noopEvent },
    contextMenus: { onClicked: { addListener(fn) { click = fn; } } },
    commands: { onCommand: noopEvent },
    storage: { sync: { async get() { return {}; } } },
    scripting: { async executeScript() { return [{ result: true }]; } },
    action: { setBadgeBackgroundColor() {}, setBadgeText({ text }) { badge.push(text); } },
  };
  t.after(() => delete globalThis.chrome);
  await import("../src/background.js");

  const copy = () => click({ menuItemId: "chkURL" }, { id: 1, url: "https://example.com/" });
  await copy();
  t.mock.timers.tick(800);
  await copy();
  t.mock.timers.tick(400);
  assert.deepEqual(badge, ["✓", "✓"]);
  t.mock.timers.tick(800);
  assert.deepEqual(badge, ["✓", "✓", ""]);
});
