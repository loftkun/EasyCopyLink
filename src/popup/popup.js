import {
  menuDefinition,
  menuTitle,
  applyTemplate,
  customPresets,
  isCustomDefined,
  MAX_CUSTOM_FORMATS,
  builtinSyntax,
  richTextSyntax,
  forkTemplate,
  buildFormatList,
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
setText("authorLink", "authorX");
setText("tabBtnCopy", "tabCopy");
setText("tabBtnSettings", "tabSettings");
setText("primaryHeading", "primaryHeading");
setText("shortcutHeading", "shortcutHeading");
setText("shortcutNote", "shortcutNote");
setText("commandName", "commandCopyPrimary");
setText("customNote", "customNote");
setText("copyError", "copyFailed");
setText("copyEmpty", "copyEmpty");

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

// ---- Shared state ----
// v1.6: one ordered list (formatList) holds the order and the on/off
// state of every format. customFormats holds only the definitions
// ({ id, name, template }); the visible flag written alongside them
// mirrors formatList so older data stays readable.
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
  ...escapeKeyList,
  // Legacy per-format keys: only read so the fallback below can build
  // the same list the background migration would, when formatList has
  // not been stored yet.
  ...menuDefinition.map((def) => def.key),
  "customFormats",
  "primaryFormat",
  "formatList",
]);
let customFormats = settings.customFormats ?? [];
let formatList = settings.formatList ?? buildFormatList(settings);

const getCustoms = () => {
  // Normalize to fixed slots custom1..customN so editors are stable.
  const slots = [];
  for (let i = 0; i < MAX_CUSTOM_FORMATS; i++) {
    const id = "custom" + (i + 1);
    const found = customFormats.find((c) => c.id === id);
    slots.push(found ?? { id, name: "", template: "" });
  }
  return slots;
};
const entryOf = (id) => formatList.find((e) => e.id === id);
const isVisible = (id) => entryOf(id)?.visible ?? true;

const saveFormatList = async () => {
  await chrome.storage.sync.set({ formatList });
  await chrome.runtime.sendMessage({ type: "update-menus" });
  buildCopyList();
  buildPrimaryOptions();
};
const saveCustoms = async () => {
  customFormats = getCustoms().map((c) => ({ ...c, visible: isVisible(c.id) }));
  await chrome.storage.sync.set({ customFormats });
  await chrome.runtime.sendMessage({ type: "update-menus" });
  buildCopyList();
  buildPrimaryOptions();
};

