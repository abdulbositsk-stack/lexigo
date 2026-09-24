import { copyText } from './util'

/*
  Ready-made AI prompts + "open my AI tool" helper (legacy 5539-5696,
  5786-5857, 6233-6303, 11299-11330 and the stricter schema from the second
  script ~12990).
*/

export const AI_TOOL_URLS = {
  chatgpt: 'https://chatgpt.com/',
  gemini: 'https://gemini.google.com/app',
  copilot: 'https://copilot.microsoft.com/',
  claude: 'https://claude.ai/new',
}
export const AI_TOOL_NAMES = { chatgpt: 'ChatGPT', gemini: 'Gemini', copilot: 'Copilot', claude: 'Claude' }
// Only ChatGPT pre-fills its input box from a URL parameter; the others get
// the prompt on the clipboard and the teacher pastes it in.
export const AI_TOOL_SUPPORTS_AUTOFILL = { chatgpt: true, gemini: false, copilot: false, claude: false }
// Longest encoded prompt we still put into a ?q= URL.
export const AUTOFILL_MAX_ENCODED = 6800

/*
  Opens the AI tool in a new tab (call synchronously inside the click handler
  so pop-up blockers allow it) and copies the prompt to the clipboard.
  Returns { name, canAutofill, opened, copied: Promise<boolean> }.
  `limit` caps the encoded prompt length for ChatGPT autofill.
*/
export function launchAiTool(tool, text, { limit = Infinity } = {}) {
  const enc = encodeURIComponent(text)
  const canAutofill = !!AI_TOOL_SUPPORTS_AUTOFILL[tool] && enc.length <= limit
  const url = canAutofill ? AI_TOOL_URLS[tool] + '?q=' + enc : AI_TOOL_URLS[tool]
  // No 'noopener' feature string: with it browsers return null even when the
  // tab opened, which made the pop-up warning unreliable. Cut the opener instead.
  const win = window.open(url, '_blank')
  if (win) { try { win.opener = null } catch { /* cross-origin */ } }
  return { name: AI_TOOL_NAMES[tool] || tool, canAutofill, opened: !!win, copied: copyText(text) }
}

// Kids-mode unit import prompt.
export function unitImportPromptText() {
  return 'You are helping a teacher build an English-Uzbek vocabulary list for a language learning app.\n\n'
    + 'I will give you lesson materials (text, photos of a textbook page, or a word list). Carefully read them and produce ONLY a JSON array (no explanation, no markdown code fences, nothing else) where each item has exactly these fields:\n\n'
    + '- "word": the English word or short phrase, correctly spelled\n'
    + '- "uzb": an accurate, natural Uzbek translation of that word\n'
    + '- "emoji": one single emoji that visually represents the word\n'
    + '- "examples": an array with ONE short, simple example sentence in English that clearly shows the word\'s meaning, suitable for a beginner (A1-B1) English learner\n\n'
    + 'Be meaningful and accurate — do not guess wildly, do not invent words that are not in the material, and do not skip any word from the material. Keep translations and examples appropriate for young or beginner learners. Return valid JSON only, structured like this example:\n\n'
    + '[\n  {"word": "Apple", "uzb": "Olma", "emoji": "🍎", "examples": ["I eat an apple every day."]},\n  {"word": "Run", "uzb": "Yugurmoq", "emoji": "🏃", "examples": ["He can run very fast."]}\n]'
}

const ADULT_FIELDS = '1. "english" — the English word/phrase, unchanged and correctly spelled\n'
  + '2. "uzbek" — a natural, accurate Uzbek translation\n'
  + '3. "emoji" — ONE single emoji that best represents the word\n'
  + '4. "pronunciation" — accurate pronunciation in IPA\n'
  + '5. "partOfSpeech" — noun / verb / adjective / adverb / phrase, etc.\n'
  + '6. "examples" — an object with THREE example sentences:\n'
  + '   - "easy": short and simple, suitable for a lower-level learner\n'
  + '   - "normal": natural everyday or academic usage\n'
  + '   - "hard": more advanced grammar, vocabulary or context (but not unnecessarily complicated)\n'
  + '7. "collocations" — exactly TWO common, natural collocations of the word\n'
  + '8. "synonyms" — exactly ONE appropriate synonym, as a one-item array\n'
  + '9. "level" — CEFR level (A1–C2)\n\n'

