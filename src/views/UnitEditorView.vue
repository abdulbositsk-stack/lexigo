<script setup>
import { computed, reactive, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { useSession } from '../stores/session'
import WordListItem from '../components/library/WordListItem.vue'
import AiToolMenu from '../components/library/AiToolMenu.vue'
import { importWordsJsonIntoUnit, materializeWords, unitExportPayload } from '../lib/importers'
import { adultVocabPromptText, launchAiTool, unitImportPromptText } from '../lib/aiPrompts'
import { copyText, downloadJsonFile, generateId, readFileAsText, slugForFilename } from '../lib/util'

// Words of one library unit (legacy #sec-unit-editor, 5358-5540, 6303-6440).
const props = defineProps({
  groupTypeId: { type: String, required: true },
  unitId: { type: String, required: true },
})

const router = useRouter()
const workspace = useWorkspace()
const session = useSession()

const unit = computed(() => workspace.unitById(props.unitId))
watchEffect(() => {
  if (!unit.value || !workspace.unitUsableInMode(unit.value)) router.replace({ name: 'library-units', params: { groupTypeId: props.groupTypeId } })
})

/* ---------- Add a word ---------- */
const form = reactive({ emoji: '', word: '', uzb: '', example: '' })
const wordInput = ref(null)

function addUnitWord() {
  const u = unit.value
  if (!u) return
  const word = form.word.trim()
  if (!word) { wordInput.value.focus(); return }
  const example = form.example.trim()
  u.words.push({ id: generateId(), word, emoji: form.emoji.trim() || '💬', uzb: form.uzb.trim(), examples: example ? [example] : [] })
  Object.assign(form, { emoji: '', word: '', uzb: '', example: '' })
  wordInput.value.focus()
}

function deleteUnitWord(w) {
  const u = unit.value
  if (u) u.words = u.words.filter((x) => x.id !== w.id)
}

/* ---------- Search ---------- */
const search = ref('')
const filtered = computed(() => {
  const words = unit.value ? unit.value.words : []
  const q = search.value.trim().toLowerCase()
  return q ? words.filter((w) => w.word.toLowerCase().includes(q) || (w.uzb || '').toLowerCase().includes(q)) : words
})
const total = computed(() => (unit.value ? unit.value.words.length : 0))

/* ---------- Import with AI ---------- */
const importOpen = ref(false)
const pasteText = ref('')
const importStatus = ref('')
const jsonInput = ref(null)

// The teacher's pasted list, or (Teens/Adult) the unit's own words so a simple
// list can be upgraded to the enhanced format.
function adultPromptList() {
  let t = pasteText.value.trim()
  if (!t && unit.value && unit.value.words.length) t = unit.value.words.map((w) => w.word + (w.uzb ? ' - ' + w.uzb : '')).join('\n')
  return t
}
const promptText = () => (session.isAdult ? adultVocabPromptText(adultPromptList()) : unitImportPromptText())

async function copyUnitImportPrompt() {
  const ok = await copyText(promptText())
  importStatus.value = ok ? '✅ Prompt copied — paste it into your AI chat.' : '⚠️ Could not copy automatically. Select and copy the prompt manually.'
}

function openAiTool(tool) {
  const { name, canAutofill, opened, copied } = launchAiTool(tool, promptText())
  if (!opened) {
    importStatus.value = '⚠️ Pop-up blocked. Please allow pop-ups for this site, then try again — or copy the prompt manually and open ' + name + ' yourself.'
    return
  }
  copied.then((ok) => {
    if (ok) {
      importStatus.value = canAutofill
        ? ('✅ ' + name + ' opened with the prompt already filled in — just attach your material and send. (The prompt is also on your clipboard as a backup.)')
        : ('✅ Prompt copied — ' + name + ' opened in a new tab. Paste it in (Ctrl/Cmd+V), attach your material, then paste the JSON reply back here.')
    } else {
      importStatus.value = canAutofill
        ? ('✅ ' + name + ' opened with the prompt already filled in — just attach your material and send.')
        : ('⚠️ Could not copy automatically — ' + name + " opened, but you'll need to copy the prompt manually below.")
    }
  })
}

function importJson(text) {
  if (!unit.value) return
  importStatus.value = importWordsJsonIntoUnit(unit.value, text).message
}

function importFromTextarea() {
  const text = pasteText.value.trim()
  if (!text) return
  importJson(text)
  pasteText.value = ''
}

async function handleJsonFile(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!file) return
  try { importJson(await readFileAsText(file)) } catch { importStatus.value = '⚠️ Could not read that file.' }
}

/* ---------- Export / copy to the other mode ---------- */
function exportCurrentUnit() {
  const u = unit.value
  if (!u) return
  const payload = unitExportPayload(u)
  downloadJsonFile('lexigo-vocab-' + slugForFilename(u.name) + '.json', payload)
  importStatus.value = '✅ "' + u.name + '" exported (' + payload.words.length + ' word' + (payload.words.length !== 1 ? 's' : '') + '). Share the downloaded file with another teacher.'
}

