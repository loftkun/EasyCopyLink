import { formatLink, menuDefinition, escapeKeys, menuTitle } from "./format.js";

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
      const allKeys = [...menuDefinition.map((def) => def.key), ...escapeKeys];
      const settings = await chrome.storage.sync.get(allKeys);
      const escapeLabels = {
        on: chrome.i18n.getMessage("escapeOn"),
        off: chrome.i18n.getMessage("escapeOff"),
      };
      for (let def of menuDefinition) {
        if (settings[def.key]) {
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
  if (Object.keys(missing).length > 0) {
    await chrome.storage.sync.set(missing);
  }
  await updateContextMenus();
};

chrome.runtime.onInstalled.addListener(onInstalled);
chrome.runtime.onStartup.addListener(() => {
  chrome.action.setBadgeText({ text: "" });
  updateContextMenus();
});
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "update-menus") {
    updateContextMenus();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab) return;
  const settings = await chrome.storage.sync.get(escapeKeys);
  const { text, html } = formatLink(info.menuItemId, tab.title, tab.url, settings);
  if (text === null) return;
  try {
    await copyToClipboard(tab, text, html);
    showCopiedBadge();
  } catch (err) {
    onExecuteScriptError(err);
  }
});