// Teens/Adult enhanced single-list prompt; the teacher's list is inserted.
export function adultVocabPromptText(vocabList) {
  const list = (vocabList || '').trim() || '(paste your vocabulary list here — one word or phrase per line)'
  return 'You are an English vocabulary content generator for teenage and adult English learners.\n\n'
    + 'For each vocabulary item I provide, create accurate, natural and useful learning information.\n\n'
    + 'For every word/phrase return exactly these JSON fields:\n\n'
    + ADULT_FIELDS
    + 'Requirements:\n\n'
    + '- Keep the original English word/phrase unchanged, and keep multi-word expressions together.\n'
    + '- Do not invent unnatural collocations.\n'
    + '- Do not choose a synonym that changes the meaning significantly.\n'
    + '- Return VALID JSON ONLY — no explanations, no markdown code fences, no text before or after the array.\n\n'
    + 'Example output:\n\n'
    + '[\n'
    + '  {\n'
    + '    "english": "Achieve",\n'
    + '    "uzbek": "erishmoq",\n'
    + '    "emoji": "🏆",\n'
    + '    "pronunciation": "/əˈtʃiːv/",\n'
    + '    "partOfSpeech": "verb",\n'
    + '    "examples": {\n'
    + '      "easy": "I want to achieve my goal.",\n'
    + '      "normal": "She worked hard to achieve her goals.",\n'
    + '      "hard": "Despite several setbacks, he managed to achieve his long-term objective."\n'
    + '    },\n'
    + '    "collocations": ["achieve a goal", "achieve success"],\n'
    + '    "synonyms": ["accomplish"],\n'
    + '    "level": "B1"\n'
    + '  }\n'
    + ']\n\n'
    + 'Now process the vocabulary list below:\n\n' + list
}

// Same fields, but SEVERAL named units in and ONE {"units":[...]} JSON out.
export function adultVocabMultiPromptText(vocabList) {
  const list = (vocabList || '').trim()
    || '(paste SEVERAL unit lists here — start each unit with a name line like "Unit 5 - Animals", then its words one per line)'
  return 'You are an English vocabulary content generator for teenage and adult English learners.\n\n'
    + 'I will give you SEVERAL vocabulary units in one message. Each unit starts with a line that names it (for example "Unit 5 - Animals" or "## Food"), followed by that unit’s words or phrases, one per line.\n\n'
    + 'For EVERY word/phrase in EVERY unit create exactly these JSON fields:\n\n'
    + ADULT_FIELDS
    + 'Requirements:\n\n'
    + '- Process ALL of the units. Keep each unit’s name exactly as I wrote it, and keep the units in the same order.\n'
    + '- Keep the original English word/phrase unchanged, and keep multi-word expressions together.\n'
    + '- Do not invent unnatural collocations, and do not choose a synonym that changes the meaning significantly.\n'
    + '- Return VALID JSON ONLY — no explanations, no markdown code fences, no text before or after — using EXACTLY this shape:\n\n'
    + '{\n'
    + '  "units": [\n'
    + '    {\n'
    + '      "name": "Unit 5 - Animals",\n'
    + '      "words": [\n'
    + '        {\n'
    + '          "english": "Achieve",\n'
    + '          "uzbek": "erishmoq",\n'
    + '          "emoji": "🏆",\n'
    + '          "pronunciation": "/əˈtʃiːv/",\n'
    + '          "partOfSpeech": "verb",\n'
    + '          "examples": {\n'
    + '            "easy": "I want to achieve my goal.",\n'
    + '            "normal": "She worked hard to achieve her goals.",\n'
    + '            "hard": "Despite several setbacks, he managed to achieve his long-term objective."\n'
    + '          },\n'
    + '          "collocations": ["achieve a goal", "achieve success"],\n'
    + '          "synonyms": ["accomplish"],\n'
    + '          "level": "B1"\n'
    + '        }\n'
    + '      ]\n'
    + '    }\n'
    + '  ]\n'
    + '}\n\n'
    + 'Now process the units below:\n\n' + list
}

// Stricter schema instruction (second legacy script overrides the first).
export function lexigoJsonSchemaInstruction() {
  return 'Return exactly ONE RAW valid JSON object and nothing else. No title, explanation, markdown fence, code block, or text before/after JSON. Do not wrap JSON in quotes. Use real line breaks, never visible \\n, and normal double quotes, never \\". No trailing commas. Use this exact schema: {"units":[{"name":"Unit 1","words":[{"word":"English word or short phrase","uzb":"Natural Uzbek Latin translation","emoji":"one visually matching emoji","examples":{"easy":"short A1 example","normal":"natural example","hard":"slightly harder example"},"synonyms":["synonym 1","synonym 2"]}]}]}. Every word item must contain word, uzb, emoji, examples and synonyms. Give each word an emoji that matches its own meaning; never use a book or generic learning emoji unless the word is itself about a book/learning material. Extract only clear material words; do not invent or duplicate words.'
}

// ChatGPT auto-fill prompt for Create Package ('text' or 'json' mode).
export function buildLexigoAiPrompt(mode, { userPrompt = '', vocab = '', level = '' } = {}) {
  userPrompt = userPrompt.trim()
  vocab = vocab.trim()
  const context = [
    level ? ('Selected level/group: ' + level + '.') : '',
    vocab ? ('Current vocabulary/content:\n' + vocab) : '',
  ].filter(Boolean).join('\n\n')
  if (mode === 'json') {
    return (userPrompt || 'Convert the supplied vocabulary/content into LexiGo units.')
      + '\n\n' + (context || 'No source vocabulary was supplied; create a sensible educational vocabulary set for the requested topic.')
      + '\n\n' + lexigoJsonSchemaInstruction()
  }
  return (userPrompt || 'Generate concise educational text suitable for this vocabulary and learner level.')
    + '\n\n' + context
    + '\n\nMake the output classroom-ready, age/level appropriate, and easy for a teacher to edit. Return the educational content only, without meta commentary.'
}
