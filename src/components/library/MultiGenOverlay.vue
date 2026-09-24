<script setup>
import { computed, reactive, ref } from 'vue'
import { useWorkspace } from '../../stores/workspace'
import {
  addUnitsToGroup, adultUnitWordsFromJsonText, fileKey, mgBaseName, mgSplitPasted, parseMultiUnitJson,
  unitsFromJsonFileText,
} from '../../lib/importers'
import { adultVocabMultiPromptText, AUTOFILL_MAX_ENCODED, launchAiTool } from '../../lib/aiPrompts'
import { extractFileText } from '../../lib/fileText'
import { copyText, readFileAsText } from '../../lib/util'

/*
  Multi-unit generator (legacy #mgOverlay, 5859-6231). Step 1 collects lists,
  step 2 hands prompt + lists to the teacher's AI tool, step 3 turns the JSON
  reply into units of this group type. Only ChatGPT can be pre-filled via URL.
  Emits `close`, and `created` with the note for the unit grid.
*/
const props = defineProps({ groupTypeId: { type: String, required: true } })
const emit = defineEmits(['close', 'created'])

const workspace = useWorkspace()
const groupType = computed(() => workspace.groupTypeById(props.groupTypeId))

const pasteText = ref('')
const fileSections = reactive([]) // [{ name, text, count, fileKey }]
const processedKeys = new Set()
const fileStatus = ref('')
const aiStatus = ref('')
const resultText = ref('')
const resultStatus = ref('')
let createLock = false

const filesInput = ref(null)
const folderInput = ref(null)
const jsonInput = ref(null)

const sectionRows = computed(() => [
  ...mgSplitPasted(pasteText.value).map((s) => ({ name: s.name, count: s.count, file: -1 })),
  ...fileSections.map((f, i) => ({ name: f.name, count: f.count, file: i })),
])

const parsedResult = computed(() => {
  const t = resultText.value.trim()
  const multi = t ? parseMultiUnitJson(t) : null
  const flat = !multi && t ? adultUnitWordsFromJsonText(t) : null
  return { multi, flat }
})
const canCreate = computed(() => !!(parsedResult.value.multi || (parsedResult.value.flat && parsedResult.value.flat.length)))
const detectedStatus = computed(() => {
  const { multi, flat } = parsedResult.value
  if (multi) {
    const tw = multi.reduce((s, u) => s + u.words.length, 0)
    return '📦 ' + multi.length + ' unit' + (multi.length !== 1 ? 's' : '') + ' · ' + tw + ' words detected: ' + multi.map((u) => u.name).join(', ')
  }
  if (flat && flat.length) return '📄 ' + flat.length + ' words detected (single list) — they will become one unit.'
  return ''
})
// Messages from actions win over the live "detected" line until the reply changes.
const shownResultStatus = computed(() => resultStatus.value || detectedStatus.value)
function onResultInput() {
  resultStatus.value = ''
}

function removeFile(i) {
  fileSections.splice(i, 1)
}

async function filesChosen(e) {
  const files = Array.from(e.target.files || []).filter((f) => /\.(txt|csv|json|md|pdf|docx)$/i.test(f.name))
  e.target.value = ''
  if (!files.length) {
    fileStatus.value = '⚠️ No readable files found (.txt, .csv, .md, .pdf, .docx or .json).'
    return
  }
  fileStatus.value = '⏳ Reading ' + files.length + ' file' + (files.length !== 1 ? 's' : '') + '…'
  let added = 0
  let movedJson = 0
  const failed = []
  for (const f of files) {
    let text = ''
    try {
      text = await extractFileText(f)
    } catch {
      failed.push(f.name)
      continue
    }
    // A finished AI reply uploaded here by mistake belongs in step 3.
    if (/\.json$/i.test(f.name) && parseMultiUnitJson(text) && !resultText.value.trim()) {
      resultText.value = text
      resultStatus.value = ''
      movedJson++
      continue
    }
    const count = text.split(/\r?\n/).filter((l) => l.trim()).length
    const key = fileKey(f)
    if (processedKeys.has(key) || fileSections.some((x) => x.fileKey === key)) {
      failed.push(f.name + ' (duplicate)')
      continue
    }
    if (count) {
      fileSections.push({ name: mgBaseName(f.webkitRelativePath || f.name), text: text.trim(), count, fileKey: key })
      processedKeys.add(key)
      added++
    } else failed.push(f.name)
  }
  let msg = ''
  if (added) msg += '✓ Added ' + added + ' file' + (added !== 1 ? 's' : '') + ' as unit lists.'
  if (movedJson) msg += (msg ? ' ' : '') + 'ℹ️ ' + movedJson + ' finished AI ' + (movedJson !== 1 ? 'replies' : 'reply') + ' moved straight to step 3.'
  if (failed.length) msg += (msg ? ' ' : '') + '⚠️ Could not read: ' + failed.join(', ') + '.'
  fileStatus.value = msg
}

