import { readdirSync } from 'node:fs'
import type { Frame, Page } from '@playwright/test'
import { expect, palettePainted, pressOpenAloft, TEST_ORIGIN, test } from './fixtures'

const LOCALES = readdirSync('src/locales')
  .filter((file) => file.endsWith('.yml') && file !== 'en.yml')
  .map((file) => file.slice(0, -'.yml'.length))

/**
 * Text that doesn't fit its box, cut off or spilling out: what a longer
 * translation does to a button or label sized for English. Inline elements
 * have no box of their own, so their block parent is what's measured, and
 * text kept for screen readers sits in a 1px box on purpose.
 */
function clipped(): string[] {
  return [...document.querySelectorAll<HTMLElement>('body *')]
    .filter((el) => {
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())
      if (!text || el.clientWidth <= 1) return false
      return el.scrollWidth > el.clientWidth + 1
    })
    .map((el) => `${el.tagName.toLowerCase()}.${el.className}: ${el.textContent?.trim()}`)
}

const clippedIn = (frame: Page | Frame) => frame.locator('body').evaluate(clipped)

const palette = (page: Page) => page.locator('iframe[title="Aloft"]').contentFrame()

for (const lang of LOCALES) {
  test.describe(lang, () => {
    test.use({ lang: lang.replace('_', '-') })

    test('the palette is translated and every label fits', async ({ context, background }) => {
      const english = 'Search or enter address'
      const page = await context.newPage()
      await page.goto(`${TEST_ORIGIN}/Host`)
      await pressOpenAloft(background, page)
      await palettePainted(page)
      const input = palette(page).getByRole('combobox')
      await expect(input).not.toHaveAttribute('placeholder', english)
      await expect(input).toHaveAttribute('placeholder', /\S/)

      const frame = page.frames().find((f) => f.url().endsWith('/palette.html'))
      if (!frame) throw new Error('no palette frame')
      expect(await clippedIn(frame)).toEqual([])
      await input.fill('>')
      await expect(palette(page).getByRole('option').first()).toBeVisible()
      expect(await clippedIn(frame)).toEqual([])
    })

    test('every label in settings fits', async ({ context, background }) => {
      const page = await context.newPage()
      await page.goto(new URL('/options.html', background.url()).href)
      await expect(page.getByRole('heading').first()).toBeVisible()
      expect(await clippedIn(page)).toEqual([])
    })
  })
}
