import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ADDON_ID, expect, openPage, paletteFrame, selectedRow, test } from './fixtures'

test('a key mapped in Vimium C opens Aloft over the page', async ({ firefox, control, origin }) => {
  await openPage(firefox, control, `${origin}/Reading list`)
  const page = await openPage(firefox, control, `${origin}/Notes`)

  // A stand-in with Vimium C's id, which sends what its key would as it starts.
  const dir = await mkdtemp(join(tmpdir(), 'aloft-vimium-c-'))
  const manifest = {
    manifest_version: 2,
    name: 'Stand-in',
    version: '1.0',
    browser_specific_settings: { gecko: { id: 'vimium-c@gdh1995.cn' } },
    background: { scripts: ['background.js'] },
  }
  const message = { handler: 'message', from: 'Vimium C', data: 'open' }
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest))
  await writeFile(
    join(dir, 'background.js'),
    `browser.runtime.sendMessage(${JSON.stringify(ADDON_ID)}, ${JSON.stringify(message)})`,
  )
  await firefox.installExtension(dir)
  await rm(dir, { recursive: true, force: true })

  const palette = await paletteFrame(page)
  await expect.poll(() => selectedRow(palette)).toContain('Reading list')
})
