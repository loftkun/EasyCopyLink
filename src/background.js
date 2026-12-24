import {
  formatLink,
  formatCustom,
  isCustomDefined,
  menuDefinition,
  escapeKeys,
  menuTitle,
  buildFormatList,
} from "./format.js";

// Runs inside the target page via chrome.scripting.executeScript.
// Returns true when the copy actually happened, false otherwise,
// so silent failures can be surfaced to the user (B6).
const copy = (text, html) => {
  const listener = (event) => {
    event.clipboardData.setData("text/plain", text);
    if (html) {
      event.clipboardData.setData("text/html", html);
    }
    event.preventDefault();
  };
  document.addEventListener("copy", listener);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } finally {
    document.removeEventListener("copy", listener);
  }
  return ok;
};

const copyToClipboard = async (tab, text, html) => {
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: copy,
    args: [text, html],
  });
  if (!results || results[0]?.result !== true) {
    throw new Error("Copy command was rejected by the page.");
  }
};

// executeScript() cannot work on special pages such as followings:
// chrome://
// https://chromewebstore.google.com
function onExecuteScriptError(err) {
  // B2 fix: the previous version cleared the notification immediately
  // after creating it, so the user never saw the error.
  // Clearing *before* create only replaces a stale notification.
  chrome.notifications.clear("Notification", () => {
    chrome.notifications.create("Notification", {
      type: "basic",
      iconUrl: "icon/128.png",
      title: chrome.i18n.getMessage("appName"),
      message: err.message + "\n" + chrome.i18n.getMessage("notification"),
    });
  });
}

let copiedBadgeTimer;

function showCopiedBadge() {
  clearTimeout(copiedBadgeTimer);
  chrome.action.setBadgeBackgroundColor({ color: "#FF2E93" });
  chrome.action.setBadgeText({ text: "✓" });
  copiedBadgeTimer = setTimeout(() => chrome.action.setBadgeText({ text: "" }), 1200);
}

const allSettingKeys = () => [
  ...menuDefinition.map((def) => def.key),
  ...escapeKeys,
  "customFormats",
  "primaryFormat",
  "formatList",
];

// One copy path for the context menu, the keyboard shortcut and the
// popup's Copy tab. formatId is a built-in key (chkTitle, ...) or a
// custom format id (custom1, ...). Returns true when the text reached
// the clipboard.
const performCopy = async (tab, formatId) => {
  const settings = await chrome.storage.sync.get(allSettingKeys());
  let result;
  if (String(formatId).startsWith("custom")) {
    const custom = (settings.customFormats ?? []).find((c) => c.id === formatId);
    result = formatCustom(custom, tab.title, tab.url);
  } else {
    result = formatLink(formatId, tab.title, tab.url, settings);
  }
  if (result.text === null) return false;
  await copyToClipboard(tab, result.text, result.html);
  showCopiedBadge();
  return true;
};

// B3 fix: serialize context-menu rebuilds so that rapid popup changes
// cannot interleave removeAll()/create() and lose or duplicate items.
let rebuilding = false;
let rebuildQueued = false;
const updateContextMenus = async () => {
  if (rebuilding) {
    rebuildQueued = true;
    return;
  }
  rebuilding = true;
  try {
    do {
      rebuildQueued = false;
      await chrome.contextMenus.removeAll();
      const settings = await chrome.storage.sync.get(allSettingKeys());
      const escapeLabels = {
        on: chrome.i18n.getMessage("escapeOn"),
        off: chrome.i18n.getMessage("escapeOff"),
      };
      // v1.6: the menu follows the unified format list (order and
      // on/off in one place). Falls back to a list built from the
      // legacy settings when formatList has not been stored yet.
      const list = settings.formatList ?? buildFormatList(settings);
      for (let entry of list) {
        if (!entry.visible) continue;
        if (String(entry.id).startsWith("custom")) {
          const custom = (settings.customFormats ?? []).find((c) => c.id === entry.id);
          if (!isCustomDefined(custom)) continue;
          try {
            await chrome.contextMenus.create({
              id: custom.id,
              title: custom.name || chrome.i18n.getMessage("customDefaultName"),
              contexts: ["all"],
            });
          } catch (e) {
            console.warn("contextMenus.create failed:", custom.id, e);
          }
        } else {
          const def = menuDefinition.find((d) => d.key === entry.id);
          if (!def) continue;
          try {
            await chrome.contextMenus.create({
              id: def.key,
              title: menuTitle(def.key, settings, escapeLabels),
              contexts: ["all"],
            });
          } catch (e) {
            console.warn("contextMenus.create failed:", def.key, e);
          }
        }
      }
    } while (rebuildQueued);
  } finally {
    rebuilding = false;
  }
};