// ---- Copy tab ----
// Lists the formats in formatList order, switched-on ones only, the
// same order as the context menu. Clicking one copies the active tab.
const buildCopyList = () => {
  const list = document.getElementById("copyList");
  list.textContent = "";
  const labels = { on: msg("escapeOn"), off: msg("escapeOff") };
  let shown = 0;
  const addButton = (formatId, label) => {
    shown++;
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
  for (let entry of formatList) {
    if (!entry.visible) continue;
    if (String(entry.id).startsWith("custom")) {
      const custom = getCustoms().find((c) => c.id === entry.id);
      if (isCustomDefined(custom)) {
        addButton(custom.id, custom.name || msg("customDefaultName"));
      }
    } else {
      addButton(entry.id, menuTitle(entry.id, settings, labels));
    }
  }
  document.getElementById("copyEmpty").hidden = shown > 0;
};

// ---- Settings: primary format (used by the keyboard shortcut) ----
const primarySelect = document.getElementById("primaryFormat");
const buildPrimaryOptions = () => {
  const current = primarySelect.value || settings.primaryFormat || "chkTitleURL";
  primarySelect.textContent = "";
  for (let entry of formatList) {
    if (String(entry.id).startsWith("custom")) {
      const custom = getCustoms().find((c) => c.id === entry.id);
      if (!isCustomDefined(custom)) continue;
      const opt = document.createElement("option");
      opt.value = custom.id;
      opt.textContent = custom.name || msg("customDefaultName");
      primarySelect.appendChild(opt);
    } else {
      const def = menuDefinition.find((d) => d.key === entry.id);
      if (!def) continue;
      const opt = document.createElement("option");
      opt.value = def.key;
      opt.textContent = def.title;
      primarySelect.appendChild(opt);
    }
  }
  // Fall back to Title URL when the stored choice no longer exists.
  primarySelect.value = [...primarySelect.options].some((o) => o.value === current)
    ? current
    : "chkTitleURL";
};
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

// ---- Settings: the unified format list ----
const SAMPLE = { title: "Example Title", url: "https://example.com/page" };
const presetLabelKeys = {
  scrapbox: "presetScrapbox",
  oneline: "presetOneline",
  tab: "presetTab",
  org: "presetOrg",
  rst: "presetRst",
  bbcode: "presetBbcode",
};
const slotRefs = [];

const makeSwitch = (checked, onChange) => {
  const label = document.createElement("label");
  label.className = "switch";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  const track = document.createElement("span");
  track.className = "track";
  label.append(input, track);
  input.addEventListener("change", () => onChange(input.checked));
  return label;
};

const makeHead = (entry, displayName) => {
  const head = document.createElement("div");
  head.className = "fmt-head";
  const name = document.createElement("span");
  name.className = "row-name fmt-name";
  name.textContent = displayName;
  const tools = document.createElement("span");
  tools.className = "fmt-tools";
  const index = formatList.findIndex((e) => e.id === entry.id);
  const up = document.createElement("button");
  up.type = "button";
  up.className = "mini-btn order-btn";
  up.textContent = "↑";
  up.title = msg("moveUp");
  up.disabled = index <= 0;
  const down = document.createElement("button");
  down.type = "button";
  down.className = "mini-btn order-btn";
  down.textContent = "↓";
  down.title = msg("moveDown");
  down.disabled = index >= formatList.length - 1;
  const move = async (delta) => {
    const i = formatList.findIndex((e) => e.id === entry.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= formatList.length) return;
    [formatList[i], formatList[j]] = [formatList[j], formatList[i]];
    await saveFormatList();
    refreshRowOrder();
  };
  up.addEventListener("click", () => move(-1));
  down.addEventListener("click", () => move(1));
  const toggle = makeSwitch(entry.visible, async (checked) => {
    entry.visible = checked;
    await saveFormatList();
  });
  tools.append(up, down, toggle);
  head.append(name, tools);
  return head;
};

// Re-append the row elements in the current formatList order. The
// elements themselves are kept, so editors keep their state.
const rowEls = new Map();
const refreshRowOrder = () => {
  const wrap = document.getElementById("formatRows");
  for (let entry of formatList) {
    const el = rowEls.get(entry.id);
    if (el) wrap.appendChild(el);
  }
  // Refresh the disabled state of the order buttons.
  formatList.forEach((entry, i) => {
    const el = rowEls.get(entry.id);
    if (!el) return;
    const [up, down] = el.querySelectorAll(".order-btn");
    if (up) up.disabled = i <= 0;
    if (down) down.disabled = i >= formatList.length - 1;
  });
};

// Escape sub-settings, rendered inside the HTML / Markdown rows so
// they travel with their format when the list is reordered.
const escRow = (id, codeText, fallback) => {
  const label = document.createElement("label");
  label.className = "row sub2";
  const name = document.createElement("span");
  name.className = "row-name";
  const code = document.createElement("code");
  code.textContent = codeText;
  name.appendChild(code);
  const sw = document.createElement("span");
  sw.className = "switch";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.id = id;
  input.checked = settings[id] ?? fallback;
  const track = document.createElement("span");
  track.className = "track";
  sw.append(input, track);
  label.append(name, sw);
  input.addEventListener("change", async () => {
    // B3 fix: store first, then ask the background to rebuild.
    settings[id] = input.checked;
    await chrome.storage.sync.set({ [id]: input.checked });
    await chrome.runtime.sendMessage({ type: "update-menus" });
    buildCopyList();
    syncEscapeChildren();
  });
  return label;
};
const escMasterRow = (id) => {
  const label = document.createElement("label");
  label.className = "row sub";
  const name = document.createElement("span");
  name.className = "row-name esc-master-label";
  name.textContent = msg("escapeTag");
  const sw = document.createElement("span");
  sw.className = "switch";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.id = id;
  input.checked = settings[id] ?? false;
  const track = document.createElement("span");
  track.className = "track";
  sw.append(input, track);
  label.append(name, sw);
  input.addEventListener("change", async () => {
    settings[id] = input.checked;
    await chrome.storage.sync.set({ [id]: input.checked });
    await chrome.runtime.sendMessage({ type: "update-menus" });
    buildCopyList();
    syncEscapeChildren();
  });
  return label;
};
const syncEscapeChildren = () => {
  const md = document.getElementById("escMd");
  const html = document.getElementById("escHtml");
  const mdBox = document.getElementById("mdEscapeChildren");
  const htmlBox = document.getElementById("htmlEscapeChildren");
  if (mdBox && md) mdBox.style.display = md.checked ? "" : "none";
  if (htmlBox && html) htmlBox.style.display = html.checked ? "" : "none";
};
const buildEscapeBlock = (formatKey) => {
  const block = document.createElement("div");
  if (formatKey === "chkHTML") {
    block.appendChild(escMasterRow("escHtml"));
    const children = document.createElement("div");
    children.id = "htmlEscapeChildren";
    children.append(
      escRow("escHtmlStruct", "& < >", false),
      escRow("escHtmlQuotes", "\" '", false)
    );
    block.appendChild(children);
  } else if (formatKey === "chkMarkdown") {
    block.appendChild(escMasterRow("escMd"));
    const children = document.createElement("div");
    children.id = "mdEscapeChildren";
    const capTitle = document.createElement("p");
    capTitle.className = "group-caption";
    capTitle.textContent = msg("groupTitle");
    const capUrl = document.createElement("p");
    capUrl.className = "group-caption";
    capUrl.textContent = "URL";
    children.append(
      capTitle,
      escRow("escMdBrackets", "[ ]", false),
      escRow("escMdSymbols", "* _ `", false),
      capUrl,
      escRow("escMdUrlParens", "( )", false)
    );
    block.appendChild(children);
  }
  return block;
};

// Read-only syntax display for built-ins, with a fork action that
// copies the syntax into an empty custom slot.
const buildSyntaxArea = (formatKey) => {
  const area = document.createElement("div");
  area.className = "syntax-area";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "link-btn";
  toggle.textContent = msg("syntaxLabel");
  const box = document.createElement("div");
  box.className = "syntax-box";
  box.hidden = true;
  const code = document.createElement("code");
  code.className = "syntax-code";
  code.textContent =
    formatKey === "chkRichText" ? richTextSyntax : builtinSyntax[formatKey];
  box.appendChild(code);
  // The escape note belongs only to the formats escapes apply to.
  const noteText =
    formatKey === "chkRichText"
      ? msg("richTextSyntaxNote")
      : formatKey === "chkHTML" || formatKey === "chkMarkdown"
        ? msg("syntaxNoteEscape")
        : "";
  if (noteText) {
    const note = document.createElement("p");
    note.className = "note syntax-note";
    note.textContent = noteText;
    box.appendChild(note);
  }
  const fork = document.createElement("button");
  fork.type = "button";
  fork.className = "mini-btn";
  fork.textContent = msg("forkCustom");
  const emptySlot = () => getCustoms().find((c) => !isCustomDefined(c));
  fork.disabled = !emptySlot();
  fork.addEventListener("click", async () => {
    const slot = emptySlot();
    if (!slot) return;
    const index = getCustoms().findIndex((c) => c.id === slot.id);
    const ref = slotRefs[index];
    if (!ref) return;
    ref.templateInput.value = forkTemplate(formatKey) ?? "";
    ref.syncPreview();
    await ref.persist();
  });
  box.appendChild(fork);
  toggle.addEventListener("click", () => {
    box.hidden = !box.hidden;
  });
  area.append(toggle, box);
  return area;
};

// The editor for one custom slot. Used inside the row of a defined
// custom format and, without a row head, for still-empty slots.
const buildCustomEditor = (custom, index) => {
  const slot = document.createElement("div");
  slot.className = "custom-editor";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "custom-name";
  nameInput.placeholder = msg("customNamePlaceholder");
  nameInput.value = custom.name;
  slot.appendChild(nameInput);

  const presetSelect = document.createElement("select");
  presetSelect.className = "select preset-select";
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = msg("customExampleLabel");
  presetSelect.appendChild(placeholder);
  for (let preset of customPresets) {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = msg(presetLabelKeys[preset.id]);
    presetSelect.appendChild(opt);
  }
  slot.appendChild(presetSelect);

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
    const wasDefined = isCustomDefined(getCustoms()[index]);
    const slots = getCustoms();
    slots[index] = {
      id: custom.id,
      name: nameInput.value,
      template: templateInput.value,
    };
    customFormats = slots;
    const nowDefined = isCustomDefined(slots[index]);
    let structural = false;
    if (nowDefined && !entryOf(custom.id)) {
      formatList.push({ id: custom.id, visible: true });
      structural = true;
    }
    if (!nowDefined && entryOf(custom.id)) {
      formatList = formatList.filter((e) => e.id !== custom.id);
      structural = true;
    }
    if (wasDefined !== nowDefined) structural = true;
    await saveCustoms();
    if (structural) {
      await chrome.storage.sync.set({ formatList });
      buildFormatRows();
    }
  };
  slotRefs[index] = { nameInput, templateInput, syncPreview, persist };
  nameInput.addEventListener("change", persist);
  templateInput.addEventListener("change", persist);
  templateInput.addEventListener("input", syncPreview);
  presetSelect.addEventListener("change", async () => {
    const preset = customPresets.find((p) => p.id === presetSelect.value);
    presetSelect.value = "";
    if (!preset) return;
    templateInput.value = preset.template;
    if (!nameInput.value) {
      nameInput.value = msg(presetLabelKeys[preset.id]);
    }
    syncPreview();
    await persist();
  });

  const actions = document.createElement("div");
  actions.className = "custom-actions";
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
  return slot;
};