// Explicit, deliberate vocabulary transfer between the two isolated modes.
function copyCurrentUnitToOtherMode() {
  const source = unit.value
  if (!source) return
  const targetMode = session.sourceMode === 'kids' ? 'adult' : 'kids'
  const label = targetMode === 'adult' ? 'Adult' : 'Kids'
  if (!confirm('Copy "' + source.name + '" and its ' + source.words.length + ' words to ' + label + ' mode?')) return
  const sourceGroup = workspace.groupTypeById(source.groupTypeId)
  const groupName = String((sourceGroup && sourceGroup.name) || '').trim().toLowerCase()
  let targetGroup = workspace.doc.groupTypes.find((g) => (g.sourceMode || 'kids') === targetMode && g.name.trim().toLowerCase() === groupName)
  if (!targetGroup) {
    targetGroup = { id: generateId(), name: (sourceGroup && sourceGroup.name) || 'Imported', sourceMode: targetMode }
    workspace.doc.groupTypes.push(targetGroup)
  }
  const words = materializeWords(source.words.map((w) => ({
    ...w,
    id: null,
    examples: Array.isArray(w.examples) ? [...w.examples] : (w.examples && typeof w.examples === 'object' ? { ...w.examples } : []),
  })))
  workspace.doc.units.push({ id: generateId(), groupTypeId: targetGroup.id, name: source.name + ' (copy)', sourceMode: targetMode, words })
  alert('Copied to ' + label + ' mode. It remains separate until you switch modes.')
}
</script>

<template>
  <div id="sec-unit-editor" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push({ name: 'library-units', params: { groupTypeId } })">&#8592; Units</button>
      <span id="currentUnitLabel" class="class-bar-name">{{ unit ? unit.name : '' }}</span>
      <button id="copyUnitModeBtn" class="btn btn-sm" style="margin-left:auto;" @click="copyCurrentUnitToOtherMode">&#128203; Copy to other mode</button>
      <button class="btn btn-sm" style="margin-left:8px;" @click="exportCurrentUnit">&#11015;&#65039; Export this unit</button>
    </div>

    <div class="add-form">
      <p class="add-form-title">&#43; Add new word</p>
      <div class="form-row">
        <input id="uNewEmoji" v-model="form.emoji" type="text" placeholder="&#128196; emoji" style="text-align:center; font-size:16px;" maxlength="4" />
        <input id="uNewWord" ref="wordInput" v-model="form.word" type="text" placeholder="English word" />
        <input id="uNewUzb" v-model="form.uzb" type="text" placeholder="Translation" />
        <button class="btn btn-primary btn-sm" @click="addUnitWord">&#43; Add</button>
      </div>
      <input id="uNewExample" v-model="form.example" type="text" placeholder="Example sentence (optional)" style="margin-top:7px;" />
    </div>

    <div class="import-form">
      <button id="unitImportToggleBtn" class="import-toggle" @click="importOpen = !importOpen">&#129302; Import vocab with AI</button>
      <div id="unitImportBody" class="import-body" :style="{ display: importOpen ? 'block' : 'none' }">
        <p class="hint" style="margin-bottom:8px;">Pick your AI tool below &mdash; the prompt is copied automatically and the tool opens in a new tab. Just paste it in (Ctrl/Cmd+V), attach your lesson material, then paste the JSON it gives back below. You can also upload a vocabulary file exported by another teacher &mdash; it will be added to this unit.</p>
        <div class="row" style="margin-bottom:8px; flex-wrap:wrap;">
          <AiToolMenu @pick="openAiTool" />
          <button class="btn btn-sm" @click="copyUnitImportPrompt">&#128203; Just copy prompt</button>
          <button class="btn btn-sm" @click="jsonInput.click()">&#11014;&#65039; Upload .json file</button>
        </div>
        <p class="hint adult-only" style="margin:2px 0 10px;">In Teens/Adult mode these buttons use the <strong>enhanced</strong> prompt &mdash; pronunciation, Uzbek meaning with an emoji, easy/normal/hard examples, two collocations and a synonym &mdash; and the JSON it returns imports here automatically.</p>
        <input ref="jsonInput" type="file" accept="application/json" style="display:none;" @change="handleJsonFile" />
        <div class="import-sep">— or paste JSON directly —</div>
        <textarea id="unitImportPasteArea" v-model="pasteText" class="import-paste-area" placeholder='[{"word":"Apple","uzb":"Olma","emoji":"🍎","examples":["I eat an apple every day."]}]'></textarea>
        <div style="display:flex; justify-content:flex-end; margin-top:6px;">
          <button class="btn btn-primary btn-sm" @click="importFromTextarea">&#43; Add to unit</button>
        </div>
        <p id="unitImportStatus" class="hint" style="margin:6px 0 0;">{{ importStatus }}</p>
      </div>
    </div>

    <div class="search-bar">
      <input id="unitWordSearch" v-model="search" type="text" placeholder="&#128269; Search words..." />
      <span id="unitWordCountLabel" class="word-count">{{ total }} word{{ total !== 1 ? 's' : '' }}</span>
    </div>
    <div id="unit-word-list-container">
      <div v-if="!filtered.length" class="roster-empty">No words yet. Add one above, or import a list.</div>
      <WordListItem v-for="w in filtered" :key="w.id" :word="w">
        <button class="btn-icon btn-del" title="Delete" @click="deleteUnitWord(w)">&#128465;&#65047;</button>
      </WordListItem>
    </div>
  </div>
</template>
