# EasyCopyLink

## overview

This is a Chrome extension that allows you to copy a page link to the clipboard in various formats, from the right-click menu or from a popup.

It always copies the link of the page you are viewing (the page title and the page URL). Even when you right-click on a link, an image, or selected text, it copies the current page, not the individual link target.

When a copy succeeds, a check mark badge appears on the extension icon.

It works with Edge as well as Chrome.

## install

Please install from [chrome web store](https://chromewebstore.google.com/detail/easycopylink/bgilfgebpgfenjmenobinigndpommjke).

## screenshots

Right-click menu:

![](img/01.png)

The basic formats (Title / URL / Title URL):

![](img/02.png)

The formats that paste as links (HTML / Markdown / RichText):

![](img/03.png)

The popup. The Copy tab copies with one click, and the Settings tab manages all formats in one list:

![](img/04.png)

Feature list:

![](img/05.png)

The popup follows your browser language (English / Japanese).

## available formats

The built-in formats that can be copied are as follows:

- Title
- URL
- Title + newline + URL
- HTML
- Markdown
- RichText

"RichText" is a text with a link that can be clicked on to open in a browser, making it useful for pasting into chat rooms such as Slack.

## one list for all formats

The built-in formats and your custom formats are managed together in one list in the Settings tab of the popup. You can turn each format on or off and reorder the list. The right-click menu, the Copy tab, and the choices for the keyboard shortcut all follow the same order.

Each built-in format shows the syntax it is built from (for example `[{title}]({url})` for Markdown). That syntax can also be used as the starting point for a custom format of your own.

## popup and keyboard shortcut

Clicking the toolbar icon opens a popup with two tabs. The Copy tab copies in the format you click. The Settings tab holds the format list and the other settings.

You can also copy with a keyboard shortcut, using one format you choose in the settings. The key itself is assigned on the browser's shortcut settings page ( `chrome://extensions/shortcuts` ).

## custom formats

You can define up to 3 custom formats as templates that insert the title and the URL with `{title}` and `{url}`. Presets are available to start from (Scrapbox, one-line, tab-separated, org-mode, reStructuredText, and BBCode). A preview with a sample title and URL is shown while you edit.

## escaping (optional)

For HTML and Markdown, you can optionally escape special characters in the title and the URL (for example `[` `]` in Markdown, or `&` `<` `>` in HTML). Escaping is off by default, so the output is exactly the same as in previous versions unless you turn it on in the settings. The right-click menu shows the current state next to HTML and Markdown (for example, "Escape off").

## Notes

This extension does not work on special pages as followings, due to the functional limitations of the Chrome extension API ( `chrome.scripting.executeScript` ).

- Chrome settings page ( `chrome://` )
- Chrome Web Store ( `https://chromewebstore.google.com` )