// B1 fix: onInstalled also fires on update. Never overwrite the user's
// saved on/off choices; only fill in defaults for keys not set yet.
const onInstalled = async (details) => {
  const keys = [...menuDefinition.map((def) => def.key), ...escapeKeys];
  const current = await chrome.storage.sync.get(keys);
  const missing = {};
  for (let def of menuDefinition) {
    if (current[def.key] === undefined) {
      missing[def.key] = true;
    }
  }
  // Escape settings default to false, so behaviour stays identical to
  // versions up to 1.3 until the user opts in.
  for (let key of escapeKeys) {
    if (current[key] === undefined) {
      missing[key] = false;
    }
  }
  // Migration for the hierarchical settings: the URL parentheses toggle
  // used to be part of escMdBrackets, and the master switches are new.
  // Derive them from the existing child values so an earlier opt-in
  // keeps working unchanged.
  if (current.escMdUrlParens === undefined) {
    missing.escMdUrlParens = !!current.escMdBrackets;
  }
  if (current.escMd === undefined) {
    missing.escMd = !!(current.escMdBrackets || current.escMdSymbols);
  }
  if (current.escHtml === undefined) {
    missing.escHtml = !!(current.escHtmlStruct || current.escHtmlQuotes);
  }
  // v1.5 additions: custom formats and the primary format used by the
  // keyboard shortcut. Same rule as the other keys: defaults only.
  const extra = await chrome.storage.sync.get(["customFormats", "primaryFormat"]);
  if (extra.customFormats === undefined) {
    missing.customFormats = [];
  }
  if (extra.primaryFormat === undefined) {
    missing.primaryFormat = "chkTitleURL";
  }
  if (Object.keys(missing).length > 0) {
    await chrome.storage.sync.set(missing);
  }
  // v1.6 migration: build the unified format list from the settings
  // as they now stand (saved values plus the defaults just filled in),
  // so the user's order and on/off choices carry over unchanged. Runs
  // only while formatList has never been stored.
  const fl = await chrome.storage.sync.get("formatList");
  if (fl.formatList === undefined) {
    const now = await chrome.storage.sync.get([
      ...menuDefinition.map((def) => def.key),
      "customFormats",
    ]);
    await chrome.storage.sync.set({ formatList: buildFormatList(now) });
  }
  await updateContextMenus();
};

chrome.runtime.onInstalled.addListener(onInstalled);
chrome.runtime.onStartup.addListener(() => {
  chrome.action.setBadgeText({ text: "" });
  updateContextMenus();
});
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "update-menus") {
    updateContextMenus();
    return;
  }
  if (message?.type === "copy-format") {
    // Copy tab in the popup: copy the active tab in the chosen format.
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) {
          sendResponse({ ok: false });
          return;
        }
        sendResponse({ ok: await performCopy(tab, message.formatId) });
      } catch (err) {
        onExecuteScriptError(err);
        sendResponse({ ok: false });
      }
    })();
    return true;
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab) return;
  try {
    await performCopy(tab, info.menuItemId);
  } catch (err) {
    onExecuteScriptError(err);
  }
});

// Keyboard shortcut: copy the active tab in the primary format chosen
// in the popup's Settings tab. The key itself is assigned on the
// browser's shortcut settings page (chrome://extensions/shortcuts).
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "copy-primary") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  const stored = await chrome.storage.sync.get(["primaryFormat", "customFormats"]);
  let formatId = stored.primaryFormat ?? "chkTitleURL";
  // A custom format that was cleared can no longer be the primary one.
  if (formatId.startsWith("custom")) {
    const custom = (stored.customFormats ?? []).find((c) => c.id === formatId);
    if (!isCustomDefined(custom)) {
      formatId = "chkTitleURL";
    }
  }
  try {
    await performCopy(tab, formatId);
  } catch (err) {
    onExecuteScriptError(err);
  }
});
