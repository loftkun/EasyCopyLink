// Pure formatting logic for EasyCopyLink.
// No chrome.* APIs here, so this file can be unit-tested with plain Node.js.

// Escape settings, organized as a hierarchy per format:
//   Markdown (escMd master)
//     title: escMdBrackets ([ ]), escMdSymbols (* _ `)
//     url:   escMdUrlParens (( ))
//   HTML (escHtml master)
//     escHtmlStruct (& < >), escHtmlQuotes (" ')
// A child only takes effect while its master is on. For backward
// compatibility with v1.3 and earlier, every setting defaults to OFF:
// output is byte-identical to the old versions unless the user opts in.
export const escapeKeys = [
  "escMd",
  "escMdBrackets",
  "escMdSymbols",
  "escMdUrlParens",
  "escHtml",
  "escHtmlStruct",
  "escHtmlQuotes",
];

export function normalizeTitle(title) {
  return String(title ?? "").replace(/\s+/g, " ").trim();
}

// struct: & < > (breaks the HTML structure when left raw)
// quotes: " ' (only strictly required inside the href attribute)
export function escapeHtml(value, options = {}) {
  let out = String(value);
  if (options.struct) {
    out = out
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
  if (options.quotes) {
    out = out.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  return out;
}

// brackets: \ [ ] (break the Markdown link syntax when left raw)
// symbols: ` * _ (do not break the link, but renderers may reinterpret
// them as markup inside the link text)
export function escapeMarkdownText(value, options = {}) {
  let out = String(value);
  if (options.brackets) {
    out = out.replace(/\\/g, "\\\\").replace(/\[/g, "\\[").replace(/\]/g, "\\]");
  }
  if (options.symbols) {
    out = out.replace(/([`*_])/g, "\\$1");
  }
  return out;
}

export function markdownUrl(url, options = {}) {
  const raw = String(url);
  if (!options.parens) {
    return raw;
  }
  // Spaces or angle brackets cannot appear in a bare Markdown destination.
  if (/[\s<>]/.test(raw)) {
    return "<" + raw.replace(/>/g, "%3E") + ">";
  }
  return raw.replace(/\(/g, "%28").replace(/\)/g, "%29");
}

function htmlAnchor(title, url, options) {
  const htmlOpts = {
    struct: options.escHtmlStruct,
    quotes: options.escHtmlQuotes,
  };
  return (
    '<a href="' + escapeHtml(url, htmlOpts) + '">' + escapeHtml(title, htmlOpts) + "</a>"
  );
}

// Returns { text, html } for the clipboard. html is null except for RichText.
// options carries the escape settings (masters + children); omitted means
// all off (legacy). A child takes effect only while its master is on.
export function formatLink(formatKey, rawTitle, rawUrl, options = {}) {
  const mdOn = !!options.escMd;
  const htmlOn = !!options.escHtml;
  const opts = {
    escMdBrackets: mdOn && !!options.escMdBrackets,
    escMdSymbols: mdOn && !!options.escMdSymbols,
    escMdUrlParens: mdOn && !!options.escMdUrlParens,
    escHtmlStruct: htmlOn && !!options.escHtmlStruct,
    escHtmlQuotes: htmlOn && !!options.escHtmlQuotes,
  };
  const title = normalizeTitle(rawTitle);
  const url = String(rawUrl ?? "");
  switch (formatKey) {
    case "chkTitle":
      return { text: title, html: null };
    case "chkURL":
      return { text: url, html: null };
    case "chkTitleURL":
      return { text: title + "\n" + url, html: null };
    case "chkHTML":
      return { text: htmlAnchor(title, url, opts), html: null };
    case "chkMarkdown":
      return {
        text:
          "[" +
          escapeMarkdownText(title, {
            brackets: opts.escMdBrackets,
            symbols: opts.escMdSymbols,
          }) +
          "](" +
          markdownUrl(url, { parens: opts.escMdUrlParens }) +
          ")",
        html: null,
      };
    case "chkRichText":
      return { text: title, html: htmlAnchor(title, url, opts) };
    default:
      return { text: null, html: null };
  }
}

// ---- Custom formats (v1.5) ----
// A custom format is { id, name, template }. The template is a plain
// string where {title} and {url} are substituted; there is no other
// syntax, and the HTML / Markdown escape settings do not apply (the
// template is the user's own intent). Slots are fixed so the context
// menu stays short: at most MAX_CUSTOM_FORMATS entries. Since v1.6 the
// on/off state and the display order of every format (built-in and
// custom) live in the formatList setting; see buildFormatList below.
export const MAX_CUSTOM_FORMATS = 3;

export const customPresets = [
  { id: "scrapbox", template: "[{title} {url}]" },
  { id: "oneline", template: "{title} {url}" },
  { id: "tab", template: "{title}\t{url}" },
  { id: "org", template: "[[{url}][{title}]]" },
  { id: "rst", template: "`{title} <{url}>`_" },
  { id: "bbcode", template: "[url={url}]{title}[/url]" },
];

export function applyTemplate(template, rawTitle, rawUrl) {
  const title = normalizeTitle(rawTitle);
  const url = String(rawUrl ?? "");
  return String(template ?? "")
    .replace(/\{title\}/g, () => title)
    .replace(/\{url\}/g, () => url);
}

// A custom format counts as defined when its template is not blank.
export function isCustomDefined(custom) {
  return !!custom && String(custom.template ?? "").trim() !== "";
}

export function formatCustom(custom, rawTitle, rawUrl) {
  if (!isCustomDefined(custom)) {
    return { text: null, html: null };
  }
  return { text: applyTemplate(custom.template, rawTitle, rawUrl), html: null };
}

export const menuDefinition = [
  { key: "chkTitle", title: "Title" },
  { key: "chkURL", title: "URL" },
  { key: "chkTitleURL", title: "Title URL" },
  { key: "chkHTML", title: "HTML" },
  { key: "chkMarkdown", title: "Markdown" },
  { key: "chkRichText", title: "RichText" },
];

// Menu titles for HTML / Markdown show the current escape state, so the
// user can see which behaviour a click will produce before choosing it.
// labels carries the localized words ({ on, off }); the background passes
// chrome.i18n.getMessage("escapeOn" / "escapeOff") so the menu follows
// the browser UI language. The default below is the Japanese wording.
export function menuTitle(key, settings = {}, labels = {}) {
  const onLabel = labels.on ?? "エスケープあり";
  const offLabel = labels.off ?? "エスケープなし";
  const def = menuDefinition.find((d) => d.key === key);
  if (!def) return key;
  if (key === "chkMarkdown") {
    const on =
      settings.escMd &&
      (settings.escMdBrackets || settings.escMdSymbols || settings.escMdUrlParens);
    return def.title + " " + (on ? onLabel : offLabel);
  }
  if (key === "chkHTML") {
    const on = settings.escHtml && (settings.escHtmlStruct || settings.escHtmlQuotes);
    return def.title + " " + (on ? onLabel : offLabel);
  }
  return def.title;
}

// ---- Unified format list (v1.6) ----
// Every format is an entry in one ordered list. Built-ins are
// read-only entries whose syntax is shown in the popup so users can
// base custom formats on them; custom formats are editable entries.
// builtinSyntax holds the template each built-in is built from, in
// the same {title} / {url} notation custom formats use. RichText is
// the exception: it writes two clipboard flavours, so it has no single
// template (null here) and is shown as reference code instead.
export const builtinSyntax = {
  chkTitle: "{title}",
  chkURL: "{url}",
  chkTitleURL: "{title}\n{url}",
  chkHTML: '<a href="{url}">{title}</a>',
  chkMarkdown: "[{title}]({url})",
  chkRichText: null,
};

// Reference display for RichText: what a copy puts on the clipboard.
export const richTextSyntax =
  'text/html: <a href="{url}">{title}</a>\ntext/plain: {title}';

// The template handed to a custom format when the user forks a
// built-in's syntax. RichText forks into its HTML part.
export function forkTemplate(formatKey) {
  if (formatKey === "chkRichText") return builtinSyntax.chkHTML;
  return builtinSyntax[formatKey] ?? null;
}

// Builds the v1.6 formatList (order + on/off for every format) from
// pre-v1.6 settings: built-ins in their fixed order with their chk*
// values, then the defined custom formats in slot order with their
// visible flags. Used for the onInstalled migration and as a fallback
// wherever formatList has not been stored yet.
export function buildFormatList(settings = {}) {
  const list = menuDefinition.map((def) => ({
    id: def.key,
    visible: settings[def.key] ?? true,
  }));
  for (let custom of settings.customFormats ?? []) {
    if (isCustomDefined(custom)) {
      list.push({ id: custom.id, visible: custom.visible ?? true });
    }
  }
  return list;
}
