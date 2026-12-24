import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatLink,
  escapeHtml,
  escapeMarkdownText,
  markdownUrl,
  normalizeTitle,
  menuTitle,
  applyTemplate,
  formatCustom,
  isCustomDefined,
  customPresets,
  MAX_CUSTOM_FORMATS,
} from "../src/format.js";

const T = "Example Title";
const U = "https://example.com/page";
const ALL_ON = {
  escMd: true,
  escMdBrackets: true,
  escMdSymbols: true,
  escMdUrlParens: true,
  escHtml: true,
  escHtmlStruct: true,
  escHtmlQuotes: true,
};

test("basic formats are unchanged", () => {
  assert.equal(formatLink("chkTitle", T, U).text, "Example Title");
  assert.equal(formatLink("chkURL", T, U).text, U);
  assert.equal(formatLink("chkTitleURL", T, U).text, T + "\n" + U);
  assert.equal(
    formatLink("chkHTML", T, U).text,
    '<a href="https://example.com/page">Example Title</a>'
  );
  assert.equal(
    formatLink("chkMarkdown", T, U).text,
    "[Example Title](https://example.com/page)"
  );
  const rich = formatLink("chkRichText", T, U);
  assert.equal(rich.text, T);
  assert.equal(rich.html, '<a href="https://example.com/page">Example Title</a>');
});

test("default is no escaping, identical to v1.3 and earlier", () => {
  const html = formatLink("chkHTML", 'a<b>&"c"', "https://example.com/?a=1&b=2");
  assert.equal(html.text, '<a href="https://example.com/?a=1&b=2">a<b>&"c"</a>');
  const md = formatLink("chkMarkdown", "foo [bar] *baz*", "https://example.com/a_(b)");
  assert.equal(md.text, "[foo [bar] *baz*](https://example.com/a_(b))");
  const rich = formatLink("chkRichText", "<b>x</b>", U);
  assert.equal(rich.html, '<a href="https://example.com/page"><b>x</b></a>');
});

test("HTML escaping follows the master and struct/quotes settings", () => {
  const title = 'a<b>&"c\'d"';
  const url = "https://example.com/?a=1&b=2";
  // children without the master do nothing
  assert.equal(
    formatLink("chkHTML", title, url, { escHtmlStruct: true, escHtmlQuotes: true }).text,
    '<a href="https://example.com/?a=1&b=2">a<b>&"c\'d"</a>'
  );
  assert.equal(
    formatLink("chkHTML", title, url, { escHtml: true, escHtmlStruct: true }).text,
    '<a href="https://example.com/?a=1&amp;b=2">a&lt;b&gt;&amp;"c\'d"</a>'
  );
  assert.equal(
    formatLink("chkHTML", title, url, { escHtml: true, escHtmlQuotes: true }).text,
    '<a href="https://example.com/?a=1&b=2">a<b>&&quot;c&#39;d&quot;</a>'
  );
  assert.equal(
    formatLink("chkHTML", title, url, ALL_ON).text,
    '<a href="https://example.com/?a=1&amp;b=2">a&lt;b&gt;&amp;&quot;c&#39;d&quot;</a>'
  );
});

test("Markdown escaping follows the master and child settings", () => {
  const title = "foo [bar] *baz* _qux_ `code`";
  const parenUrl = "https://example.com/a_(b)";
  // children without the master do nothing
  assert.equal(
    formatLink("chkMarkdown", title, parenUrl, {
      escMdBrackets: true,
      escMdSymbols: true,
      escMdUrlParens: true,
    }).text,
    "[foo [bar] *baz* _qux_ `code`](https://example.com/a_(b))"
  );
  assert.equal(
    formatLink("chkMarkdown", title, U, { escMd: true, escMdBrackets: true }).text,
    "[foo \\[bar\\] *baz* _qux_ `code`](https://example.com/page)"
  );
  assert.equal(
    formatLink("chkMarkdown", title, U, { escMd: true, escMdSymbols: true }).text,
    "[foo [bar] \\*baz\\* \\_qux\\_ \\`code\\`](https://example.com/page)"
  );
  // URL parentheses are their own child setting now
  assert.equal(
    formatLink("chkMarkdown", title, parenUrl, { escMd: true, escMdUrlParens: true }).text,
    "[foo [bar] *baz* _qux_ `code`](https://example.com/a_%28b%29)"
  );
  assert.equal(
    formatLink("chkMarkdown", title, parenUrl, { escMd: true, escMdBrackets: true }).text,
    "[foo \\[bar\\] *baz* _qux_ `code`](https://example.com/a_(b))"
  );
});

