import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { i18n } from '#i18n'
import { shortcutSlot, typesWithAlt } from '../../core/pinned'
import type { Chip } from '../../core/query'
import type { Result, Section, SectionId, TabEntry } from '../../core/results'
import type { Settings } from '../../core/settings'
import type { FaviconLoader } from '../favicon/favicon'
import { Icon } from '../icon/icon'
import { Kbd } from '../kbd/kbd'
import { Keyed } from '../keyed/keyed'
import { KeywordChip } from '../keyword-chip/keyword-chip'
import { slideHighlight } from '../motion/slide'
import { PinnedRow } from '../pinned-row/pinned-row'
import { ResultRow, SCOPE_TEXT } from '../result-row/result-row'
import { type MenuItem, TileMenu } from '../tile-menu/tile-menu'
import styles from './palette.module.css'

export type PalettePosition = 'upper-third' | 'center'
export type Move = 'next' | 'previous' | 'first' | 'last'

export interface PaletteProps {
  position: PalettePosition
  query: string
  chip: Chip | null
  sections: readonly Section[]
  activeId: string | undefined
  /** Resolves to null when the browser has no icon for the page. */
  favicon: FaviconLoader
  onQuery: (text: string) => void
  /** Tab in the input; true when it was used, to enter an offered keyword. */
  onTab?: () => boolean
  /** Backspace on an empty input or Esc while a chip is shown. */
  onLeaveChip: () => void
  onMove: (move: Move) => void
  onHover: (resultId: string) => void
  onActivate: (result: Result, shift: boolean) => void
  /** Closes an open tab's page; unset where nothing may be closed, like the settings preview. */
  onCloseTab?: (result: Extract<Result, { kind: 'tab' }>) => void
  /** The window Aloft is open in, so tabs from other windows can say so. */
  hostWindowId?: number | undefined
  onClose: () => void
  /** Off in the settings preview, so loading the page doesn't move focus into it. */
  autofocus?: boolean
  /** Where Enter opens a page; unset where it always opens in place, so rows offer no choice. */
  enterOpensIn?: Settings['enterOpensIn']
  /** Shown as a row; empty hides it. */
  pins: readonly TabEntry[]
  /** Alt+1–9 targets, which also work while a query hides the row. */
  pinShortcuts: readonly TabEntry[]
  onOpenPin: (pin: TabEntry) => void
  onMovePin: (pin: TabEntry, direction: 'left' | 'right') => void
  /** Moves a dragged pin to a position in the row. Without it, pins can't be dragged. */
  onReorderPin?: (pin: TabEntry, position: number) => void
  onUnpin: (pin: TabEntry) => void
  /** What a row's menu offers; unset, or empty for a row, where there's none. */
  menuFor?: (result: Result) => MenuItem[]
  /** The version Aloft was updated to, while that's still news; offered in the footer. */
  whatsNew?: string | undefined
  onWhatsNew?: () => void
}

const RESULTS_ID = 'al-results'

const SECTION_LABEL: Record<SectionId, (() => string) | undefined> = {
  scopes: () => i18n.t('sectionScopes'),
  keywords: () => i18n.t('sectionKeywords'),
  top: undefined,
  tabs: () => i18n.t('sectionOpenTabs'),
  history: () => i18n.t('sectionHistory'),
  bookmarks: () => i18n.t('sectionBookmarks'),
  closed: () => i18n.t('sectionRecentlyClosed'),
  actions: () => i18n.t('sectionActions'),
}

// The OS decides how shortcuts are written and which modifier is the usual one.
const isMac = /mac/i.test(navigator.platform)
const MENU_KEY = isMac ? '⌘K' : 'Ctrl+K'
// By code too, so the key works where K types another letter.
const isMenuKey = (event: KeyboardEvent) =>
  (event.key.toLowerCase() === 'k' || event.code === 'KeyK') &&
  (isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
  !event.altKey &&
  !event.shiftKey

const MOVES: Record<string, Move> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  PageDown: 'last',
  PageUp: 'first',
}

