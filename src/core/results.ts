import type { ActionEntry, ActionId } from './actions'
import { type Keyword, keywordHost, keywordUrl } from './keywords'
import { type LearnedPage, promotedPage } from './learned'
import { type Highlight, highlightRanges, matchScore } from './match'
import type { ParsedQuery, Scope } from './query'
import { bareUrl, pageKey } from './url'

export type { Highlight } from './match'
export { pageKey } from './url'

export interface TabEntry {
  tabId: number
  windowId: number
  index: number
  pinned: boolean
  /** False for sleeping tabs, including Helium's hibernated pins. */
  loaded: boolean
  title: string
  url: string
  lastAccessed: number
  /** The tab's icon as a data: image, set only where showing it needs no request. */
  icon?: string
  /** Playing sound; a muted tab can be too. */
  audible?: boolean
  muted?: boolean
}

export interface HistoryEntry {
  title: string
  url: string
  visitCount: number
  lastVisitTime: number
}

export interface BookmarkEntry {
  id: string
  title: string
  url: string
  /** When it was bookmarked, for the newest first in the bookmarks scope. */
  dateAdded?: number
}

export interface ClosedEntry {
  sessionId: string
  title: string
  url: string
}

export interface SourceData {
  tabs: readonly TabEntry[]
  history: readonly HistoryEntry[]
  bookmarks: readonly BookmarkEntry[]
  closed: readonly ClosedEntry[]
  /** The actions available right now, in display order. */
  actions: readonly ActionEntry[]
}

interface Highlighted {
  highlights?: readonly Highlight[]
}

export type Result =
  | { kind: 'search'; id: string; query: string }
  | { kind: 'url'; id: string; url: string }
  /**
   * Offers a keyword's chip; `url` is the site, for its icon. `listed` when it
   * comes from the "@" list rather than being typed out.
   */
  | { kind: 'keyword'; id: string; keyword: Keyword; url: string; listed?: boolean }
  /** Sends `query` to a keyword's site, or opens the site when it's empty. */
  | { kind: 'site'; id: string; keyword: Keyword; query: string; url: string }
  /** Offers a scope's chip, from the "@" list. */
  | { kind: 'scope'; id: string; scope: Scope }
  | ({
      kind: 'tab'
      id: string
      tabId: number
      windowId: number
      title: string
      url: string
    } & Highlighted)
  | ({ kind: 'history'; id: string; title: string; url: string } & Highlighted)
  | ({ kind: 'bookmark'; id: string; title: string; url: string } & Highlighted)
  | { kind: 'closed'; id: string; sessionId: string; title: string; url: string }
  | ({
      kind: 'action'
      id: string
      action: ActionId
      title: string
      hint: string
      windowId?: number
    } & Highlighted)

export type SectionId =
  | 'scopes'
  | 'keywords'
  | 'top'
  | 'tabs'
  | 'history'
  | 'bookmarks'
  | 'closed'
  | 'actions'

export interface Section {
  id: SectionId
  results: Result[]
}

export interface BuildOptions {
  sources: { tabs: boolean; history: boolean; bookmarks: boolean; recentlyClosed: boolean }
  /** The tab Aloft is open in; listing it would only offer to switch to itself. */
  hostTabId: number | undefined
  /** Pins already have their own row then, so the empty list leaves them out. */
  pinnedRowShown: boolean
  /** The keyword the input names exactly, offered above the other results. */
  offeredKeyword?: Keyword
  /** Keywords listed above everything else while "@" is typed; this replaces the offer. */
  listedKeywords?: readonly Keyword[]
  /** Scopes listed above the keywords while "@" is typed. */
  listedScopes?: readonly Scope[]
  /** Pages picked before for what's typed, strongest first (`learnedPages`). */
  learned?: readonly LearnedPage[]
  now: number
}

// Small enough that every section stays visible without scrolling.
const LIMITS = { tabs: 4, history: 5, bookmarks: 3, emptyTabs: 5, closed: 3 } as const
// A scope has the whole list to itself, so it can scroll.
const SCOPED_LIMIT = 50

const DAY = 24 * 60 * 60 * 1000

// A page picked before for the same text rises within its section by up to
// this much, about one word-start match.
const MAX_LIFT = 3

/**
 * The address as rows show it: no scheme, no www, no slash after a bare host,
 * and the path's escapes as the characters they stand for, as the address bar
 * shows them. The host stays as it is, so a lookalike can't pass for a site.
 */
