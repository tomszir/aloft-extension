import { type Browser, browser } from 'wxt/browser'
import { openAloft } from './overlay'

// Vimium C in Firefox Add-ons, the Chrome Web Store and Edge Add-ons. The
// browser vouches for a sender's id, so nothing else can pass as it.
const VIMIUM_C = [
  'vimium-c@gdh1995.cn',
  'hfjbmagddngcpeloejdejnfgbamkjaeg',
  'aibcglbfblnogfjhbcmmpobjhnomhcdo',
]

/** Vimium C wraps what its sendToExtension command sends: `{ from, count, data, … }`. */
function asksToOpen(message: unknown): boolean {
  return (
    typeof message === 'object' && message !== null && 'data' in message && message.data === 'open'
  )
}

async function openOnFocusedWindow(): Promise<void> {
  // Vimium C's background sends the message, so it names no tab. A key pressed
  // in a private window Aloft isn't allowed in must not open it in a normal
  // window behind: there Chromium reports a window without focus, and Firefox
  // fails to find one.
  const window = await browser.windows.getLastFocused({ populate: true }).catch(() => undefined)
  if (window?.focused) await openAloft(window.tabs?.find((tab) => tab.active))
}

export function answerOtherExtension(
  message: unknown,
  sender: Browser.runtime.MessageSender,
  sendResponse: (response: boolean) => void,
): void {
  if (!sender.id || !VIMIUM_C.includes(sender.id) || !asksToOpen(message)) return
  // Without an answer, Chromium reports an error that Vimium C shows on the page.
  sendResponse(true)
  void openOnFocusedWindow()
}

/** Lets a key mapped in Vimium C open Aloft (see README.md). */
export function serveOtherExtensions(): void {
  browser.runtime.onMessageExternal.addListener(answerOtherExtension)
}
