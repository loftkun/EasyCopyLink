import assert from "node:assert/strict";
import test from "node:test";

import {
  buildFormatList,
  builtinSyntax,
  richTextSyntax,
  forkTemplate,
  customPresets,
  applyTemplate,
} from "../src/format.js";

test("buildFormatList defaults to all built-ins visible, in fixed order", () => {
  const list = buildFormatList({});
  assert.deepEqual(
    list.map((e) => e.id),
    ["chkTitle", "chkURL", "chkTitleURL", "chkHTML", "chkMarkdown", "chkRichText"]
  );
  assert.ok(list.every((e) => e.visible === true));
});

test("buildFormatList carries over legacy on/off values", () => {
  const list = buildFormatList({ chkTitle: true, chkURL: false, chkMarkdown: false });
  assert.equal(list.find((e) => e.id === "chkURL").visible, false);
  assert.equal(list.find((e) => e.id === "chkMarkdown").visible, false);
  assert.equal(list.find((e) => e.id === "chkHTML").visible, true);
});

test("buildFormatList appends defined customs in slot order with their flags", () => {
  const list = buildFormatList({
    customFormats: [
      { id: "custom1", name: "A", template: "{title}", visible: false },
      { id: "custom2", name: "", template: "  ", visible: true },
      { id: "custom3", name: "C", template: "{url}", visible: true },
    ],
  });
  assert.deepEqual(list.slice(6), [
    { id: "custom1", visible: false },
    { id: "custom3", visible: true },
  ]);
});

test("built-in syntax display matches what formatLink builds", () => {
  assert.equal(builtinSyntax.chkTitle, "{title}");
  assert.equal(builtinSyntax.chkURL, "{url}");
  // Title URL is title + newline + URL, not a space.
  assert.equal(builtinSyntax.chkTitleURL, "{title}\n{url}");
  assert.equal(builtinSyntax.chkHTML, '<a href="{url}">{title}</a>');
  assert.equal(builtinSyntax.chkMarkdown, "[{title}]({url})");
  assert.equal(builtinSyntax.chkRichText, null);
  assert.match(richTextSyntax, /text\/html:/);
  assert.match(richTextSyntax, /text\/plain:/);
});

test("forkTemplate returns an editable template for every built-in", () => {
  assert.equal(forkTemplate("chkTitle"), "{title}");
  assert.equal(forkTemplate("chkMarkdown"), "[{title}]({url})");
  // RichText forks into its HTML part.
  assert.equal(forkTemplate("chkRichText"), '<a href="{url}">{title}</a>');
});

test("new presets produce the expected output", () => {
  const byId = Object.fromEntries(customPresets.map((p) => [p.id, p.template]));
  assert.equal(
    applyTemplate(byId.org, "My Title", "https://example.com/"),
    "[[https://example.com/][My Title]]"
  );
  assert.equal(
    applyTemplate(byId.rst, "My Title", "https://example.com/"),
    "`My Title <https://example.com/>`_"
  );
  assert.equal(
    applyTemplate(byId.bbcode, "My Title", "https://example.com/"),
    "[url=https://example.com/]My Title[/url]"
  );
});