export function displayUrl(url: string): string {
  const bare = bareUrl(url).replace(/^([^/?#]+)\/$/, '$1')
  const at = bare.search(/[/?#]/)
  return at === -1 ? bare : bare.slice(0, at) + readable(bare.slice(at))
}

// Characters that would hide or reorder the text around them stay escaped.
const UNSAFE = /[\p{Cc}\p{Cf}]/u

function readable(rest: string): string {
  try {
    const decoded = decodeURIComponent(rest)
    return UNSAFE.test(decoded) ? rest : decoded
  } catch {
    return rest
  }
}

/**
 * The letter on a page's tile when the browser has no icon for it: the
 * title's first letter or digit, skipping punctuation and emoji, else the host's.
 */
export function tileLetter(title: string, url: string): string {
  const letter = /[\p{L}\p{N}]/u
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./i, '')
  } catch {}
  return (title.match(letter)?.[0] ?? host.match(letter)?.[0] ?? '').toLocaleUpperCase()
}

// Frequently and recently visited pages win ties between equally good matches.
function frecency(entry: HistoryEntry, now: number): number {
  const age = now - entry.lastVisitTime
  const recency = age < DAY ? 2 : age < 7 * DAY ? 1 : 0
  return Math.log2(1 + entry.visitCount) + recency
}

function ranked<T>(items: readonly T[], score: (item: T) => number | null, limit: number): T[] {
  return items
    .flatMap((item) => {
      const s = score(item)
      return s === null ? [] : [{ item, s }]
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ item }) => item)
}

export const tabResult = (t: TabEntry): Extract<Result, { kind: 'tab' }> => ({
  kind: 'tab',
  id: `tab:${t.tabId}`,
  tabId: t.tabId,
  windowId: t.windowId,
  title: t.title,
  url: t.url,
})

export function buildSections(
  query: ParsedQuery,
  data: SourceData,
  options: BuildOptions,
): Section[] {
  const { sources, hostTabId, now } = options
  const tabs = sources.tabs ? data.tabs.filter((t) => t.tabId !== hostTabId) : []

  if (query.kind === 'actions') {
    const terms = query.text.toLowerCase().split(/\s+/).filter(Boolean)
    // Stable sort: equal scores keep the display order.
    const matched =
      terms.length === 0
        ? data.actions
        : ranked(data.actions, (a) => matchScore(terms, a.label, a.keywords), data.actions.length)
    return compact([
      {
        id: 'actions',
        results: matched.map((a) => ({
          kind: 'action',
          id: a.windowId === undefined ? `action:${a.id}` : `action:${a.id}:${a.windowId}`,
          action: a.id,
          windowId: a.windowId,
          title: a.label,
          hint: a.hint,
          highlights: highlightRanges(terms, a.label),
        })),
      },
    ])
  }

  if (query.kind === 'empty') {
    const recentTabs = tabs
      .filter((t) => !(options.pinnedRowShown && t.pinned))
      .sort((a, b) => b.lastAccessed - a.lastAccessed)
      .slice(0, LIMITS.emptyTabs)
    const closed = sources.recentlyClosed ? data.closed.slice(0, LIMITS.closed) : []
    return compact([
      { id: 'tabs', results: recentTabs.map(tabResult) },
      {
        id: 'closed',
        results: closed.map((c) => ({ kind: 'closed', id: `closed:${c.sessionId}`, ...c })),
      },
    ])
  }

  if (query.kind === 'keyword') {
    const { keyword, text, terms } = query
    const host = keywordHost(keyword)
    const onSite = (pageUrl: string) => {
      try {
        const page = new URL(pageUrl).hostname.replace(/^www\./, '')
        return page === host || page.endsWith(`.${host}`)
      } catch {
        return false
      }
    }
    const history =
      sources.history && terms.length > 0
        ? ranked(
            dedupe(data.history.filter((h) => onSite(h.url))),
            (h) => {
              const score = matchScore(terms, h.title, h.url)
              return score === null ? null : score * 2 + frecency(h, now)
            },
            LIMITS.history,
          )
        : []
    return compact([
      {
        id: 'top',
        results: [
          { kind: 'site', id: 'site', keyword, query: text, url: keywordUrl(keyword, text) },
        ],
      },
      { id: 'history', results: history.map((h) => historyResult(h, terms)) },
    ])
  }

  const hostUrl = data.tabs.find((t) => t.tabId === hostTabId)?.url
  // The page Aloft is open over is never worth learning towards: opening it
  // again would only duplicate it.
  const learned = (options.learned ?? []).filter(
    (p) => hostUrl === undefined || pageKey(p.url) !== pageKey(hostUrl),
  )
  const lifts = new Map(learned.map((p) => [pageKey(p.url), Math.min(p.score, MAX_LIFT)]))
  const lift = (pageUrl: string) => lifts.get(pageKey(pageUrl)) ?? 0

  // Learned pages join history, so a page found once by initials or a typo
  // the browser's own history search can't match keeps turning up.
  const candidates: HistoryEntry[] = [
    ...data.history,
    ...learned.map((p) => ({ title: p.title, url: p.url, visitCount: 0, lastVisitTime: 0 })),
  ]
  // As in the mixed list, the page Aloft is open over isn't offered again
  // from history or bookmarks.
  const notHost = (page: { url: string }) =>
    hostUrl === undefined || pageKey(page.url) !== pageKey(hostUrl)

  if (query.kind === 'scope') {
    const { scope, terms } = query
    if (!sources[scope]) return []
    // With nothing typed, the newest first. Otherwise ranked as in the mixed
    // list, learned pages lifted, but nothing goes above the rest: there's no
    // search row to go above, so the top row is already what Enter opens.
    const rank = <T extends { title: string; url: string }>(
      pages: readonly T[],
      newest: (page: T) => number,
      weigh = (score: number, _page: T) => score,
    ) =>
      ranked(
        pages,
        (page) => {
          if (terms.length === 0) return newest(page)
          const score = matchScore(terms, page.title, page.url)
          return score === null ? null : weigh(score + lift(page.url), page)
        },
        SCOPED_LIMIT,
      )
    const results: Result[] =
      scope === 'tabs'
        ? rank(tabs, (t) => t.lastAccessed).map((t) => ({
            ...tabResult(t),
            highlights: highlightRanges(terms, t.title),
          }))
        : scope === 'bookmarks'
          ? rank(uniquePages(data.bookmarks).filter(notHost), (b) => b.dateAdded ?? 0).map((b) =>
              bookmarkResult(b, terms),
            )
          : rank(
              dedupe(candidates.filter(notHost)),
              (h) => h.lastVisitTime,
              (score, h) => score * 2 + frecency(h, now),
            ).map((h) => historyResult(h, terms))
    return compact([{ id: scope, results }])
  }

  const { terms, text, url } = query
  const pick = learnedTopHit(promotedPage(learned), tabs, data.bookmarks, sources, terms)

  const top: Result[] = []
  const listed = options.listedKeywords ?? []
  const scopes = options.listedScopes ?? []
  const offered = listed.length > 0 ? undefined : options.offeredKeyword
  if (offered) {
    top.push({ kind: 'keyword', id: 'keyword', keyword: offered, url: keywordUrl(offered, '') })
  }
  // Above the address and the search: picking this page for this text before
  // is a clearer signal than what the text looks like.
  if (pick) top.push(pick)
  if (url) top.push({ kind: 'url', id: 'url', url })
  top.push({ kind: 'search', id: 'search', query: text })

  const pickKey = pick && 'url' in pick ? pageKey(pick.url) : undefined
  const matchedTabs = ranked(
    tabs.filter((t) => pick?.kind !== 'tab' || t.tabId !== pick.tabId),
    (t) => {
      const score = matchScore(terms, t.title, t.url)
      return score === null ? null : score + lift(t.url)
    },
    LIMITS.tabs,
  )
  const shown = new Set(matchedTabs.map((t) => pageKey(t.url)))
  // The page Aloft is open over isn't worth offering from history or
  // bookmarks either: Enter would only open it again.
  if (hostUrl) shown.add(pageKey(hostUrl))
  if (pickKey) shown.add(pickKey)

  const bookmarks = sources.bookmarks
    ? ranked(
        uniquePages(data.bookmarks).filter((b) => !shown.has(pageKey(b.url))),
        (b) => {
          const score = matchScore(terms, b.title, b.url)
          return score === null ? null : score + lift(b.url)
        },
        LIMITS.bookmarks,
      )
    : []
  for (const b of bookmarks) shown.add(pageKey(b.url))

  const history = sources.history
    ? ranked(
        dedupe(candidates.filter((h) => !shown.has(pageKey(h.url)))),
        (h) => {
          const score = matchScore(terms, h.title, h.url)
          return score === null ? null : score * 2 + frecency(h, now) + lift(h.url) * 2
        },
        LIMITS.history,
      )
    : []

  // A page that plainly starts with what's typed goes above the search, so
  // Enter opens it: an open tab or bookmark by its title, any page by its
  // site, as the address bar completes "gi" to github.com. History titles
  // don't count; "how to" shouldn't open a page read once. Never over an
  // address or a page picked here before, which already say what Enter does.
  const best =
    pick || url
      ? undefined
      : (matchedTabs.find((t) => startsWithTyped(text, t, true)) ??
        bookmarks.find((b) => startsWithTyped(text, b, true)) ??
        history.find((h) => startsWithTyped(text, h, false)))
  const isBest = (page: object) => page === best
  const tabsShown = matchedTabs.filter((t) => !isBest(t))
  const bookmarksShown = bookmarks.filter((b) => !isBest(b))
  const historyShown = history.filter((h) => !isBest(h))
  if (best) {
    const row: Result =
      'tabId' in best
        ? { ...tabResult(best), highlights: highlightRanges(terms, best.title) }
        : 'id' in best
          ? bookmarkResult(best, terms)
          : historyResult(best, terms)
    top.splice(top.length - 1, 0, row)
  }

  return compact([
    {
      id: 'scopes',
      results: scopes.map((scope) => ({ kind: 'scope', id: `scope:${scope}`, scope })),
    },
    {
      id: 'keywords',
      results: listed.map((k) => ({
        kind: 'keyword',
        id: `keyword:${k.id}`,
        keyword: k,
        url: keywordUrl(k, ''),
        listed: true,
      })),
    },
    { id: 'top', results: top },
    {
      id: 'tabs',
      results: tabsShown.map((t) => ({
        ...tabResult(t),
        highlights: highlightRanges(terms, t.title),
      })),
    },
    { id: 'history', results: historyShown.map((h) => historyResult(h, terms)) },
    { id: 'bookmarks', results: bookmarksShown.map((b) => bookmarkResult(b, terms)) },
  ])
}

// At least two characters, so a single letter still searches.
const MIN_BEST_MATCH = 2

function startsWithTyped(
  text: string,
  page: { title: string; url: string },
  byTitle: boolean,
): boolean {
  const typed = text.toLowerCase()
  if (typed.length < MIN_BEST_MATCH) return false
  if (byTitle && page.title.toLowerCase().startsWith(typed)) return true
  return !/\s/.test(typed) && bareUrl(page.url).toLowerCase().startsWith(typed)
}

const bookmarkResult = (b: BookmarkEntry, terms: readonly string[]): Result => ({
  kind: 'bookmark',
  id: `bookmark:${b.id}`,
  title: b.title,
  url: b.url,
  highlights: highlightRanges(terms, b.title),
})

/**
 * The row for a learned page at the top: its open tab when there is one, so
 * Enter switches to it, else its bookmark, else the page from history.
 */
function learnedTopHit(
  page: LearnedPage | undefined,
  tabs: readonly TabEntry[],
  bookmarks: readonly BookmarkEntry[],
  sources: BuildOptions['sources'],
  terms: readonly string[],
): Result | undefined {
  if (!page) return undefined
  const key = pageKey(page.url)
  const tab = tabs
    .filter((t) => pageKey(t.url) === key)
    .sort((a, b) => b.lastAccessed - a.lastAccessed)[0]
  if (tab) return { ...tabResult(tab), highlights: highlightRanges(terms, tab.title) }
  const bookmark = sources.bookmarks ? bookmarks.find((b) => pageKey(b.url) === key) : undefined
  if (bookmark) return bookmarkResult(bookmark, terms)
  if (!sources.history) return undefined
  return historyResult({ title: page.title, url: page.url, visitCount: 0, lastVisitTime: 0 }, terms)
}

const historyResult = (h: HistoryEntry, terms: readonly string[]): Result => ({
  kind: 'history',
  id: `history:${h.url}`,
  title: h.title,
  url: h.url,
  highlights: highlightRanges(terms, h.title),
})

// The browser's search and the full list both bring bookmarks, and one page
// can be bookmarked twice; it's listed once.
function uniquePages<T extends { url: string }>(entries: readonly T[]): T[] {
  const seen = new Set<string>()
  return entries.filter((entry) => {
    const key = pageKey(entry.url)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// History can hold the same page under several URLs (fragments, trailing
// slashes); keep the most visited one.
function dedupe(entries: readonly HistoryEntry[]): HistoryEntry[] {
  const byPage = new Map<string, HistoryEntry>()
  for (const entry of entries) {
    const key = pageKey(entry.url)
    const existing = byPage.get(key)
    if (!existing || entry.visitCount > existing.visitCount) byPage.set(key, entry)
  }
  return [...byPage.values()]
}

const compact = (sections: Section[]) => sections.filter((s) => s.results.length > 0)

export const flatten = (sections: readonly Section[]): Result[] =>
  sections.flatMap((s) => s.results)