function buildSourceText() {
  const pieces = []
  const pasted = pasteText.value.trim()
  if (pasted) pieces.push(pasted)
  for (const f of fileSections) pieces.push('## ' + f.name + '\n' + f.text)
  return pieces.join('\n\n')
}

function openAi(tool) {
  const srcText = buildSourceText()
  if (!srcText) {
    aiStatus.value = '⚠️ Add at least one vocabulary list first — paste it or upload files.'
    return
  }
  const { name, canAutofill, opened, copied } = launchAiTool(tool, adultVocabMultiPromptText(srcText), { limit: AUTOFILL_MAX_ENCODED })
  if (!opened) {
    aiStatus.value = '⚠️ Pop-up blocked — allow pop-ups for this site, or use “Copy prompt” and open ' + name + ' yourself.'
    return
  }
  copied.then((ok) => {
    if (ok) {
      aiStatus.value = canAutofill
        ? ('✅ ' + name + ' opened with the prompt AND all your lists already inside — just send it. (Also on your clipboard as a backup.)')
        : ('✅ Prompt + all your lists copied — ' + name + ' opened. Paste (Ctrl/Cmd+V), send, then bring the JSON reply back to step 3.')
    } else {
      aiStatus.value = canAutofill
        ? ('✅ ' + name + ' opened with everything already filled in — just send it.')
        : ('⚠️ Could not copy automatically — use “Copy prompt”, then paste it into ' + name + '.')
    }
  })
}

async function copyPrompt() {
  const srcText = buildSourceText()
  const ok = await copyText(adultVocabMultiPromptText(srcText))
  if (!ok) aiStatus.value = '⚠️ Could not copy — please try again.'
  else aiStatus.value = srcText
    ? '✅ Prompt copied with all your lists inside — paste it into any AI tool.'
    : '✅ Prompt copied (with a placeholder) — add your lists in the AI chat, or paste them here first and copy again.'
}

function finish(note) {
  setTimeout(() => {
    emit('created', note)
    emit('close')
    createLock = false
  }, 650)
}

function createUnits() {
  if (createLock) return
  const { multi, flat } = parsedResult.value
  let list = []
  if (multi) list = multi
  else if (flat && flat.length) {
    const firstName = (mgSplitPasted(pasteText.value)[0] || {}).name
    list = [{ name: firstName || 'Imported unit', words: flat }]
  }
  if (!list.length) {
    resultStatus.value = '⚠️ That doesn’t look like the AI’s JSON reply — paste the whole {"units":[...]} answer.'
    return
  }
  createLock = true
  try {
    const made = addUnitsToGroup(workspace, props.groupTypeId, list)
    const tw = made.reduce((s, u) => s + u.words.length, 0)
    resultText.value = ''
    resultStatus.value = '✓ Created ' + made.length + ' unit' + (made.length !== 1 ? 's' : '') + ' (' + tw + ' words). Returning to Units…'
    finish('✓ Created ' + made.length + ' unit' + (made.length !== 1 ? 's' : '') + ': ' + made.map((u) => u.name).join(', '))
  } catch (e) {
    createLock = false
    resultStatus.value = '❌ Could not create units: ' + e.message
  }
}

async function jsonChosen(e) {
  const files = Array.from(e.target.files || [])
  e.target.value = ''
  if (!files.length) return
  if (files.length === 1) {
    try {
      resultText.value = await readFileAsText(files[0])
      resultStatus.value = ''
    } catch {
      resultStatus.value = '⚠️ Could not read that file.'
    }
    return
  }
  // Several .json files -> create straight away, one (or more) unit per file.
  const made = []
  const failed = []
  for (const f of files) {
    let list = null
    try { list = unitsFromJsonFileText(f.name, await readFileAsText(f)) } catch { list = null }
    if (list && list.length) made.push(...addUnitsToGroup(workspace, props.groupTypeId, list, { fallbackEmoji: '📖' }).map((u) => u.name))
    else failed.push(f.name)
  }
  let msg = ''
  if (made.length) msg += '✓ Created ' + made.length + ' unit' + (made.length !== 1 ? 's' : '') + ': ' + made.join(', ') + '.'
  if (failed.length) msg += (msg ? ' ' : '') + '⚠️ Skipped: ' + failed.join(', ') + '.'
  resultStatus.value = msg || '⚠️ No usable word JSON in those files.'
  if (made.length) finish('✓ Created ' + made.length + ' unit' + (made.length !== 1 ? 's' : '') + ' from uploaded JSON files.')
}
</script>

