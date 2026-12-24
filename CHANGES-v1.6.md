# EasyCopyLink v1.6 changes

## New

- All formats now live in one list. Built-in formats (Title, URL, Title URL, HTML, Markdown, RichText) and custom formats share the same on/off switches and can be reordered; the context menu, the popup's Copy tab and the shortcut format choices all follow that order.
- Each built-in format shows the syntax it is built from (for example `<a href="{url}">{title}</a>` for HTML) in the Settings tab, read-only, with a button to start a custom format from that syntax. RichText is shown as reference code, since it writes two clipboard formats instead of a single template.
- Custom format presets are picked from a select box and now also include org-mode, reStructuredText and BBCode, next to Scrapbox, One line and Tab-separated.
- Existing settings are carried over: the list is built from the on/off choices and custom formats saved by earlier versions.

## Fixes

- Keep the "copied" toolbar badge visible for the full duration after quick repeat copies. The badge timer is now restarted on each successful copy instead of being cleared early by the previous copy's timer. (Includes a regression test contributed via pull request.)
- Settings tab layout: the Japanese UI term for formats was unified to the longer "フォーマット", which made a section heading wrap mid-word and pushed the shortcut label to three lines. Heading letter spacing was tightened so the heading stays on one line, and the shortcut command label was shortened and set smaller so it stays on one line next to the key chip.
