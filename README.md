# EasyCopyLink

## overview

This is a Chrome extension that allows you to copy a page link from the right-click menu to the clipboard in various formats.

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

Settings. You can turn each format on or off, so only the formats you use appear in the right-click menu:

![](img/04.png)

The settings popup follows your browser language (English / Japanese).

## available formats

The available formats that can be copied are as follows:

- Title
- URL
- Title + newline + URL
- HTML
- Markdown
- RichText

"RichText" is a text with a link that can be clicked on to open in a browser, making it useful for pasting into chat rooms such as Slack.

## escaping (optional)

For HTML and Markdown, you can optionally escape special characters in the title and the URL (for example `[` `]` in Markdown, or `&` `<` `>` in HTML). Escaping is off by default, so the output is exactly the same as in previous versions unless you turn it on in the settings. The right-click menu shows the current state next to HTML and Markdown (for example, "Escape off").

## Notes

This extension does not work on special pages as followings, due to the functional limitations of the Chrome extension API ( `chrome.scripting.executeScript` ).

- Chrome settings page ( `chrome://` )
- Chrome Web Store ( `https://chromewebstore.google.com` )
