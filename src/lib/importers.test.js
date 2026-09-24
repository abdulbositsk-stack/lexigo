import { describe, expect, it } from 'vitest'
import {
  addUnitsToGroup, adultUnitWordsFromJsonText, cleanAiJsonText, importWordsJsonIntoUnit,
  localParseVocab, mgSplitPasted, normalizeImportedWordItem, parseImportText, parseMultiUnitJson,
  uniqueUnitName, unitsFromJsonFileText, unitsFromShareFile, validateLexigoJsonString, wordsFromPlainText,
} from './importers'

describe('cleanAiJsonText', () => {
  it('leaves well-formed JSON untouched', () => {
    const t = '[{"word":"He said \\"hi\\"","uzb":"a\\nb"}]'
    expect(cleanAiJsonText(t)).toBe(t)
  })
  it('strips code fences and prose around the JSON', () => {
    const t = 'Sure! Here you go:\n```json\n[{"word":"Apple"}]\n```\nLet me know!'
    expect(JSON.parse(cleanAiJsonText(t))).toEqual([{ word: 'Apple' }])
    expect(JSON.parse(cleanAiJsonText('```json\n{"units":[]}\n```'))).toEqual({ units: [] })
  })
  it('fixes smart quotes and trailing commas', () => {
    const t = '[{“word”: “Apple”,},]'
    expect(JSON.parse(cleanAiJsonText(t))).toEqual([{ word: 'Apple' }])
  })
  it('unwraps JSON pasted as a JSON string', () => {
    const t = JSON.stringify(JSON.stringify({ units: [{ name: 'U', words: [] }] }))
    expect(JSON.parse(cleanAiJsonText(t))).toEqual({ units: [{ name: 'U', words: [] }] })
  })
  it('repairs visible \\n and \\" escapes', () => {
    const t = '{\\n  \\"units\\": [{\\"name\\": \\"U1\\", \\"words\\": []}]\\n}'
    expect(JSON.parse(cleanAiJsonText(t))).toEqual({ units: [{ name: 'U1', words: [] }] })
  })
  it('repairs double-escaped replies', () => {
    const t = '[{\\\\"word\\\\": \\\\"Dog\\\\"}]'
    expect(JSON.parse(cleanAiJsonText(t))).toEqual([{ word: 'Dog' }])
  })
})

describe('normalizeImportedWordItem', () => {
  it('rejects empty items', () => {
    expect(normalizeImportedWordItem(null)).toBeNull()
    expect(normalizeImportedWordItem({ word: '  ' })).toBeNull()
  })
  it('accepts kids field names', () => {
    const w = normalizeImportedWordItem({ word: ' Apple ', uzb: ' Olma ', emoji: '🍎', examples: [' I eat. ', ''] })
    expect(w).toMatchObject({ word: 'Apple', uzb: 'Olma', emoji: '🍎', examples: ['I eat.'] })
    expect(w.id).toBeTruthy()
  })
  it('accepts adult field names and enhanced data', () => {
    const w = normalizeImportedWordItem({
      english: 'Achieve', uzbek: 'erishmoq', pronunciation: '/əˈtʃiːv/', partOfSpeech: 'verb', level: 'B1',
      examples: { easy: 'a', normal: 'b', hard: '' }, collocations: ['x', ' '], synonym: 'accomplish',
    })
    expect(w).toMatchObject({
      word: 'Achieve', uzb: 'erishmoq', emoji: '💬', pronunciation: '/əˈtʃiːv/', partOfSpeech: 'verb', level: 'B1',
      examples: { easy: 'a', normal: 'b' }, collocations: ['x'], synonyms: ['accomplish'],
    })
  })
  it('prefers word over english when both given', () => {
    expect(normalizeImportedWordItem({ word: 'A', english: 'B', uzb: '', uzbek: 'c' })).toMatchObject({ word: 'A', uzb: 'c' })
  })
})

describe('parseMultiUnitJson', () => {
  it('parses {units:[...]} with dedupe and default names', () => {
    const out = parseMultiUnitJson(JSON.stringify({
      units: [
        { name: 'Unit 5', words: [{ word: 'dog' }, { word: 'Dog' }, { english: 'cat' }] },
        { words: [{ word: 'bread' }] },
        { name: 'Empty', words: [] },
      ],
    }))
    expect(out.map((u) => u.name)).toEqual(['Unit 5', 'Unit 2'])
    expect(out[0].words.map((w) => w.word)).toEqual(['dog', 'cat'])
  })
  it('parses a bare array of units inside a fence', () => {
    const out = parseMultiUnitJson('```json\n[{"title":"Food","words":[{"word":"milk"}]}]\n```')
    expect(out).toHaveLength(1)
    expect(out[0].name).toBe('Food')
  })
  it('returns null for word arrays and garbage', () => {
    expect(parseMultiUnitJson('[{"word":"dog"}]')).toBeNull()
    expect(parseMultiUnitJson('not json')).toBeNull()
    expect(parseMultiUnitJson('')).toBeNull()
  })
})

describe('mgSplitPasted', () => {
  it('splits on title lines', () => {
    const t = 'Unit 5 - Animals\ndog - it\ncat - mushuk\n\n## Food\nbread - non\n\nLesson 7\n'
    expect(mgSplitPasted(t)).toEqual([{ name: 'Unit 5 - Animals', count: 2 }, { name: 'Food', count: 1 }])
  })
  it('treats untitled text as one list', () => {
    expect(mgSplitPasted('dog\ncat\n')).toEqual([{ name: 'Pasted list', count: 2 }])
    expect(mgSplitPasted('  \n')).toEqual([])
  })
  it('puts words before the first title into "List 1"', () => {
    expect(mgSplitPasted("apple\nMavzu 2\npear\nBo'lim 3\nplum")).toEqual([
      { name: 'List 1', count: 1 }, { name: 'Mavzu 2', count: 1 }, { name: "Bo'lim 3", count: 1 },
    ])
  })
})

