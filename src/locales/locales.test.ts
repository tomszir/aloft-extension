import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type ParsedMessage, parseMessagesText, SUPPORTED_LOCALES } from '@wxt-dev/i18n/build'
import { describe, expect, it } from 'vitest'

const DIR = 'src/locales'

const parse = (text: string) =>
  new Map(parseMessagesText(text, 'YAML').map((m) => [m.key.join('.'), m]))

type Messages = ReturnType<typeof parse>

const forms = (m: ParsedMessage): Record<string, string> =>
  m.type === 'plural' ? m.plurals : { '': m.message }

const placeholders = (text: string) => new Set(text.match(/\$\d+/g) ?? [])

const sameSet = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x))

const sorted = (set: Set<string>) => [...set].sort().join(', ') || 'none'

// The stores cut anything longer: addons.mozilla.org takes a 50-character
// name, and the Chrome Web Store a 132-character description. The browser
// shows short_name under the toolbar icon, which fits about 12.
const MAX_LENGTH: Record<string, number> = { extName: 50, extShortName: 12, extDescription: 132 }

/**
 * What's wrong with a translation, compared with the English it translates.
 * A plural string may have English's forms or a single `n` form, which
 * @wxt-dev/i18n uses for every count: languages whose plurals don't split
 * into one and many, like Latvian, word it so no word agrees with the count.
 */
function localeProblems(english: Messages, translation: Messages): string[] {
  const problems: string[] = []
  for (const key of english.keys()) {
    if (!translation.has(key)) problems.push(`${key}: missing`)
  }
  for (const [key, message] of translation) {
    const source = english.get(key)
    if (!source) {
      problems.push(`${key}: not in English`)
      continue
    }
    if (message.type !== source.type) {
      problems.push(`${key}: is ${message.type}, English is ${source.type}`)
      continue
    }
    const theirs = forms(message)
    const ours = forms(source)
    if (message.type === 'plural') {
      const names = Object.keys(theirs).join(', ')
      if (names !== 'n' && names !== Object.keys(ours).join(', ')) {
        problems.push(`${key}: has forms ${names}, wants ${Object.keys(ours).join(', ')} or just n`)
        continue
      }
    }
    // Every form has to say everything English says across its forms, unless
    // it's one of English's own forms, where "1 tab" can leave the count out.
    const wanted = placeholders(Object.values(ours).join(' '))
    for (const [form, text] of Object.entries(theirs)) {
      const found = placeholders(text)
      const expected = form in ours && form !== 'n' ? placeholders(ours[form] ?? '') : wanted
      if (!sameSet(found, expected)) {
        const where = form ? ` (${form})` : ''
        problems.push(`${key}${where}: uses ${sorted(found)}, English uses ${sorted(expected)}`)
      }
    }
    const max = MAX_LENGTH[key]
    for (const text of Object.values(theirs)) {
      if (max !== undefined && text.length > max) {
        problems.push(`${key}: ${text.length} characters, the most is ${max}`)
      }
    }
  }
  return problems
}

const english = parse(readFileSync(join(DIR, 'en.yml'), 'utf8'))
const translations = readdirSync(DIR)
  .filter((file) => file.endsWith('.yml') && file !== 'en.yml')
  .map((file) => file.slice(0, -'.yml'.length))

describe('translations', () => {
  it('keeps the store name and description within what the stores show', () => {
    expect(localeProblems(english, english)).toEqual([])
  })

  it.each(translations)('%s is a locale the browsers know', (locale) => {
    expect(SUPPORTED_LOCALES.has(locale)).toBe(true)
  })

  it.each(translations)('%s matches English key for key', (locale) => {
    const translation = parse(readFileSync(join(DIR, `${locale}.yml`), 'utf8'))
    expect(localeProblems(english, translation)).toEqual([])
  })
})

describe('localeProblems', () => {
  const source = parse(`
greeting: Hello, $1
tabs:
  1: 1 tab in $1
  n: $2 tabs in $1
extShortName: Aloft
`)

  it('accepts a faithful translation', () => {
    const de = parse(`
greeting: Hallo, $1
tabs:
  1: 1 Tab in $1
  n: $2 Tabs in $1
extShortName: Aloft
`)
    expect(localeProblems(source, de)).toEqual([])
  })

  it('accepts a single form for every count', () => {
    const lv = parse(`
greeting: Sveiki, $1
tabs:
  n: '$1 · cilnes: $2'
extShortName: Aloft
`)
    expect(localeProblems(source, lv)).toEqual([])
  })

  it('reports missing and extra keys', () => {
    const translation = parse(`
tabs:
  n: $1 $2
extShortName: Aloft
farewell: Bye
`)
    expect(localeProblems(source, translation)).toEqual([
      'greeting: missing',
      'farewell: not in English',
    ])
  })

  it('reports a dropped or invented placeholder', () => {
    const translation = parse(`
greeting: Hallo
tabs:
  n: $1 $3
extShortName: Aloft
`)
    expect(localeProblems(source, translation)).toEqual([
      'greeting: uses none, English uses $1',
      'tabs (n): uses $1, $3, English uses $1, $2',
    ])
  })

  it('reports a single form that leaves the count out', () => {
    const translation = parse(`
greeting: Hallo, $1
tabs:
  n: Tabs in $1
extShortName: Aloft
`)
    expect(localeProblems(source, translation)).toEqual(['tabs (n): uses $1, English uses $1, $2'])
  })

  it('reports plural forms English has not', () => {
    const translation = parse(`
greeting: Hallo, $1
tabs:
  0: Keine Tabs in $1
  1: 1 Tab in $1
  n: $2 Tabs in $1
extShortName: Aloft
`)
    expect(localeProblems(source, translation)).toEqual([
      'tabs: has forms 0, 1, n, wants 1, n or just n',
    ])
  })

  it('reports a plural turned into a plain string', () => {
    const translation = parse(`
greeting: Hallo, $1
tabs: $2 Tabs in $1
extShortName: Aloft
`)
    expect(localeProblems(source, translation)).toEqual(['tabs: is simple, English is plural'])
  })

  it('reports a name too long for the stores', () => {
    const translation = parse(`
greeting: Hallo, $1
tabs:
  n: $1 $2
extShortName: Aloft Befehlsleiste
`)
    expect(localeProblems(source, translation)).toEqual([
      'extShortName: 19 characters, the most is 12',
    ])
  })
})