export function Palette(props: PaletteProps) {
  let input: HTMLInputElement | undefined
  let panel: HTMLDivElement | undefined
  const autofocus = () => {
    if (props.autofocus ?? true) input?.focus()
  }
  onMount(autofocus)
  // A frame can't give itself focus: over a page, the input only gets it once
  // the overlay focuses the frame. Focus left on a tile is kept.
  const onWindowFocus = () => {
    if (document.activeElement === null || document.activeElement === document.body) autofocus()
  }
  window.addEventListener('focus', onWindowFocus)
  onCleanup(() => window.removeEventListener('focus', onWindowFocus))

  // aria-activedescendant needs stable, valid ids; result ids contain URLs.
  const optionIds = createMemo(() => {
    const ids = new Map<string, string>()
    for (const section of props.sections) {
      for (const result of section.results) ids.set(result.id, `al-option-${ids.size}`)
    }
    return ids
  })
  const keyword = () => (typeof props.chip === 'object' ? props.chip : null)
  const scope = () =>
    typeof props.chip === 'string' && props.chip !== 'actions' ? SCOPE_TEXT[props.chip] : undefined
  const placeholder = () => {
    const k = keyword()
    if (k)
      return k.kind === 'ask' ? i18n.t('keywordAsk', [k.name]) : i18n.t('keywordSearch', [k.name])
    if (props.chip === 'actions') return i18n.t('placeholderActions')
    return scope()?.search() ?? i18n.t('palettePlaceholder')
  }
  const activeResult = createMemo(() =>
    props.sections.flatMap((s) => s.results).find((r) => r.id === props.activeId),
  )

  // The selection slides from the row it was on when it moves through the same
  // results. When the results change under it, it just appears on the new row:
  // sliding on every keystroke would only make typing feel slower.
  let fromRow: HTMLElement | undefined
  createEffect(
    on([() => props.activeId, () => props.query, () => props.chip], ([id], previous) => {
      const row = id ? document.getElementById(optionIds().get(id) ?? '') : null
      const from = fromRow
      fromRow = row ?? undefined
      const sameResults =
        previous !== undefined && previous[1] === props.query && previous[2] === props.chip
      if (!row || !from || from === row || !from.isConnected || !sameResults) return
      slideHighlight(from, row, '--al-duration-select')
    }),
  )

  // Number badges appear only while Alt is held, like the browser's own
  // access-key hints, so the row stays calm the rest of the time.
  const [altHeld, setAltHeld] = createSignal(false)
  // AltGr types characters, though Windows reports it as Ctrl+Alt.
  const trackAlt = (event: KeyboardEvent) =>
    setAltHeld(event.altKey && !event.ctrlKey && !event.metaKey)
  const releaseAlt = () => setAltHeld(false)
  window.addEventListener('keydown', trackAlt)
  window.addEventListener('keyup', trackAlt)
  window.addEventListener('blur', releaseAlt)
  onCleanup(() => {
    window.removeEventListener('keydown', trackAlt)
    window.removeEventListener('keyup', trackAlt)
    window.removeEventListener('blur', releaseAlt)
  })

  const [menu, setMenu] = createSignal<{
    label: string
    items: MenuItem[]
    x: number
    y: number
  }>()
  const closeMenu = () => {
    setMenu(undefined)
    input?.focus()
  }
  const rowMenu = (result: Result) => props.menuFor?.(result) ?? []
  const hasRowMenu = createMemo(() => {
    const result = activeResult()
    return result !== undefined && rowMenu(result).length > 0
  })
  const openRowMenu = (result: Result, x: number, y: number) => {
    const items = rowMenu(result)
    if (items.length === 0) return
    const name = 'title' in result ? result.title : 'url' in result ? result.url : ''
    setMenu({ label: i18n.t('pinnedMenuLabel', [name]), items, x, y })
  }
  const menuItems = (pin: TabEntry) => {
    const position = props.pins.findIndex((p) => p.tabId === pin.tabId)
    return [
      { label: i18n.t('menuOpen'), run: () => props.onOpenPin(pin) },
      {
        label: i18n.t('menuMoveLeft'),
        disabled: position <= 0,
        run: () => props.onMovePin(pin, 'left'),
      },
      {
        label: i18n.t('menuMoveRight'),
        disabled: position === -1 || position >= props.pins.length - 1,
        run: () => props.onMovePin(pin, 'right'),
      },
      { label: i18n.t('menuUnpin'), danger: true, run: () => props.onUnpin(pin) },
    ]
  }

  const onKeyDown = (event: KeyboardEvent, inInput = event.target === input) => {
    // Keys pressed while an input method composes text are its own: Esc
    // cancels a candidate, arrows pick one.
    if (event.isComposing) return
    if (event.altKey && !event.ctrlKey && !event.metaKey && !typesWithAlt(event.key)) {
      const slot = shortcutSlot(event.code)
      const pin = slot === undefined ? undefined : props.pinShortcuts[slot]
      if (pin) {
        event.preventDefault()
        props.onOpenPin(pin)
        return
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      if (props.chip) props.onLeaveChip()
      else props.onClose()
      return
    }
    if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      if (inInput && !event.shiftKey && props.onTab?.()) return
      // Tab cycles within the palette: past its last control it would
      // leave the frame for the browser, where typing no longer reaches it.
      const stops = [
        ...(panel?.querySelectorAll<HTMLElement>('input, button:not([tabindex="-1"])') ?? []),
      ]
      const at = stops.findIndex((stop) => stop === document.activeElement)
      const step = event.shiftKey ? -1 : 1
      stops[(at + step + stops.length) % stops.length]?.focus()
      return
    }
    // Result keys belong to the search box; on a focused tile, Enter is the
    // tile's own click.
    if (!input || !inInput) return
    if (event.key === 'Backspace' && props.chip && input.value === '') {
      event.preventDefault()
      props.onLeaveChip()
      return
    }
    const move = MOVES[event.key]
    if (isMenuKey(event)) {
      // Ctrl+K is also the browser's search shortcut; here it's the row's.
      event.preventDefault()
      const result = activeResult()
      // Not by id: the web demo draws the palette in a shadow root.
      const row = panel?.querySelector('[aria-selected="true"]')
      if (!result || !row) return
      const box = row.getBoundingClientRect()
      openRowMenu(result, box.left, box.bottom + 4)
    } else if (move) {
      event.preventDefault()
      props.onMove(move)
    } else if (
      event.key === 'Delete' &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      // With text after the cursor, Delete still deletes it.
      input.selectionStart === input.value.length &&
      input.selectionEnd === input.value.length
    ) {
      const result = activeResult()
      if (result?.kind === 'tab' && props.onCloseTab) {
        event.preventDefault()
        props.onCloseTab(result)
      }
    } else if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      const result = activeResult()
      if (result) props.onActivate(result, event.shiftKey)
    }
  }

  // Only while the selected row has a menu, so the footer names what's there.
  const optionsHint = (end: boolean) => (
    <Show when={hasRowMenu()}>
      <span class={`${styles.hint} ${end ? styles.hintEnd : ''}`}>
        <Kbd>{MENU_KEY}</Kbd> {i18n.t('hintOptions')}
      </span>
    </Show>
  )

  const inOtherWindow = (result: Result) =>
    result.kind === 'tab' &&
    props.hostWindowId !== undefined &&
    result.windowId !== props.hostWindowId
  const closeFor = (result: Result) => {
    const close = props.onCloseTab
    return result.kind === 'tab' && close ? () => close(result) : undefined
  }

  // Keys always reach the search box. With nothing focused, after a click on
  // the panel, they act as if typed there; on a pin or in its menu, typing
  // moves there, and Space still presses a focused tile.
  const onWindowKeyDown = (event: KeyboardEvent) => {
    if (!input || event.defaultPrevented || event.target === input || event.isComposing) return
    if (event.target === document.body || event.target === document.documentElement) {
      input.focus()
      onKeyDown(event, true)
      return
    }
    const typing =
      (event.key === 'Backspace' || [...event.key].length === 1) &&
      !event.metaKey &&
      // AltGr types characters, though Windows reports it as Ctrl+Alt; so
      // does Option with some keys on a Mac.
      (!(event.ctrlKey || event.altKey) ||
        event.getModifierState('AltGraph') ||
        (!event.ctrlKey && typesWithAlt(event.key)))
    if (!typing || (event.key === ' ' && event.target instanceof HTMLButtonElement)) return
    setMenu(undefined)
    input.focus()
  }
  window.addEventListener('keydown', onWindowKeyDown)
  onCleanup(() => window.removeEventListener('keydown', onWindowKeyDown))

  return (
    <div class={styles.layout} data-position={props.position}>
      {/* Mouse-only way out; keyboard users have Esc, so it stays out of the tab order. */}
      <button
        type="button"
        class={styles.backdrop}
        tabIndex={-1}
        aria-label={i18n.t('hintClose')}
        onClick={() => props.onClose()}
      />
      <div
        ref={panel}
        class={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={i18n.t('paletteLabel')}
        onKeyDown={onKeyDown}
      >
        <div class={styles.inputRow}>
          {/* The icon shows the mode; the chip only names it. */}
          <span
            class={styles.searchIcon}
            data-mode={
              props.chip === 'actions' || scope() ? 'actions' : keyword() ? 'keyword' : 'search'
            }
          >
            <Icon name={props.chip === 'actions' ? 'terminal' : (scope()?.icon ?? 'search')} />
          </span>
          <Show when={props.chip === 'actions'}>
            <span class={styles.modeChip}>{i18n.t('sectionActions')}</span>
          </Show>
          <Show when={scope()}>{(s) => <span class={styles.modeChip}>{s().name()}</span>}</Show>
          <Show when={keyword()}>
            {(k) => <KeywordChip keyword={k()} favicon={props.favicon} />}
          </Show>
          <input
            ref={input}
            class={styles.input}
            type="text"
            role="combobox"
            aria-expanded={props.sections.length > 0}
            aria-controls={RESULTS_ID}
            aria-autocomplete="list"
            aria-activedescendant={props.activeId ? optionIds().get(props.activeId) : undefined}
            autocomplete="off"
            spellcheck={false}
            placeholder={placeholder()}
            aria-label={placeholder()}
            value={props.query}
            onInput={(event) => props.onQuery(event.currentTarget.value)}
          />
        </div>
        <Show when={props.pins.length > 0}>
          <PinnedRow
            pins={props.pins}
            altHeld={altHeld()}
            favicon={props.favicon}
            onOpen={(pin) => props.onOpenPin(pin)}
            onMenu={(pin, anchor) =>
              setMenu({
                label: i18n.t('pinnedMenuLabel', [pin.title]),
                items: menuItems(pin),
                x: anchor.left,
                y: anchor.bottom + 4,
              })
            }
            onReorder={props.onReorderPin}
          />
        </Show>
        {/* Actions and scopes have no search row to fall back on, so say it. */}
        <Show when={(props.chip === 'actions' || scope()) && props.sections.length === 0}>
          <p class={styles.empty} role="status">
            {props.chip === 'actions' ? i18n.t('actionsNone') : i18n.t('scopeNone')}
          </p>
        </Show>
        <div
          id={RESULTS_ID}
          class={styles.results}
          role="listbox"
          aria-label={i18n.t('resultsLabel')}
        >
          <Keyed each={props.sections} by={(section) => section.id}>
            {(section) => (
              // biome-ignore lint/a11y/useSemanticElements: a <fieldset> isn't allowed inside a listbox; role="group" is the ARIA pattern for grouped options.
              <div
                class={styles.section}
                data-section={section().id}
                role="group"
                aria-label={SECTION_LABEL[section().id]?.()}
              >
                <Show when={SECTION_LABEL[section().id]}>
                  {(label) => (
                    <div class={styles.sectionLabel} aria-hidden="true">
                      {label()()}
                    </div>
                  )}
                </Show>
                <Keyed each={section().results} by={(result) => result.id}>
                  {(result) => (
                    <ResultRow
                      result={result()}
                      optionId={optionIds().get(result().id) ?? ''}
                      active={result().id === props.activeId}
                      favicon={props.favicon}
                      enterOpensIn={props.enterOpensIn}
                      onHover={() => props.onHover(result().id)}
                      onActivate={(shift) => props.onActivate(result(), shift)}
                      onClose={closeFor(result())}
                      otherWindow={inOtherWindow(result())}
                      onMenu={
                        props.menuFor
                          ? (x, y) => {
                              props.onHover(result().id)
                              openRowMenu(result(), x, y)
                            }
                          : undefined
                      }
                    />
                  )}
                </Keyed>
              </div>
            )}
          </Keyed>
        </div>
        {/* Only the ways in and out; what Enter does is on the selected row. */}
        <footer class={styles.footer}>
          <Show
            when={props.chip}
            fallback={
              <>
                <Show when={props.whatsNew}>
                  {(version) => (
                    <button
                      type="button"
                      class={styles.whatsNew}
                      onClick={() => props.onWhatsNew?.()}
                    >
                      {i18n.t('hintWhatsNew', [version()])}
                    </button>
                  )}
                </Show>
                <span class={`${styles.hint} ${styles.hintEnd}`}>
                  <Kbd>@</Kbd> {i18n.t('hintKeywords')}
                </span>
                <span class={styles.hint}>
                  <Kbd>&gt;</Kbd> {i18n.t('hintActions')}
                </span>
                {optionsHint(false)}
                <span class={styles.hint}>
                  <Kbd>Esc</Kbd> {i18n.t('hintClose')}
                </span>
              </>
            }
          >
            {optionsHint(true)}
            <span class={`${styles.hint} ${hasRowMenu() ? '' : styles.hintEnd}`}>
              <Kbd>Esc</Kbd> {i18n.t('hintBack')}
            </span>
          </Show>
        </footer>
      </div>
      {/* Outside the panel, which clips overflow, so the menu can extend past it. */}
      <Show when={menu()}>
        {(open) => (
          <TileMenu
            label={open().label}
            x={open().x}
            y={open().y}
            items={open().items}
            onClose={closeMenu}
          />
        )}
      </Show>
    </div>
  )
}