describe('local parse', () => {
  it('handles separators, pronunciation, numbering and dedupe', () => {
    const words = localParseVocab('# header\n1. Beautiful - chiroyli\nAdventure (edvencher) - sarguzasht\n| Book | Kitob |\nbeautiful - x')
    expect(words.map((w) => [w.word, w.uzb])).toEqual([['Beautiful', 'chiroyli'], ['Adventure', 'sarguzasht'], ['Book', 'Kitob']])
  })
  it('detects emoji column and examples', () => {
    const [a, b] = localParseVocab('Apple, 🍎, Olma, I eat apples; Apples are red\nRun, yugurmoq, He runs fast')
    expect(a).toMatchObject({ word: 'Apple', emoji: '🍎', uzb: 'Olma', examples: ['I eat apples', 'Apples are red'] })
    expect(b).toMatchObject({ word: 'Run', emoji: '💬', uzb: 'yugurmoq', examples: ['He runs fast'] })
  })
  it('parseImportText imports JSON and flags broken JSON', () => {
    expect(parseImportText('[{"word":"Dog","uzb":"it"}]').words[0]).toMatchObject({ word: 'Dog', uzb: 'it' })
    expect(parseImportText('[{"word": oops').error).toMatch(/looks like JSON/)
    expect(parseImportText('Dog - it').words[0]).toMatchObject({ word: 'Dog', uzb: 'it' })
  })
  it('wordsFromPlainText uses first and last parts', () => {
    expect(wordsFromPlainText('Beautiful, byutiful, chiroyli').map((w) => [w.word, w.uzb])).toEqual([['Beautiful', 'chiroyli']])
  })
})

describe('JSON files and share files', () => {
  it('adultUnitWordsFromJsonText accepts arrays, {words} and {units}', () => {
    expect(adultUnitWordsFromJsonText('[{"english":"A"},{"english":"a"}]')).toHaveLength(1)
    expect(adultUnitWordsFromJsonText('{"words":[{"word":"A"}]}')).toHaveLength(1)
    expect(adultUnitWordsFromJsonText('{"units":[{"words":[{"word":"A"}]},{"words":[{"word":"B"}]}]}')).toHaveLength(2)
    expect(adultUnitWordsFromJsonText('{"x":1}')).toBeNull()
  })
  it('unitsFromJsonFileText names single lists after the file', () => {
    expect(unitsFromJsonFileText('Unit_3-Food.json', '[{"word":"A"}]')[0].name).toBe('Unit 3-Food')
  })
  it('unitsFromShareFile reads unit, bundle and bare arrays', () => {
    expect(unitsFromShareFile({ app: 'LexiGo', type: 'unit', name: 'U', words: [{ word: 'a' }] })[0].name).toBe('U')
    expect(unitsFromShareFile({ units: [{ name: 'A', words: [] }, { name: 'B', words: [] }] })).toHaveLength(2)
    expect(unitsFromShareFile([{ word: 'a' }])[0].name).toBe('Imported unit')
    expect(unitsFromShareFile({ foo: 1 })).toBeNull()
  })
  it('uniqueUnitName adds (2), (3)...', () => {
    expect(uniqueUnitName('Unit 1', ['unit 1', 'Unit 1 (2)'])).toBe('Unit 1 (3)')
    expect(uniqueUnitName('Unit 2', ['Unit 1'])).toBe('Unit 2')
  })
  it('addUnitsToGroup dedupes names through the workspace', () => {
    const ws = { doc: { units: [{ groupTypeId: 'g', name: 'U' }] }, addUnit: (g, name, words) => ({ g, name, words }) }
    const made = addUnitsToGroup(ws, 'g', [{ name: 'U', words: [{ word: 'a' }] }, { name: 'U', words: [] }], { dedupeNames: true })
    expect(made.map((u) => u.name)).toEqual(['U (2)', 'U (3)'])
    expect(made[0].words[0]).toMatchObject({ word: 'a', emoji: '💬', uzb: '', examples: [] })
  })
  it('importWordsJsonIntoUnit skips duplicates', () => {
    const unit = { words: [{ word: 'Dog' }] }
    const r = importWordsJsonIntoUnit(unit, 'Here: [{"word":"dog"},{"word":"Cat"},{"x":1},]')
    expect(r).toMatchObject({ ok: true, added: 1, skipped: 2 })
    expect(r.message).toBe('✅ Added 1 word, skipped 2 (duplicate or invalid).')
    expect(importWordsJsonIntoUnit(unit, '{"a":1}').ok).toBe(false)
  })
  it('validateLexigoJsonString enforces the schema', () => {
    expect(validateLexigoJsonString('{"units":[{"name":"U","words":[{"word":"a"}]}]}').ok).toBe(true)
    expect(validateLexigoJsonString('{"units":[{"name":"","words":[{"word":"a"}]}]}').error).toBe('Unit 1 has no name.')
    expect(validateLexigoJsonString('{"units":[{"name":"U","words":[]}]}').error).toBe('Unit "U" has no words.')
    expect(validateLexigoJsonString('nope').ok).toBe(false)
  })
})
