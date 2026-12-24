import {
  menuDefinition,
  menuTitle,
  applyTemplate,
  customPresets,
  isCustomDefined,
  MAX_CUSTOM_FORMATS,
} from "../format.js";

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
setText("tabBtnCopy", "tabCopy");
setText("tabBtnSettings", "tabSettings");
setText("primaryHeading", "primaryHeading");
setText("shortcutHeading", "shortcutHeading");
setText("shortcutNote", "shortcutNote");
setText("commandName", "commandCopyPrimary");
setText("customHeading", "customHeading");
setText("customNote", "customNote");
setText("copyError", "copyFailed");
const escTagText = msg("escapeTag");
if (escTagText) {
  for (let el of document.getElementsByClassName("esc-master-label")) {
    el.textContent = escTagText;
  }
}

// ---- Tabs ----
const panelCopy = document.getElementById("panelCopy");
const panelSettings = document.getElementById("panelSettings");
const tabBtnCopy = document.getElementById("tabBtnCopy");
const tabBtnSettings = document.getElementById("tabBtnSettings");
const showTab = (which) => {
  const copy = which === "copy";
  panelCopy.hidden = !copy;
  panelSettings.hidden = copy;
  tabBtnCopy.classList.toggle("active", copy);
  tabBtnSettings.classList.toggle("active", !copy);
};
tabBtnCopy.addEventListener("click", () => showTab("copy"));
tabBtnSettings.addEventListener("click", () => showTab("settings"));

// ---- Shared settings state ----
const builtinKeys = menuDefinition.map((def) => def.key);
const escapeKeyList = [
  "escMd",
  "escMdBrackets",
  "escMdSymbols",
  "escMdUrlParens",
  "escHtml",
  "escHtmlStruct",
  "escHtmlQuotes",
];
const settings = await chrome.storage.sync.get([
  ...builtinKeys,
  ...escapeKeyList,
  "customFormats",
  "primaryFormat",
]);
let customFormats = settings.customFormats ?? [];
const getCustoms = () => {
  // Normalize to fixed slots custom1..customN so editors are stable.
  const slots = [];
  for (let i = 0; i < MAX_CUSTOM_FORMATS; i++) {
    const id = "custom" + (i + 1);
    const found = customFormats.find((c) => c.id === id);
    slots.push(found ?? { id, name: "", template: "", visible: true });
  }
  return slots;
};
const saveCustoms = async () => {
  customFormats = getCustoms();
  await chrome.storage.sync.set({ customFormats });
  await chrome.runtime.sendMessage({ type: "update-menus" });
  buildCopyList();
  buildPrimaryOptions();
};

// ---- Copy tab ----
// Lists the formats that are switched on in Settings, in the same
// order as the context menu. Clicking one copies the active tab.
const buildCopyList = () => {
  const list = document.getElementById("copyList");
  list.textContent = "";
  const labels = { on: msg("escapeOn"), off: msg("escapeOff") };
  const addButton = (formatId, label) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    const name = document.createElement("span");
    name.textContent = label;
    const check = document.createElement("span");
    check.className = "copy-check";
    check.textContent = "✓";
    btn.append(name, check);
    btn.addEventListener("click", async () => {
      const res = await chrome.runtime.sendMessage({
        type: "copy-format",
        formatId,
      });
      if (res?.ok) {
        btn.classList.add("done");
        setTimeout(() => window.close(), 350);
      } else {
        document.getElementById("copyError").hidden = false;
      }
    });
    list.appendChild(btn);
  };
  for (let def of menuDefinition) {
    if (settings[def.key] ?? true) {
      addButton(def.key, menuTitle(def.key, settings, labels));
    }
  }
  for (let custom of getCustoms()) {
    if (custom.visible && isCustomDefined(custom)) {
      addButton(custom.id, custom.name || msg("customDefaultName"));
    }
  }
};
buildCopyList();

