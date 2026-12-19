// Localized UI text (follows the browser UI language via chrome.i18n).
// The HTML carries the English wording, which stays in place if a
// message is missing.
const msg = (key) => chrome.i18n.getMessage(key);
document.documentElement.lang = chrome.i18n.getUILanguage();
const setText = (id, key) => {
  const el = document.getElementById(id);
  const text = msg(key);
  if (el && text) el.textContent = text;
};
setText("formatsHeading", "formatsHeading");
setText("mdTitleCaption", "groupTitle");
setText("richTextNote", "richTextNote");
setText("authorLink", "authorX");
const escTagText = msg("escapeTag");
if (escTagText) {
  for (let el of document.getElementsByClassName("esc-master-label")) {
    el.textContent = escTagText;
  }
}

// Checkboxes
const inputs = document.getElementsByTagName("input");
for (let input of inputs) {
  const key = input.id;
  // Format checkboxes default to on; escape checkboxes default to off
  // (no escaping, identical to versions up to 1.3).
  const fallback = key.startsWith("esc") ? false : true;
  input.checked = (await chrome.storage.sync.get(key))[key] ?? fallback;
  input.addEventListener("change", async (event) => {
    // B3 fix: wait until the new value is actually stored before asking
    // the background to rebuild the menus, otherwise it may read the
    // old value and rebuild with stale settings.
    await chrome.storage.sync.set({
      [event.target.id]: event.target.checked,
    });
    await chrome.runtime.sendMessage({ type: "update-menus" });
  });
}
// Escape child settings are shown only while their master switch is on.
const syncEscapeChildren = () => {
  const md = document.getElementById("escMd");
  const html = document.getElementById("escHtml");
  document.getElementById("mdEscapeChildren").style.display = md.checked ? "" : "none";
  document.getElementById("htmlEscapeChildren").style.display = html.checked ? "" : "none";
};
document.getElementById("escMd").addEventListener("change", syncEscapeChildren);
document.getElementById("escHtml").addEventListener("change", syncEscapeChildren);
syncEscapeChildren();

// Links
const links = document.getElementsByTagName("a");
for (let link of links) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: link.href });
  });
}
