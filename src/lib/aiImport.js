import {
  dedupeVocabItems, dedupeWords, localParseVocab, normalizeImportedWordItem,
  parseAiJsonArray, parseMultiUnitJson, toImportedWordItem,
} from './importers'
import { AI_TOOL_URLS, AUTOFILL_MAX_ENCODED } from './aiPrompts'
import { copyText } from './util'

/*
  AI-assisted vocabulary extraction for Create Package (legacy pkgProcessText
  10840, aiParseVocab 12669). The teacher's own Anthropic key (usePrefs().apiKey)
  is used straight from the browser; without a key a local parser runs.
*/

// Calls Claude to turn messy raw text into [{english, uzbek}].
export async function aiParseVocab(rawText, apiKey) {
  if (!apiKey) throw new Error('No API key saved. Please enter your Anthropic API key in Settings.')
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4000,
      messages: [{
        role: 'user',
        content: `You are a strict data-extraction engine for a children's English/Uzbek vocabulary flashcard app.

The input below is raw text extracted from a file or pasted by a teacher. It may freely mix:
- English words or phrases
- childish written pronunciation/transcription of the English word (e.g. "byutiful", "edvencher") — sometimes in parentheses, sometimes set off by dashes
- Uzbek meanings/translations
- numbers, bullets, page headers, and stray symbols
- inconsistent separators: "-", "—", ":", "()", "="

Your job: extract ONLY the English word/phrase and its Uzbek MEANING for each real vocabulary item.

Rules (follow exactly):
1. NEVER include written pronunciation anywhere in the output. It must be fully discarded, never merged into or confused with the Uzbek meaning. The app already has an audio pronunciation button, so pronunciation text is redundant and must be removed.
2. Never combine two different vocabulary items into one entry, and never split one item into two.
3. Keep multi-word phrases together as a single "english" value (e.g. "feel relaxed", "good morning", "I like reading").
4. Remove duplicate entries (case-insensitive comparison on the English value) — keep only the first occurrence.
5. Remove unnecessary symbols, numbering, bullets, and stray punctuation that are not part of the word or phrase itself.
6. If a valid English word/phrase has no Uzbek translation in the text, generate an accurate, natural, commonly-used Uzbek translation yourself.
7. Skip lines that are not vocabulary items at all (lesson titles, page numbers, instructions, blank filler).
8. Capitalize the first letter of the English value; keep Uzbek in normal case.

Output format — respond with ONLY a raw JSON array, nothing else. No markdown code fences, no commentary, no preamble, no trailing text:
[{"english":"Beautiful","uzbek":"Chiroyli"},{"english":"Adventure","uzbek":"Sarguzasht"}]

Examples:
Input line: "Beautiful - byutiful - chiroyli"
Output item: {"english":"Beautiful","uzbek":"chiroyli"}

Input line: "Adventure (edvencher) - sarguzasht"
Output item: {"english":"Adventure","uzbek":"sarguzasht"}

TEXT TO PROCESS:
"""
${rawText}
"""`,
      }],
    }),
  })
  if (!res.ok) throw new Error('AI request failed (' + res.status + ')')
  const data = await res.json()
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
  if (!text) throw new Error('AI returned empty response')
  return parseAiJsonArray(text)
}

/*
  Raw pasted/uploaded text -> vocabulary for Create Package.
  Resolves to { units, words, name }:
    units - [{name, words}] when the text is a multi-unit JSON reply (2+ units)
    words - the single list otherwise
    name  - suggested package name (single-unit JSON)
  `onStatus(message, kind)` receives progress + the final status line.
*/
export async function extractVocabulary(rawText, { isAdult = false, apiKey = '', label = 'text', onStatus = () => {} } = {}) {
  const t = String(rawText || '').trim()
  // Multi-unit JSON (both modes): one {"units":[...]} reply -> several packages.
  if (t.startsWith('{') || t.startsWith('[') || t.startsWith('```')) {
    const multi = parseMultiUnitJson(t)
    if (multi && multi.length >= 2) {
      const tw = multi.reduce((s, u) => s + u.words.length, 0)
      onStatus('✓ ' + multi.length + ' units detected (' + tw + ' words) — “Create Package” will add all of them at once.', 'ok')
      return { units: multi, words: [], name: '' }
    }
    if (multi && multi.length === 1) {
      onStatus('✓ Imported ' + multi[0].words.length + ' words from unit “' + multi[0].name + '”.', 'ok')
      return { units: null, words: multi[0].words, name: multi[0].name }
    }
  }
  // Teens/Adult: the enhanced prompt's JSON array imports directly, so every
  // enhanced field survives — no API key needed.
  if (isAdult && (t.startsWith('[') || t.startsWith('```'))) {
    try {
      const items = dedupeWords(parseAiJsonArray(t).map(normalizeImportedWordItem).filter(Boolean))
      if (items.length) {
        onStatus('✓ Imported ' + items.length + ' enhanced word' + (items.length !== 1 ? 's' : '') + ' from AI JSON.', 'ok')
        return { units: null, words: items, name: '' }
      }
    } catch { /* not valid JSON — fall through to the normal pipeline */ }
  }
  if (!apiKey) {
    const words = localParseVocab(t)
    onStatus('⚠️ No API key set — using basic parsing. Add one in ⚙️ Settings for smarter cleanup. Parsed ' + words.length + ' word(s).', 'warn')
    return { units: null, words, name: '' }
  }
  onStatus('🤖 Extracting vocabulary with AI…', 'info')
  try {
    const items = await aiParseVocab(t, apiKey)
    const words = dedupeVocabItems(items).map(toImportedWordItem)
    onStatus('✓ Found ' + words.length + ' word' + (words.length !== 1 ? 's' : '') + ' from ' + label, 'ok')
    return { units: null, words, name: '' }
  } catch (err) {
    console.error(err)
    const words = localParseVocab(t)
    onStatus('❌ ' + err.message + ' — falling back to basic parsing. Parsed ' + words.length + ' word(s).', 'error')
    return { units: null, words, name: '' }
  }
}

// There is no in-app AI endpoint: ChatGPT opens with the prompt pre-filled
// (when short enough) and the prompt is copied as a backup.
export function openChatGptWithPrompt(prompt) {
  const enc = encodeURIComponent(prompt)
  const url = enc.length <= AUTOFILL_MAX_ENCODED ? AI_TOOL_URLS.chatgpt + '?q=' + enc : AI_TOOL_URLS.chatgpt
  const win = window.open(url, '_blank')
  if (win) { try { win.opener = null } catch { /* cross-origin */ } }
  copyText(prompt)
  if (!win) throw new Error('Pop-up blocked. Allow pop-ups or copy the prompt manually.')
}