// ---- Settings: format and escape checkboxes ----
for (let id of [...builtinKeys, ...escapeKeyList]) {
  const input = document.getElementById(id);
  if (!input) continue;
  const fallback = id.startsWith("esc") ? false : true;
  input.checked = settings[id] ?? fallback;
  input.addEventListener("change", async (event) => {
    // B3 fix: wait until the new value is actually stored before asking
    // the background to rebuild the menus, otherwise it may read the
    // old value and rebuild with stale settings.
    settings[id] = event.target.checked;
    await chrome.storage.sync.set({ [id]: event.target.checked });
    await chrome.runtime.sendMessage({ type: "update-menus" });
    buildCopyList();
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

// ---- Settings: primary format (used by the keyboard shortcut) ----
const primarySelect = document.getElementById("primaryFormat");
const buildPrimaryOptions = () => {
  const current = primarySelect.value || settings.primaryFormat || "chkTitleURL";
  primarySelect.textContent = "";
  for (let def of menuDefinition) {
    const opt = document.createElement("option");
    opt.value = def.key;
    opt.textContent = def.title;
    primarySelect.appendChild(opt);
  }
  for (let custom of getCustoms()) {
    if (isCustomDefined(custom)) {
      const opt = document.createElement("option");
      opt.value = custom.id;
      opt.textContent = custom.name || msg("customDefaultName");
      primarySelect.appendChild(opt);
    }
  }
  // Fall back to Title URL when the stored choice no longer exists.
  primarySelect.value = [...primarySelect.options].some((o) => o.value === current)
    ? current
    : "chkTitleURL";
};
buildPrimaryOptions();
primarySelect.addEventListener("change", async () => {
  settings.primaryFormat = primarySelect.value;
  await chrome.storage.sync.set({ primaryFormat: primarySelect.value });
});

// ---- Settings: shortcut assignment display ----
{
  const keyEl = document.getElementById("shortcutKey");
  try {
    const commands = await chrome.commands.getAll();
    const mine = commands.find((c) => c.name === "copy-primary");
    keyEl.textContent = mine?.shortcut || msg("shortcutUnassigned");
  } catch {
    keyEl.textContent = msg("shortcutUnassigned");
  }
}

// ---- Settings: custom format editors ----
const SAMPLE = { title: "Example Title", url: "https://example.com/page" };
const presetLabelKeys = {
  scrapbox: "presetScrapbox",
  oneline: "presetOneline",
  tab: "presetTab",
};
const buildCustomEditors = () => {
  const wrap = document.getElementById("customEditors");
  wrap.textContent = "";
  getCustoms().forEach((custom, index) => {
    const slot = document.createElement("div");
    slot.className = "custom-slot";

    const head = document.createElement("label");
    head.className = "row";
    const headName = document.createElement("span");
    headName.className = "row-name custom-slot-title";
    headName.textContent = (msg("customDefaultName") || "Custom format") + " " + (index + 1);
    const switchSpan = document.createElement("span");
    switchSpan.className = "switch";
    const visibleInput = document.createElement("input");
    visibleInput.type = "checkbox";
    visibleInput.checked = custom.visible;
    const track = document.createElement("span");
    track.className = "track";
    switchSpan.append(visibleInput, track);
    head.append(headName, switchSpan);
    slot.appendChild(head);

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "custom-name";
    nameInput.placeholder = msg("customNamePlaceholder");
    nameInput.value = custom.name;
    slot.appendChild(nameInput);

    const templateInput = document.createElement("textarea");
    templateInput.className = "custom-template";
    templateInput.rows = 2;
    templateInput.placeholder = msg("customTemplatePlaceholder");
    templateInput.value = custom.template;
    slot.appendChild(templateInput);

    const preview = document.createElement("div");
    preview.className = "custom-preview";
    const previewLabel = document.createElement("span");
    previewLabel.textContent = msg("customPreviewLabel");
    const previewText = document.createElement("code");
    preview.append(previewLabel, previewText);
    slot.appendChild(preview);
    const syncPreview = () => {
      previewText.textContent = applyTemplate(
        templateInput.value,
        SAMPLE.title,
        SAMPLE.url
      );
    };
    syncPreview();

    const persist = async () => {
      const slots = getCustoms();
      slots[index] = {
        id: custom.id,
        name: nameInput.value,
        template: templateInput.value,
        visible: visibleInput.checked,
      };
      customFormats = slots;
      await saveCustoms();
    };
    nameInput.addEventListener("change", persist);
    templateInput.addEventListener("change", persist);
    templateInput.addEventListener("input", syncPreview);
    visibleInput.addEventListener("change", persist);

    const actions = document.createElement("div");
    actions.className = "custom-actions";
    const exLabel = document.createElement("span");
    exLabel.className = "example-label";
    exLabel.textContent = msg("customExampleLabel");
    actions.appendChild(exLabel);
    for (let preset of customPresets) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mini-btn";
      btn.textContent = msg(presetLabelKeys[preset.id]);
      btn.addEventListener("click", async () => {
        templateInput.value = preset.template;
        if (!nameInput.value) {
          nameInput.value = msg(presetLabelKeys[preset.id]);
        }
        syncPreview();
        await persist();
      });
      actions.appendChild(btn);
    }
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "mini-btn clear-btn";
    clearBtn.textContent = msg("customClear");
    clearBtn.addEventListener("click", async () => {
      nameInput.value = "";
      templateInput.value = "";
      syncPreview();
      await persist();
    });
    actions.appendChild(clearBtn);
    slot.appendChild(actions);

    wrap.appendChild(slot);
  });
};
buildCustomEditors();

// Links
const links = document.getElementsByTagName("a");
for (let link of links) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: link.href });
  });
}
