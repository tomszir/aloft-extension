import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, TEST_ORIGIN, test } from './fixtures'

const VIMIUM_C = 'hfjbmagddngcpeloejdejnfgbamkjaeg'
// Vimium C's public key, which is what gives an unpacked extension its id.
const VIMIUM_C_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAnaZQnkvrHvNlwXPnSfavEya+9sPtVgBR2hWLsNvwdv6+zHRGr/qhqEbtof1v7gDXzpC5+Dr4kOay6aflw5CaFzA1zyVJySAjpb0RkVh774kp9msRpjyb39obSIWAIB76PTwawEAE+K1f26jXDbTC2gEBe4OWk5KW9u9+KoTmeKLHo73ScR1jFcFaOTbrhwHtIDqj00vpIfrSAofpLIq1gP//Og+FoOT4dF107fwlVfDJuu171svuT68wmcKStl6OANxcnXCXE6OWbeZcjMehcQH41wzTtDugmt0o8w+hJ2WVugwWWmGmE8qSiwo9QYZTJW+5EvMcmNZWUmPbTLGkGQIDAQAB'
const STAND_IN = resolve('test-results/vimium-c-stand-in')

test.use({ alsoLoad: STAND_IN })

test.beforeAll(async () => {
  await mkdir(STAND_IN, { recursive: true })
  const manifest = { manifest_version: 3, name: 'Stand-in', version: '1.0', key: VIMIUM_C_KEY }
  await writeFile(resolve(STAND_IN, 'manifest.json'), JSON.stringify(manifest))
  await writeFile(resolve(STAND_IN, 'page.html'), '<!doctype html><title>Stand-in</title>')
})

test.afterAll(() => rm(STAND_IN, { recursive: true, force: true }))

test('a key mapped in Vimium C opens Aloft over the page', async ({ context, background }) => {
  const vimium = await context.newPage()
  await vimium.goto(`chrome-extension://${VIMIUM_C}/page.html`)
  const page = await context.newPage()
  await page.goto(`${TEST_ORIGIN}/Notes`)
  await page.bringToFront()

  const answer = await vimium.evaluate((aloft) => {
    const api = Reflect.get(globalThis, 'chrome') as {
      runtime: { sendMessage: (id: string, message: object) => Promise<unknown> }
    }
    return api.runtime.sendMessage(aloft, { handler: 'message', from: 'Vimium C', data: 'open' })
  }, new URL(background.url()).host)

  expect(answer).toBe(true)
  const palette = page.locator('iframe[title="Aloft"]').contentFrame()
  await expect(palette.getByRole('combobox')).toBeFocused()
})