test("Markdown url wrapping only applies when url parens escaping is on", () => {
  assert.equal(markdownUrl("https://example.com/a b"), "https://example.com/a b");
  assert.equal(
    markdownUrl("https://example.com/a b", { parens: true }),
    "<https://example.com/a b>"
  );
});

test("newlines in title are normalized", () => {
  assert.equal(normalizeTitle("line1\nline2\r\n  line3"), "line1 line2 line3");
  assert.equal(formatLink("chkTitle", "a\nb", U).text, "a b");
});

test("RichText html uses the same HTML escape settings", () => {
  const rich = formatLink("chkRichText", "<b>x</b>", U, {
    escHtml: true,
    escHtmlStruct: true,
  });
  assert.equal(
    rich.html,
    '<a href="https://example.com/page">&lt;b&gt;x&lt;/b&gt;</a>'
  );
  assert.equal(rich.text, "<b>x</b>");
});

test("menu titles show the escape state", () => {
  assert.equal(menuTitle("chkMarkdown", {}), "Markdown エスケープなし");
  // master off: children alone do not count
  assert.equal(
    menuTitle("chkMarkdown", { escMdBrackets: true }),
    "Markdown エスケープなし"
  );
  // master on but no child on: nothing is escaped, so still off
  assert.equal(menuTitle("chkMarkdown", { escMd: true }), "Markdown エスケープなし");
  assert.equal(
    menuTitle("chkMarkdown", { escMd: true, escMdUrlParens: true }),
    "Markdown エスケープあり"
  );
  assert.equal(menuTitle("chkHTML", {}), "HTML エスケープなし");
  assert.equal(
    menuTitle("chkHTML", { escHtml: true, escHtmlQuotes: true }),
    "HTML エスケープあり"
  );
  assert.equal(menuTitle("chkTitle", { escHtml: true }), "Title");
  assert.equal(menuTitle("chkRichText", {}), "RichText");
});

test("menu titles use the labels passed in (i18n)", () => {
  const en = { on: "Escape on", off: "Escape off" };
  assert.equal(menuTitle("chkMarkdown", {}, en), "Markdown Escape off");
  assert.equal(
    menuTitle("chkMarkdown", { escMd: true, escMdSymbols: true }, en),
    "Markdown Escape on"
  );
  assert.equal(
    menuTitle("chkHTML", { escHtml: true, escHtmlStruct: true }, en),
    "HTML Escape on"
  );
});

test("unknown format returns null text", () => {
  assert.equal(formatLink("chkNope", T, U).text, null);
});

test("custom format templates substitute title and url", () => {
  assert.equal(applyTemplate("[{title} {url}]", T, U), "[Example Title https://example.com/page]");
  assert.equal(applyTemplate("{title}\t{url}", T, U), "Example Title\thttps://example.com/page");
  assert.equal(applyTemplate("{title} / {title}", T, U), "Example Title / Example Title");
  // unknown placeholders are left as-is, and $ patterns in the title
  // are not treated as replacement patterns
  assert.equal(applyTemplate("{host} {title}", "a $& b", U), "{host} a $& b");
  // title is normalized like the built-in formats
  assert.equal(applyTemplate("{title}", "a\n  b", U), "a b");
  assert.equal(applyTemplate("", T, U), "");
});

test("custom format resolution", () => {
  const custom = { id: "custom1", name: "Scrapbox", template: "[{title} {url}]", visible: true };
  assert.equal(isCustomDefined(custom), true);
  assert.equal(isCustomDefined({ ...custom, template: "  " }), false);
  assert.equal(isCustomDefined(undefined), false);
  assert.equal(formatCustom(custom, T, U).text, "[Example Title https://example.com/page]");
  assert.equal(formatCustom(custom, T, U).html, null);
  assert.equal(formatCustom({ ...custom, template: "" }, T, U).text, null);
  assert.equal(formatCustom(undefined, T, U).text, null);
});

test("custom presets are defined and use both placeholders", () => {
  assert.ok(customPresets.length >= 3);
  assert.ok(MAX_CUSTOM_FORMATS >= 1);
  for (let preset of customPresets) {
    assert.ok(preset.template.includes("{title}"), preset.id);
    assert.ok(preset.template.includes("{url}"), preset.id);
  }
});

test("escape helpers", () => {
  assert.equal(escapeHtml(`&<>"'`, { struct: true, quotes: true }), "&amp;&lt;&gt;&quot;&#39;");
  assert.equal(escapeHtml(`&<>"'`, {}), `&<>"'`);
  assert.equal(escapeMarkdownText("[a](b)", { brackets: true }), "\\[a\\](b)");
  assert.equal(escapeMarkdownText("[a](b)", {}), "[a](b)");
  assert.equal(escapeMarkdownText("a*b_c`d", { symbols: true }), "a\\*b\\_c\\`d");
});
