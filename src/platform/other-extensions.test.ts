import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Browser } from 'wxt/browser'
import { fakeBrowser } from 'wxt/testing/fake-browser'
import { answerOtherExtension } from './other-extensions'
import { openAloft } from './overlay'

vi.mock('./overlay', () => ({ openAloft: vi.fn(async () => {}) }))

const VIMIUM_C = 'hfjbmagddngcpeloejdejnfgbamkjaeg'
const OPEN = { handler: 'message', from: 'Vimium C', count: 1, keyCode: 0, data: 'open' }
const active = { id: 2, active: true }

const focusWindow = (focused: boolean) => {
  fakeBrowser.windows.getLastFocused = vi.fn(
    async () => ({ focused, tabs: [{ id: 1, active: false }, active] }) as Browser.windows.Window,
  )
}

const send = async (message: unknown, id: string | undefined) => {
  const respond = vi.fn()
  answerOtherExtension(message, id === undefined ? {} : { id }, respond)
  await new Promise((done) => setTimeout(done))
  return respond
}

describe('answerOtherExtension', () => {
  beforeEach(() => {
    vi.mocked(openAloft).mockClear()
    focusWindow(true)
  })

  it.each([VIMIUM_C, 'aibcglbfblnogfjhbcmmpobjhnomhcdo', 'vimium-c@gdh1995.cn'])(
    'opens Aloft on the tab in use when Vimium C (%s) asks, and answers',
    async (id) => {
      const respond = await send(OPEN, id)
      expect(openAloft).toHaveBeenCalledExactlyOnceWith(active)
      expect(respond).toHaveBeenCalledExactlyOnceWith(true)
    },
  )

  it.each(['someone-else@example.com', undefined])('ignores any other sender (%s)', async (id) => {
    const respond = await send(OPEN, id)
    expect(openAloft).not.toHaveBeenCalled()
    expect(respond).not.toHaveBeenCalled()
  })

  it.each([undefined, null, 'open', {}, { data: 'close' }])(
    'ignores a message that asks for anything else (%j)',
    async (message) => {
      await send(message, VIMIUM_C)
      expect(openAloft).not.toHaveBeenCalled()
    },
  )

  it("stays closed when the window in use is one Aloft can't see", async () => {
    focusWindow(false)
    await send(OPEN, VIMIUM_C)
    // Firefox's answer in the same place.
    fakeBrowser.windows.getLastFocused = vi.fn(async () => {
      throw new Error('Invalid window')
    })
    await send(OPEN, VIMIUM_C)
    expect(openAloft).not.toHaveBeenCalled()
  })
})
