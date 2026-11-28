import { describe, expect, it, vi } from 'vitest'
import type { Browser } from 'wxt/browser'
import { fakeBrowser } from 'wxt/testing/fake-browser'
import { loadRecentlyClosed, loadTabs } from './sources'

const tab = (id: number, incognito: boolean): Browser.tabs.Tab =>
  ({
    id,
    index: 0,
    windowId: incognito ? 2 : 1,
    pinned: false,
    highlighted: false,
    active: false,
    incognito,
    status: 'complete',
    discarded: false,
    title: `Tab ${id}`,
    url: `https://example.com/${id}`,
    sessionId: `s${id}`,
  }) as Browser.tabs.Tab

describe('sources', () => {
  it('lists the tabs of normal windows, or only those of private ones', async () => {
    vi.spyOn(fakeBrowser.tabs, 'query').mockImplementation(async () => [
      tab(1, false),
      tab(2, true),
    ])
    expect((await loadTabs()).map((t) => t.tabId)).toEqual([1])
    expect((await loadTabs(true)).map((t) => t.tabId)).toEqual([2])
  })

  it('lists tabs closed in normal windows, or only those closed in private ones', async () => {
    vi.spyOn(fakeBrowser.sessions, 'getRecentlyClosed').mockImplementation(async () => [
      { lastModified: 0, tab: tab(1, false) },
      { lastModified: 0, tab: tab(2, true) },
    ])
    expect((await loadRecentlyClosed()).map((t) => t.sessionId)).toEqual(['s1'])
    expect((await loadRecentlyClosed(true)).map((t) => t.sessionId)).toEqual(['s2'])
  })
})

const iconTab = (favIconUrl: string | undefined): Browser.tabs.Tab => ({
  id: 4,
  index: 0,
  windowId: 1,
  active: false,
  highlighted: false,
  pinned: false,
  incognito: false,
  frozen: false,
  selected: false,
  discarded: false,
  autoDiscardable: true,
  groupId: -1,
  lastAccessed: 0,
  status: 'complete',
  title: 'Notes',
  url: 'https://notes.test/',
  favIconUrl,
})

const iconOf = async (favIconUrl: string | undefined) => {
  vi.spyOn(fakeBrowser.tabs, 'query').mockImplementation(async () => [iconTab(favIconUrl)])
  const [entry] = await loadTabs()
  return entry?.icon
}

const PNG = 'data:image/png;base64,iVBORw0KGgo='

describe('loadTabs', () => {
  it.runIf(import.meta.env.FIREFOX)('keeps the icon a tab holds as a data: image', async () => {
    expect(await iconOf(PNG)).toBe(PNG)
  })

  it.runIf(import.meta.env.FIREFOX)(
    'leaves out icons that loading would fetch, and very large ones',
    async () => {
      expect(await iconOf('https://notes.test/favicon.ico')).toBeUndefined()
      expect(await iconOf('data:text/html,<p>hi</p>')).toBeUndefined()
      expect(await iconOf(`${PNG}${'A'.repeat(20_000)}`)).toBeUndefined()
      expect(await iconOf(undefined)).toBeUndefined()
    },
  )

  it.skipIf(import.meta.env.FIREFOX)(
    'never carries icons where the favicon cache has them',
    async () => {
      expect(await iconOf(PNG)).toBeUndefined()
    },
  )
})
