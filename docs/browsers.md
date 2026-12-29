# Browser support

Every feature has to work in every Tier 1 browser, or leave out a part on purpose, recorded here and covered by a test. How the code handles the differences: [architecture.md](architecture.md#browser-support).

## Tiers

| Tier                 | Browsers                                                     | Package                                                 | Tested                                                            |
| -------------------- | ------------------------------------------------------------ | ------------------------------------------------------- | ----------------------------------------------------------------- |
| **1: Chromium**      | Chrome, Helium, Brave, Edge, Vivaldi, Opera, Arc, Dia        | the Chrome zip (Chrome Web Store; Edge Add-ons planned) | e2e in Chromium and Helium; the others by hand before a release   |
| **1: Firefox**       | Firefox 140 (the current ESR) and newer                      | the Firefox zip (addons.mozilla.org)                    | e2e with Puppeteer (`tests/e2e-firefox`)                          |
| **2: Firefox forks** | Zen, LibreWolf, Floorp, Waterfox                             | the Firefox zip                                         | best-effort: bugs are fixed when they don't hurt a Tier 1 browser |
| **Not supported**    | Safari, Orion, mobile browsers, Tor Browser, Mullvad Browser | none                                                    | none                                                              |

Why some browsers aren't supported:

- **Safari and Orion** (WebKit) have no `history`, `bookmarks`, `search` or favicon APIs, which is most of what Aloft searches.
- **Mobile browsers** have no keyboard shortcuts (`commands`), which is how Aloft opens.
- **Tor Browser and Mullvad Browser** ask users not to install extensions, because each one makes them easier to fingerprint.

## What works where

"Unchecked" means not tried yet. Replace it with the result once someone has checked.

Ctrl+T opens Aloft only once someone gives it to Aloft's second shortcut on the browser's shortcuts page; extensions can't suggest it themselves.

| Browser          | Alt+Q     | Ctrl+T, once set | Favicons    | Pinned tabs        |
| ---------------- | --------- | ---------------- | ----------- | ------------------ |
| Chrome, Chromium | yes       | unchecked        | yes         | this window's pins |
| Helium           | yes       | yes              | yes         | persistent pins    |
| Edge             | yes       | unchecked        | yes         | this window's pins |
| Brave            | yes       | unchecked        | yes         | this window's pins |
| Vivaldi          | yes       | unchecked        | yes         | this window's pins |
| Opera            | unchecked | unchecked        | unchecked   | unchecked          |
| Arc, Dia         | unchecked | unchecked        | unchecked   | unchecked          |
| Firefox          | yes       | unchecked        | letter tile | this window's pins |

## Decided gaps

- **Firefox can't open some addresses:** it refuses to let an extension open `file:`, `about:`, `chrome:`, `data:` and similar addresses, so the Firefox build leaves those history entries and bookmarks out of results. Typed addresses with those schemes still show; opening one fails and Aloft closes. Bookmarklets (`javascript:`) are left out in every browser, since an extension can't run them.
- **Private windows:** Aloft runs there only once someone allows it in private windows. It has no `incognito` key, so the same Aloft serves both kinds of window. Each lists only its own kind's open and recently closed tabs, so a private tab never shows in an ordinary window, and nothing picked in a private window is learned. History and bookmarks are the browser's own, so they show in both. In Chromium browsers Aloft opens over web pages in a private window but not on its browser pages, like the new tab page: Chromium shows an extension's pages only in normal windows, so the palette's own tab would open in one, where what's typed and opened is kept. Firefox opens that tab in the private window. Checked in Chromium and Firefox (`private.spec.ts` in both e2e suites).
- **Firefox's own pages:** Firefox won't open about:preferences, about:addons, about:logins or its other privileged pages for an extension, so the `>` actions for the browser's history, downloads, bookmarks, passwords, extensions and settings pages aren't offered there. In Chromium browsers they open as `chrome://` pages, which every one of them serves; checked in Chrome and Helium, the others by hand.
- **Opening from Vimium C:** a key mapped there opens Aloft in its own tab, not over the page, in every browser: a message from another extension doesn't grant `activeTab`. In a private window Aloft isn't allowed in, the key does nothing, and in Chromium browsers it does nothing in any private window unless Aloft was already opened on that page. Checked with Vimium C in Chromium, Helium and Firefox 140 and 162.
- **Firefox favicons:** Firefox has no local favicon cache an extension can read. A tab's `favIconUrl` is nearly always the site's own address, and loading it would be a network request, so results get their letter tile. The exception is a page whose open tab holds its icon as a `data:` image (up to 16 KB): its rows and pin show that icon, since showing it fetches nothing.

## Chromium findings

- **Helium's `helium://` pages** open in a new tab, but an existing tab sent there asks for an outside app. Aloft opens them as `chrome://`, which Helium shows as the same page.
- **Copying from the overlay:** Chromium blocks `navigator.clipboard.writeText` in a cross-origin frame unless the page delegates it, so the overlay's frame carries `allow="clipboard-write *"`. It has to be `*`: with `use_dynamic_url` the frame's `src` isn't the origin the palette loads at, so `allow="clipboard-write"` alone matches nothing. The wildcard reaches only the document in that one frame. No permission is needed. Closing the palette's own tab straight after the write can lose it, so the palette waits a moment after copying before it closes.

## Firefox findings

From a prototype build run in Firefox 160:

- **The overlay frame has no `tabs`, `history`, `bookmarks` or `sessions`.** Firefox gives an extension page inside a website's iframe only content-script APIs. The Firefox build relays these calls through the background ([architecture.md](architecture.md#the-palette-runs-in-an-iframe)).
- **A strict page CSP doesn't block the overlay:** with `frame-src 'none'` the frame still loads.
- **Copying needs no permission**, from the overlay frame or from the palette's own tab.
- **No `_favicon` cache**, so the favicon gap below applies.
- **Manifest:** Firefox needs `browser_specific_settings.gecko` with an id, `strict_min_version` and `data_collection_permissions: { required: ["none"] }`. The Chromium-only keys (`minimum_chrome_version`, `favicon`, `use_dynamic_url`) stay out of it.
- **Testing:** Puppeteer installs the extension with `installExtension` over WebDriver BiDi. Reaching `moz-extension://` pages needs `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` in Firefox's environment, and a fixed internal id comes from the `extensions.webextensions.uuids` pref.

## The web demo

The demo on the product page ([demo.md](demo.md)) is an ordinary web page, not the extension, so the tiers above don't apply to it. Its end-to-end tests run in Chromium and Firefox, with a keyboard and on an emulated touch screen; Safari is unchecked. On touch screens there's no Alt key, so pins are tapped.

## Adding a browser or a feature

- A new feature lists, in its PR body, the browsers it was tested in.
- A gap goes in the tables above, with the reason, in the same PR that adds the feature.
- A browser difference is handled by checking that an API exists, or, for Firefox, in `platform/` behind `import.meta.env.FIREFOX`. Never by checking which browser it is.