const buildFormatRows = () => {
  const wrap = document.getElementById("formatRows");
  const slotWrap = document.getElementById("customSlotRows");
  wrap.textContent = "";
  slotWrap.textContent = "";
  rowEls.clear();
  slotRefs.length = 0;
  const customs = getCustoms();
  for (let entry of formatList) {
    const row = document.createElement("div");
    row.className = "fmt-row";
    if (String(entry.id).startsWith("custom")) {
      const custom = customs.find((c) => c.id === entry.id);
      if (!isCustomDefined(custom)) continue;
      const index = customs.findIndex((c) => c.id === entry.id);
      row.appendChild(
        makeHead(entry, custom.name || msg("customDefaultName"))
      );
      row.appendChild(buildCustomEditor(custom, index));
    } else {
      const def = menuDefinition.find((d) => d.key === entry.id);
      if (!def) continue;
      row.appendChild(makeHead(entry, def.title));
      if (entry.id === "chkHTML" || entry.id === "chkMarkdown") {
        row.appendChild(buildEscapeBlock(entry.id));
      }
      if (entry.id === "chkRichText") {
        const note = document.createElement("p");
        note.className = "rich-note";
        note.textContent = msg("richTextNote");
        row.appendChild(note);
      }
      row.appendChild(buildSyntaxArea(entry.id));
    }
    rowEls.set(entry.id, row);
    wrap.appendChild(row);
  }
  // Still-empty custom slots: editors without a row head, so a new
  // custom format can be created. They join formatList once defined.
  customs.forEach((custom, index) => {
    if (isCustomDefined(custom)) return;
    const block = document.createElement("div");
    block.className = "fmt-row fmt-slot";
    const title = document.createElement("div");
    title.className = "fmt-slot-title";
    title.textContent =
      (msg("customDefaultName") || "Custom format") + " " + (index + 1);
    block.appendChild(title);
    block.appendChild(buildCustomEditor(custom, index));
    slotWrap.appendChild(block);
  });
  syncEscapeChildren();
};
buildFormatRows();
buildCopyList();
buildPrimaryOptions();

// Links
const links = document.getElementsByTagName("a");
for (let link of links) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: link.href });
  });
}