<template>
  <div id="mgOverlay" class="activity-overlay" style="display:flex;" aria-hidden="false">
    <div class="activity-card mg-card">
      <div class="activity-head">
        <span class="activity-title">&#10024; Generate Multiple Units <span id="mgGroupName" class="mg-gt">{{ groupType ? '· ' + groupType.name : '' }}</span></span>
        <span class="activity-actions"><button class="btn btn-sm" @click="emit('close')">&#10005; Close</button></span>
      </div>
      <div class="activity-body">
        <div class="mg-step"><span class="mg-step-num">1</span> Add your vocabulary lists</div>
        <p class="hint" style="margin:0 0 6px;">Paste several lists in one go &mdash; start each unit with a name line (e.g. <strong>Unit 5 - Animals</strong> or <strong>## Food</strong>), then its words. Or upload files/a whole folder (.txt, .csv, .md, .pdf, .docx or .json): every file becomes its own unit, named after the file.</p>
        <textarea id="mgPasteArea" v-model="pasteText" class="import-paste-area" rows="6" :placeholder="'Unit 5 - Animals\ndog - it\ncat - mushuk\n\nUnit 6 - Food\nbread - non\nmilk - sut'"></textarea>
        <div class="row mg-upload-row">
          <button class="btn btn-sm" @click="filesInput.click()">&#128196; Upload files</button>
          <button class="btn btn-sm" @click="folderInput.click()">&#128193; Upload a folder</button>
        </div>
        <input ref="filesInput" type="file" multiple accept=".txt,.csv,.json,.md,.pdf,.docx" style="display:none;" @change="filesChosen" />
        <input ref="folderInput" type="file" webkitdirectory style="display:none;" @change="filesChosen" />
        <p id="mgFileStatus" class="hint" style="margin:6px 0 0;">{{ fileStatus }}</p>
        <div id="mgSections" class="mg-sections">
          <template v-if="sectionRows.length">
            <div class="mg-sec-head">{{ sectionRows.length }} unit{{ sectionRows.length !== 1 ? 's' : '' }} ready to send:</div>
            <div v-for="(r, n) in sectionRows" :key="n + ':' + r.name" class="mg-sec-row">
              <span class="mg-sec-num">{{ n + 1 }}.</span>
              <span class="mg-sec-name">{{ r.name }}</span>
              <span>{{ r.count }} line{{ r.count !== 1 ? 's' : '' }}{{ r.file >= 0 ? ' · file' : '' }}</span>
              <button v-if="r.file >= 0" class="mg-sec-x" title="Remove this file" @click="removeFile(r.file)">&#10005;</button>
            </div>
          </template>
        </div>

        <div class="mg-step"><span class="mg-step-num">2</span> Generate with your AI tool</div>
        <p class="hint" style="margin:0 0 6px;">One tap opens the tool with the ready prompt <em>and all your lists inside it</em> (ChatGPT auto-fills; the others get it on your clipboard &mdash; just paste and send).</p>
        <div class="row mg-ai-row">
          <button class="btn btn-sm btn-primary" @click="openAi('copilot')">&#129302; Copilot</button>
          <button class="btn btn-sm" @click="openAi('gemini')">&#10024; Gemini AI</button>
          <button class="btn btn-sm" @click="openAi('claude')">&#127775; Claude AI</button>
          <button class="btn btn-sm" @click="openAi('chatgpt')">&#128172; ChatGPT <span class="mg-note">(auto-fills)</span></button>
          <button class="btn btn-sm" @click="copyPrompt">&#128203; Copy prompt</button>
        </div>
        <p id="mgAiStatus" class="hint" style="margin:6px 0 0;">{{ aiStatus }}</p>

        <div class="mg-step"><span class="mg-step-num">3</span> Bring the AI&rsquo;s JSON reply back &mdash; everything is created here</div>
        <textarea id="mgResultArea" v-model="resultText" class="import-paste-area" rows="5" placeholder='Paste the whole {"units":[...]} reply here...' @input="onResultInput"></textarea>
        <div class="row" style="margin-top:8px; align-items:center; flex-wrap:wrap; gap:8px;">
          <button class="btn btn-sm" @click="jsonInput.click()">&#11014;&#65039; Upload .json file(s)</button>
          <input ref="jsonInput" type="file" accept=".json,application/json" multiple style="display:none;" @change="jsonChosen" />
          <span style="flex:1;"></span>
          <button id="mgCreateBtn" class="btn btn-primary" :disabled="!canCreate" @click="createUnits">&#10003; Create units</button>
        </div>
        <p id="mgResultStatus" class="hint" style="margin:6px 0 0;">{{ shownResultStatus }}</p>
      </div>
    </div>
  </div>
</template>
