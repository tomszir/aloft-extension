# Chrome Web Store listing

The text and answers for the Web Store developer dashboard, kept here so they change with the features they describe. Fields are in the order the dashboard asks for them.

## Store listing

**Name:** Aloft – Command Bar for Tabs & History (from `extName` in `src/locales/en.yml`; the browser shows `extShortName`, Aloft)

**Summary** (from `extDescription`, at most 132 characters):

> A floating command bar for your tabs, history and bookmarks.

**Description:**

> Press Alt+Q and a search bar floats over the page you're on. Type to find what you need, press Enter, and you're there. Esc puts you back exactly where you were.
>
> ONE SEARCH FOR EVERYTHING
> Open tabs in every window, history, bookmarks and recently closed tabs, ranked together, with what matched marked in each result. Type an address to go straight to it, or anything else to search the web with your default search engine. Type @tabs, @bookmarks or @history to search just one of them.
>
> PINNED TABS, ONE KEY AWAY
> Your pinned tabs sit at the top of the bar. Alt+1 to Alt+9 opens them.
>
> ACTIONS
> Type > to close, reload, mute, pin, bookmark or duplicate the tab you're on, move it to another window, close duplicate or other tabs, or reopen a closed one. Or jump to your browser's history, downloads, bookmarks, passwords, extensions or settings, all without the mouse. Ctrl+K on any result opens a menu to close, move, pin or mute a tab, copy an address or remove a page from your history.
>
> LOOKS LIKE YOUR BROWSER, OR LIKE YOU WANT
> Light and dark follow your system, with built-in themes, or make your own: colors, corners, font and density, shared as a file if you like. The settings page shows a live preview of every change. Back up all your settings, themes and keywords to a file, and restore them anywhere.
>
> PRIVATE BY DESIGN
> Aloft makes no network requests and collects nothing. Your tabs, history and bookmarks are only read on your device, while the bar is open, and the bar runs in a frame that web pages can't read.
>
> CTRL+T, IF YOU LIKE
> Aloft needs no access to the sites you visit: its shortcut opens it over the page you're on. Prefer Ctrl+T to a blank tab? Give it to Aloft on your browser's shortcuts page; the first-run page shows how, and Alt+Q keeps working too.
>
> Made for Helium, and works in any Chromium browser. Open source: github.com/tomszir/aloft-extension

**Category:** Productivity → Tools

**Language:** English. The name and short description are also translated into every language in `src/locales/`; the long description above is English only, so the dashboard shows it for every language.

### Graphics

| Asset              | Size     | File                                                                |
| ------------------ | -------- | ------------------------------------------------------------------- |
| Store icon         | 128×128  | `public/icon/128.png`                                               |
| Screenshots        | 1280×800 | `docs/screenshots/1-pinned-and-tabs.png` … `5-themes.png`, in order |
| Small promo tile   | 440×280  | `assets/brand/promo-440x280.png`                                    |
| Marquee promo tile | 1400×560 | `docs/screenshots/marquee-1400x560.png`                             |

All of them are generated: the screenshots and marquee tile by `pnpm screenshots`, the icon and small tile by `pnpm brand`. The store's API can't update them, so when a release changes the screenshots, its publish run leaves a notice to upload them here by hand ([releasing.md](releasing.md#screenshots)).

### Additional fields

- **Official URL:** none
- **Homepage URL:** https://github.com/tomszir/aloft-extension
- **Support URL:** https://github.com/tomszir/aloft-extension/issues

## Privacy practices

**Single purpose:**

> Aloft is a command bar for finding and switching to tabs, history and bookmarks, and for acting on the current tab, from a search box that opens over the page.

**Permission justifications** (the same reasons as [permissions.md](permissions.md)):

| Permission  | Justification                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`      | Reads the titles and addresses of open tabs so they can be searched and switched to, and shows pinned tabs at the top of the bar. |
| `history`   | Searches the user's history for what they type.                                                                                   |
| `bookmarks` | Searches the user's bookmarks for what they type.                                                                                 |
| `sessions`  | Lists recently closed tabs and reopens the one the user picks.                                                                    |
| `search`    | Sends the typed text to the browser's default search engine when the user picks "Search the web".                                 |
| `storage`   | Saves the user's settings.                                                                                                        |
| `scripting` | Adds the frame that shows the command bar to the page the user is on, when they open Aloft.                                       |
| `activeTab` | Lets Aloft's keyboard shortcuts open it over the current page without access to any site.                                         |
| `favicon`   | Shows site icons from the browser's own icon cache, so no site is contacted for them.                                             |

**Remote code:** No, I am not using remote code. Everything Aloft runs is in the package.

**Data usage:** tick none of the data types. Aloft reads browsing history and tabs only on the device and never transmits them, which the store doesn't count as collecting. Then certify all three statements:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://github.com/tomszir/aloft-extension/blob/main/PRIVACY.md

## Distribution

- **Visibility:** Public
- **Regions:** All regions
