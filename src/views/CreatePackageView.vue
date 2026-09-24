<script setup>
import { computed, nextTick, onMounted, reactive, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { useSession } from '../stores/session'
import { usePrefs } from '../stores/prefs'
import AiToolMenu from '../components/library/AiToolMenu.vue'
import FileDropZone from '../components/library/FileDropZone.vue'
import {
  addUnitsToGroup, cleanUnitForCopy, fileKey, unitsFromAnyFileText, unitsFromJsonFileText,
  validateLexigoJsonString,
} from '../lib/importers'
import { adultVocabMultiPromptText, adultVocabPromptText, buildLexigoAiPrompt, launchAiTool } from '../lib/aiPrompts'
import { extractVocabulary, openChatGptWithPrompt } from '../lib/aiImport'
import { extractFileText } from '../lib/fileText'
import { copyText, downloadJsonFile, readFileAsText } from '../lib/util'

// Create Package workspace: saves pasted/uploaded vocabulary as new Library
// units (legacy #sec-create-package, 10558-11016, 11299-11575).
const router = useRouter()
const workspace = useWorkspace()
const session = useSession()
const prefs = usePrefs()

const STATUS_COLORS = { error: 'var(--red-text)', err: 'var(--red-text)', ok: 'var(--green-text)', warn: 'var(--amber-text)' }
const statusColor = (kind) => STATUS_COLORS[kind] || 'var(--blue-text)'

/* ---------- Name + group ---------- */
const name = ref('')
const nameInput = ref(null)
const groupTypeId = ref('')
onMounted(() => setTimeout(() => nameInput.value && nameInput.value.focus(), 200))

// Keep the selection valid (first group by default, like the legacy <select>).
watchEffect(() => {
  const list = workspace.visibleGroupTypes
  if (!list.some((g) => g.id === groupTypeId.value)) groupTypeId.value = list.length ? list[0].id : ''
})

function addNewGroupType() {
  const n = prompt('Name for the new group (e.g. "Kids 1"):')
  if (!n || !n.trim()) return
  groupTypeId.value = workspace.addGroupType(n).id
}

/* ---------- Status lines ---------- */
const status = reactive({ msg: '', kind: '' })
function setStatus(msg, kind) {
  status.msg = msg
  status.kind = kind
}
const fileStatuses = ref([]) // [{ key, name, state, kind }]
const processedKeys = new Set()
function setFileStatus(key, fileName, state, kind) {
  const row = fileStatuses.value.find((r) => r.key === key)
  if (row) Object.assign(row, { name: fileName, state, kind })
  else fileStatuses.value.push({ key, name: fileName, state, kind })
}

/* ---------- Staged vocabulary ---------- */
const pasteText = ref('')
const importedWords = ref([])
const importedUnits = ref(null) // multi-unit JSON staged for "Create Package"
const multiMode = ref(false)
const adultStatus = ref('')
const dropZone = ref(null)

const pastePlaceholder = computed(() => (multiMode.value
  ? 'Unit 5 - Animals\ndog - it\ncat - mushuk\n\nUnit 6 - Food\nbread - non\nmilk - sut'
  : 'Paste your word list here... e.g. Beautiful - byutiful - chiroyli'))

function onMultiModeToggle() {
  adultStatus.value = multiMode.value
    ? '📦 Multi-unit mode: paste several lists (a name line before each), press “Generate with AI”, then paste the AI’s single JSON reply back here — every unit is created at once.'
    : ''
}

// Runs AI extraction (or the local fallback) and stages the result.
async function processText(rawText, label) {
  importedUnits.value = null
  const result = await extractVocabulary(rawText, { isAdult: session.isAdult, apiKey: prefs.apiKey, label, onStatus: setStatus })
  if (result.units) {
    importedUnits.value = result.units
    importedWords.value = []
    return
  }
  importedWords.value = result.words
  if (result.name && !name.value.trim()) name.value = result.name
}

async function parseWithAI() {
  const raw = pasteText.value.trim()
  if (!raw) { alert('Paste some text first.'); return }
  await processText(raw, 'pasted text')
}

function dropUnit(i) {
  importedUnits.value.splice(i, 1)
  if (!importedUnits.value.length) importedUnits.value = null
}

const hasPreview = computed(() => !!(importedUnits.value && importedUnits.value.length) || importedWords.value.length > 0)
const stagedWordTotal = computed(() => (importedUnits.value || []).reduce((s, u) => s + u.words.length, 0))

/* ---------- Files ---------- */
async function handleFiles(files) {
  const supported = files.filter((f) => /\.(txt|csv|json|pdf|docx)$/i.test(f.name))
  if (!supported.length) { setStatus('⚠️ No supported files selected.', 'warn'); return }

  // One file fills the paste box + preview so the teacher can still name it.
  if (supported.length === 1) {
    const f = supported[0]
    const key = fileKey(f)
    if (processedKeys.has(key)) { setFileStatus(key, f.name, 'Skipped duplicate', 'warn'); return }
    setFileStatus(key, f.name, 'Reading…', '')
    try {
      const rawText = await extractFileText(f)
      pasteText.value = rawText
      await processText(rawText, f.name)
      processedKeys.add(key)
      setFileStatus(key, f.name, 'Ready', 'ok')
    } catch (err) {
      setFileStatus(key, f.name, 'Failed: ' + err.message, 'err')
    }
    return
  }

  // Several files -> one unit (or more) per file, straight into the group.
  const gt = groupTypeId.value
  if (!gt) { setStatus('⚠️ Choose or create a group first, then upload the files again.', 'warn'); return }
  let made = 0
  let skipped = 0
  let failed = 0
  for (const f of supported) {
    const key = fileKey(f)
    if (processedKeys.has(key)) {
      setFileStatus(key, f.name, 'Skipped duplicate', 'warn')
      skipped++
      continue
    }
    setFileStatus(key, f.name, 'Reading…', '')
    try {
      const rawText = await extractFileText(f)
      setFileStatus(key, f.name, 'Processing…', '')
      const fileUnits = unitsFromAnyFileText(f.name, rawText)
      addUnitsToGroup(workspace, gt, fileUnits)
      made += fileUnits.length
      processedKeys.add(key)
      setFileStatus(key, f.name, 'Created ' + fileUnits.length + ' unit' + (fileUnits.length !== 1 ? 's' : ''), 'ok')
    } catch (err) {
      failed++
      setFileStatus(key, f.name, 'Failed: ' + err.message, 'err')
    }
  }
  setStatus('✓ ' + made + ' unit' + (made !== 1 ? 's' : '') + ' created'
    + (skipped ? ' · ' + skipped + ' duplicate file' + (skipped !== 1 ? 's' : '') + ' skipped' : '')
    + (failed ? ' · ' + failed + ' failed' : '') + '.', made ? 'ok' : 'warn')
}

/* ---------- Teens/Adult enhanced prompt ---------- */
const adultJsonInput = ref(null)
const adultPrompt = () => (multiMode.value ? adultVocabMultiPromptText(pasteText.value.trim()) : adultVocabPromptText(pasteText.value.trim()))

async function copyAdultVocabPrompt() {
  const listText = pasteText.value.trim()
  const ok = await copyText(adultPrompt())
  adultStatus.value = !ok
    ? '⚠️ Could not copy automatically — please try again.'
    : listText
      ? '✅ Ready prompt copied with your word list included — paste it into your AI tool, then bring the JSON reply back here.'
      : '✅ Ready prompt copied. It ends with a placeholder — replace it with your word list in the AI chat, or paste your list here first and copy again.'
}

function openAdultAiTool(tool) {
  const { name: toolName, canAutofill, opened, copied } = launchAiTool(tool, adultPrompt())
  if (!opened) {
    adultStatus.value = '⚠️ Pop-up blocked. Please allow pop-ups for this site, then try again — or use "Copy Ready Prompt" and open ' + toolName + ' yourself.'
    return
  }
  copied.then((ok) => {
    if (ok) {
      adultStatus.value = canAutofill
        ? ('✅ ' + toolName + ' opened with the ready prompt already filled in — just send it. (It is also on your clipboard as a backup.)')
        : ('✅ Ready prompt copied — ' + toolName + ' opened in a new tab. Paste it in (Ctrl/Cmd+V), send, then bring the JSON reply back here.')
    } else {
      adultStatus.value = canAutofill
        ? ('✅ ' + toolName + ' opened with the ready prompt already filled in — just send it.')
        : ('⚠️ Could not copy automatically — ' + toolName + ' opened; use "Copy Ready Prompt" and paste it there.')
    }
  })
}

async function adultJsonFilesChosen(e) {
  const files = Array.from(e.target.files || [])
  e.target.value = ''
  if (!files.length) return
  // ONE file fills the preview, so the teacher can still name the package.
  if (files.length === 1) {
    try { await processText(await readFileAsText(files[0]), 'file') } catch { setStatus('⚠️ Could not read that file.', 'err') }
    return
  }
  // SEVERAL files -> each file becomes its own separate unit.
  const gt = groupTypeId.value
  if (!gt) { setStatus('⚠️ Choose or create a group first — then upload the files again.', 'err'); return }
  setStatus('⏳ Reading ' + files.length + ' files…', 'info')
  const made = []
  const failed = []
  for (const f of files) {
    let list = null
    try { list = unitsFromJsonFileText(f.name, await readFileAsText(f)) } catch { list = null }
    if (list && list.length) made.push(...addUnitsToGroup(workspace, gt, list, { fallbackEmoji: '📖' }).map((u) => u.name))
    else failed.push(f.name)
  }
  let msg = ''
  if (made.length) msg += '✓ Created ' + made.length + ' unit' + (made.length !== 1 ? 's' : '') + ' — one per file: ' + made.join(', ') + '. Find them in Vocabulary Library.'
  if (failed.length) msg += (msg ? ' ' : '') + '⚠️ Skipped ' + failed.length + ' file' + (failed.length !== 1 ? 's' : '') + ' (not valid word JSON): ' + failed.join(', ') + '.'
  setStatus(msg || '⚠️ No usable words found in those files.', made.length ? 'ok' : 'err')
}

/* ---------- ChatGPT auto-fill ---------- */
const ai = reactive({ prompt: '', busy: false, mode: 'text', show: false, result: '', status: '', kind: '' })
function setAiStatus(msg, kind) {
  ai.status = msg
  ai.kind = kind
}
const currentGroupName = () => (workspace.groupTypeById(groupTypeId.value) || {}).name || ''

// There is no in-app AI endpoint, so this goes straight to ChatGPT with the
// prompt pre-filled (and copied); the reply is pasted back below.
function runAutofill(mode) {
  if (ai.busy) return
  const prompt = buildLexigoAiPrompt(mode, { userPrompt: ai.prompt, vocab: pasteText.value, level: currentGroupName() })
  ai.busy = true
  try {
    openChatGptWithPrompt(prompt)
    ai.mode = mode
    ai.show = true
    setAiStatus('ℹ️ ChatGPT opened with the prompt ready (it is also on your clipboard). Paste its reply below, review it, then use/copy it.', 'warn')
  } catch (err) {
    setAiStatus('❌ ' + err.message, 'error')
  } finally {
    ai.busy = false
  }
}

const aiCheck = computed(() => (ai.mode === 'json' ? validateLexigoJsonString(ai.result) : { ok: false }))
const aiCopyUnits = computed(() => (aiCheck.value.ok && aiCheck.value.units.length > 1 ? aiCheck.value.units : []))

async function copyWithStatus(text, successMsg) {
  if (await copyText(text)) setAiStatus(successMsg || '✓ Copied.', 'ok')
  else setAiStatus('❌ Could not copy. Please select the text manually.', 'error')
}

function copyAiAll() {
  const value = ai.result.trim()
  if (!value) { setAiStatus('⚠️ Nothing to copy yet.', 'warn'); return }
  copyWithStatus(value, '✓ Copied all generated content.')
}

function validateAiJson() {
  const check = validateLexigoJsonString(ai.result)
  if (!check.ok) { setAiStatus('❌ JSON validation failed: ' + check.error, 'error'); return }
  setAiStatus('✓ Valid LexiGo JSON: ' + check.units.length + ' unit' + (check.units.length !== 1 ? 's' : '') + ' ready.', 'ok')
}

function copyAiUnit(u) {
  copyWithStatus(JSON.stringify(cleanUnitForCopy(u), null, 2), '✓ Copied ' + u.name + '.')
}

function copyAiAllUnits() {
  const check = validateLexigoJsonString(ai.result)
  if (!check.ok) { setAiStatus('❌ Fix the JSON before copying all units.', 'error'); return }
  copyWithStatus(JSON.stringify({ units: check.units.map(cleanUnitForCopy) }, null, 2), '✓ Copied all units.')
}

function downloadAiJson() {
  const check = validateLexigoJsonString(ai.result.trim())
  if (!check.ok) { setAiStatus('❌ JSON is invalid and will not be downloaded: ' + check.error, 'error'); return }
  downloadJsonFile('lexigo-units.json', check.data)
  setAiStatus('✓ Valid JSON downloaded.', 'ok')
}

async function applyAiToPackage() {
  const value = ai.result.trim()
  if (!value) { setAiStatus('⚠️ There is no generated content to use.', 'warn'); return }
  if (ai.mode === 'json') {
    const check = validateLexigoJsonString(value)
    if (!check.ok) { setAiStatus('❌ Invalid JSON will not be saved: ' + check.error, 'error'); return }
  }
  const current = pasteText.value.trim()
  if (current && current !== value && !confirm('The package text area already contains teacher content. Replace it with the generated content?')) return
  pasteText.value = value
  if (ai.mode === 'json') await processText(value, 'ChatGPT JSON')
  setAiStatus('✓ Added to the package workspace. Review it before creating/saving.', 'ok')
}

/* ---------- Clear / create ---------- */
function clearPackage() {
  importedWords.value = []
  importedUnits.value = null
  pasteText.value = ''
  if (dropZone.value) dropZone.value.reset()
  setStatus('', '')
}

async function confirmCreate() {
  const gt = groupTypeId.value
  if (!gt) { alert('Choose or create a group first.'); return }

  // MULTI-UNIT: one click creates every staged unit, each with its own name.
  if (importedUnits.value && importedUnits.value.length) {
    const made = addUnitsToGroup(workspace, gt, importedUnits.value, { fallbackEmoji: '📖' })
    const tw = made.reduce((s, u) => s + u.words.length, 0)
    clearPackage()
    name.value = ''
    await nextTick()
    alert('✓ Created ' + made.length + ' units (' + tw + ' words): ' + made.map((u) => u.name).join(', ') + '. Find them in Vocabulary Library.')
    return
  }

  const pkgName = name.value.trim()
  if (!pkgName) { alert('Give the package a name first.'); return }
  if (!importedWords.value.length) { alert('Paste or upload some vocabulary first.'); return }
  const [unit] = addUnitsToGroup(workspace, gt, [{ name: pkgName, words: importedWords.value }])
  const wordCount = unit.words.length
  clearPackage()
  name.value = ''
  await nextTick()
  alert('✓ "' + pkgName + '" created with ' + wordCount + ' word' + (wordCount !== 1 ? 's' : '') + '! Find it in Vocabulary Library.')
}
</script>

<template>
  <div id="sec-create-package" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push({ name: 'menu' })">&#8592; Home menu</button>
      <span class="class-bar-name">Create Package</span>
    </div>
    <div id="createPackageWorkspace" class="card">
      <p class="add-form-title">&#10133; Create a vocabulary package</p>
      <p class="hint" style="margin-bottom:12px;">Name it, pick (or create) a group, then paste or upload the word list. LexiGo will clean it up and save it as a ready-to-use unit.</p>

      <div class="form-row" style="margin-bottom:10px;">
        <input id="pkgNameInput" ref="nameInput" v-model="name" type="text" placeholder="Package name (e.g. Unit 5 - Animals)" style="flex:2;" />
      </div>
      <div class="form-row" style="margin-bottom:10px;">
        <select id="pkgGroupTypeSelect" v-model="groupTypeId" style="flex:1;padding:10px;border-radius:10px;border:1px solid var(--border2);font-family:'Nunito',sans-serif;font-size:14px;">
          <option v-if="!workspace.visibleGroupTypes.length" value="">No groups yet — click "+ New group"</option>
          <option v-for="g in workspace.visibleGroupTypes" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
        <button class="btn btn-sm" @click="addNewGroupType">&#43; New group</button>
      </div>

      <FileDropZone id="pkgDropZone" ref="dropZone" accept=".txt,.csv,.json,.pdf,.docx" multiple @files="handleFiles">
        <span class="drop-icon">&#128196;</span>
        <strong>Click to upload one or several files</strong> or drag &amp; drop them here<br />
        <span style="font-size:11px;color:var(--text3);">.txt, .csv, .json, .pdf or .docx accepted &middot; each file is processed independently</span>
      </FileDropZone>
      <div v-if="status.msg" id="pkgStatus" style="font-size:12px;margin-top:6px;" :style="{ color: statusColor(status.kind) }">{{ status.msg }}</div>
      <div id="pkgFileStatuses" class="file-status-list" aria-live="polite">
        <div v-for="r in fileStatuses" :key="r.key" class="file-status-row" :class="r.kind">
          <span class="fs-icon">&#128196;</span><span class="fs-name">{{ r.name }}</span><span class="fs-state">{{ r.state }}</span>
        </div>
      </div>
      <div class="import-sep">— or paste text directly —</div>
      <textarea id="pkgPasteArea" v-model="pasteText" class="import-paste-area" :placeholder="pastePlaceholder"></textarea>
      <div style="display:flex; justify-content:flex-end; margin-top:6px;">
        <button class="btn btn-sm" @click="parseWithAI">&#129302; Clean with AI</button>
      </div>

      <div class="adult-only" style="margin-top:12px;">
        <div class="awa-prompt-box">
          <div class="awa-prompt-head">&#127891; Enhanced adult vocabulary</div>
          <p class="hint" style="margin:6px 0 10px;">Generate rich word data &mdash; pronunciation, Uzbek meaning with an emoji, easy/normal/hard examples, two collocations and a synonym. <strong>Generate with AI</strong> opens your AI tool with the ready prompt (your pasted word list is already inside it). When the AI replies, paste the JSON into the box above &mdash; or upload the .json file &mdash; and the word preview appears instantly.</p>
          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <AiToolMenu @pick="openAdultAiTool" />
            <button class="btn btn-sm" @click="copyAdultVocabPrompt">&#128203; Copy Ready Prompt</button>
            <button class="btn btn-sm" title="Pick several .json files at once — each file becomes its own unit" @click="adultJsonInput.click()">&#11014;&#65039; Upload .json file(s)</button>
            <input ref="adultJsonInput" type="file" accept=".json,application/json" multiple style="display:none;" @change="adultJsonFilesChosen" />
          </div>
          <label class="qs-toggle" style="margin-top:10px;">
            <input id="pkgMultiUnitMode" v-model="multiMode" type="checkbox" @change="onMultiModeToggle" />
            &#128230; <strong>Multi-unit mode</strong> &mdash; paste several lists (a name line before each) and get ALL units from ONE AI reply
          </label>
          <p id="pkgAdultPromptStatus" class="hint" style="margin:8px 0 0;">{{ adultStatus }}</p>
        </div>
      </div>

      <div id="aiAutofillCard" class="ai-autofill-card">
        <div class="awa-prompt-head">&#10024; ChatGPT Auto-fill</div>
        <p class="hint" style="margin:6px 0 10px;">Generate editable teaching text or LexiGo-ready JSON. ChatGPT opens with the prompt pre-filled (it is also copied to your clipboard); paste the reply back here to review, validate and use it. No OpenAI API key is stored in LexiGo.</p>
        <textarea id="aiAutofillPrompt" v-model="ai.prompt" class="import-paste-area" rows="3" placeholder="Topic or instruction, e.g. Generate Teenager Month 12 vocabulary examples about travel."></textarea>
        <div class="row ai-autofill-actions" style="margin-top:8px; flex-wrap:wrap; gap:8px;">
          <button id="aiTextBtn" class="btn btn-sm btn-primary" :disabled="ai.busy" @click="runAutofill('text')">&#128172; ChatGPT &mdash; Auto-fill Text</button>
          <button id="aiJsonBtn" class="btn btn-sm" :disabled="ai.busy" @click="runAutofill('json')">&#123;&#125; ChatGPT &mdash; Generate JSON</button>
        </div>
        <p id="aiAutofillStatus" class="hint" style="margin:8px 0 0;" :style="ai.status ? { color: statusColor(ai.kind) } : null" aria-live="polite">{{ ai.status }}</p>
        <div v-show="ai.show" id="aiAutofillResultWrap" style="margin-top:10px;">
          <div class="row" style="align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
            <strong id="aiAutofillResultLabel" style="font-size:13px;">{{ ai.mode === 'json' ? 'Generated LexiGo JSON (editable)' : 'Generated text (editable)' }}</strong>
            <span style="flex:1;"></span>
            <button class="btn btn-sm" @click="copyAiAll">&#128203; Copy All</button>
            <button v-show="ai.mode === 'json'" class="btn btn-sm ai-json-only" @click="validateAiJson">&#10003; Validate JSON</button>
            <button v-show="ai.mode === 'json'" class="btn btn-sm ai-json-only" @click="downloadAiJson">&#11015;&#65039; Download JSON</button>
            <button class="btn btn-sm btn-primary" @click="applyAiToPackage">Use in Package</button>
          </div>
          <textarea id="aiAutofillResult" v-model="ai.result" class="import-paste-area" rows="9" placeholder="Generated content appears here. You can edit it before using or saving it."></textarea>
          <div id="aiUnitCopyList" class="ai-unit-copy-list">
            <template v-if="aiCopyUnits.length">
              <div v-for="(u, i) in aiCopyUnits" :key="i" class="ai-unit-copy-card">
                <div class="ai-unit-copy-head"><strong>{{ u.name }}</strong><button class="btn btn-sm" @click="copyAiUnit(u)">Copy {{ u.name }}</button></div>
                <pre>{{ JSON.stringify(cleanUnitForCopy(u), null, 2) }}</pre>
              </div>
              <div style="display:flex;justify-content:flex-end;"><button class="btn btn-sm btn-primary" @click="copyAiAllUnits">&#128203; Copy All Units</button></div>
            </template>
          </div>
        </div>
      </div>

      <div id="pkgImportPreview" class="import-preview">
        <template v-if="importedUnits && importedUnits.length">
          <div class="pkg-multi-head">&#128230; <strong>{{ importedUnits.length }} units</strong> &middot; {{ stagedWordTotal }} words &mdash; each becomes its own unit:</div>
          <div v-for="(u, i) in importedUnits" :key="i + ':' + u.name" class="import-preview-item pkg-multi-item">
            <span class="pkg-multi-num">{{ i + 1 }}.</span><strong>{{ u.name }}</strong><span>{{ u.words.length }} word{{ u.words.length !== 1 ? 's' : '' }}</span>
            <button class="roster-x" title="Skip this unit" @click="dropUnit(i)">&#10005;</button>
          </div>
        </template>
        <template v-else>
          <div v-for="w in importedWords" :key="w.id" class="import-preview-item"><span>{{ w.emoji || '💬' }}</span><strong>{{ w.word }}</strong><span>{{ w.uzb }}</span></div>
        </template>
      </div>
      <div id="pkgActions" :style="{ display: hasPreview ? 'flex' : 'none' }" style="gap:8px; margin-top:10px;">
        <button class="btn btn-sm" @click="clearPackage">&#10005; Clear</button>
        <button class="btn btn-primary btn-sm" @click="confirmCreate">&#10003; Create Package</button>
      </div>
    </div>
  </div>
</template>
