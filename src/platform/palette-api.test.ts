import { describe, expect, it, vi } from 'vitest'
import type { Browser } from 'wxt/browser'
import { fakeBrowser } from 'wxt/testing/fake-browser'
import { loadTabs } from './palette-api'

const tab = (id: number, incognito: boolean): Browser.tabs.Tab =>
  ({
    id,
    index: 0,
    windowId: incognito ? 2 : 1,
    incognito,
    status: 'complete',
    url: `https://example.com/${id}`,
    favIconUrl: 'data:image/png;base64,iVBORw0KGgo=',
  }) as Browser.tabs.Tab

describe('loadTabs', () => {
  it("keeps a private window's tabs to it, in both builds", async () => {
    vi.spyOn(fakeBrowser.tabs, 'query').mockImplementation(async () => [
      tab(1, false),
      tab(2, true),
    ])
    expect((await loadTabs(true)).map((t) => t.tabId)).toEqual([2])
    expect((await loadTabs()).map((t) => t.tabId)).toEqual([1])
  })
})
