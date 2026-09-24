<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { useCardSortable } from '../components/library/useCardSortable'
import MultiGenOverlay from '../components/library/MultiGenOverlay.vue'
import { addUnitsToGroup, unitBundlePayload, unitsFromShareFile } from '../lib/importers'
import { downloadJsonFile, readFileAsText, slugForFilename } from '../lib/util'

// Units inside one group type (legacy #sec-library-units, 5299-5400, 6443-6563).
const props = defineProps({ groupTypeId: { type: String, required: true } })

const router = useRouter()
const workspace = useWorkspace()

const groupType = computed(() => workspace.groupTypeById(props.groupTypeId))
const units = computed(() => workspace.unitsOfGroup(props.groupTypeId))

// A group of the other mode (or a deleted one) sends the teacher back.
watchEffect(() => {
  if (!groupType.value || !workspace.visibleInMode(groupType.value)) router.replace({ name: 'library' })
})

const status = ref('')
const statusColor = ref('')
function setStatus(msg, color = '') {
  status.value = msg
  statusColor.value = color
}

const showMultiGen = ref(false)
const fileInput = ref(null)

const wordCount = (u) => (u.words || []).length

function openUnit(u) {
  router.push({ name: 'unit-editor', params: { groupTypeId: props.groupTypeId, unitId: u.id } })
}

function addUnit() {
  const name = prompt('Name for the new unit (e.g. "Unit 1"):')
  if (!name || !name.trim()) return
  const u = workspace.addUnit(props.groupTypeId, name, [])
  // With a custom (dragged) order in place, new units go last.
  if (units.value.some((x) => typeof x.order === 'number')) u.order = units.value.length
}

function renameUnit(u) {
  const name = prompt('Rename unit:', u.name)
  if (!name || !name.trim()) return
  u.name = name.trim()
}

function deleteUnit(u) {
  if (!confirm('Delete "' + u.name + '"? This deletes all its words.')) return
  workspace.removeUnit(u.id)
}

// Drag reorder: every unit of the group gets its new index as `order`.
function moveUnit(from, to) {
  const list = [...units.value]
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved)
  list.forEach((u, i) => { u.order = i })
}

const grid = ref(null)
const sortable = useCardSortable(grid, moveUnit)
onMounted(sortable.mount)
onBeforeUnmount(sortable.destroy)

function exportGroupTypeUnits() {
  const list = units.value
  if (!list.length) { setStatus('⚠️ No units to export yet in this group type.'); return }
  const g = groupType.value
  downloadJsonFile('lexigo-vocab-' + slugForFilename(g ? g.name : 'units') + '.json', unitBundlePayload(g ? g.name : '', list))
  setStatus('✅ Exported ' + list.length + ' unit' + (list.length !== 1 ? 's' : '') + '. Share the downloaded file with another teacher.')
}

// Accepts a single-unit export, a bundle, or a bare word array; every unit is
// created as a NEW unit here (names get " (2)" when taken).
async function handleUnitFileImport(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!file) return
  let text
  try { text = await readFileAsText(file) } catch { setStatus('⚠️ Could not read that file.'); return }
  let parsed
  try { parsed = JSON.parse(text) } catch { setStatus('⚠️ That is not a valid JSON file.'); return }
  const list = unitsFromShareFile(parsed)
  if (!list) { setStatus('⚠️ That file is not a valid LexiGo vocabulary file.'); return }
  const made = addUnitsToGroup(workspace, props.groupTypeId, list, { dedupeNames: true })
  const wordTotal = made.reduce((s, u) => s + u.words.length, 0)
  setStatus('✅ Imported ' + made.length + ' unit' + (made.length !== 1 ? 's' : '') + ' (' + wordTotal + ' word' + (wordTotal !== 1 ? 's' : '') + ').')
}

function onMultiGenCreated(note) {
  setStatus(note, 'var(--green-text)')
}
</script>

<template>
  <div id="sec-library-units" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push({ name: 'library' })">&#8592; Group types</button>
      <span id="currentGroupTypeLabel" class="class-bar-name">{{ groupType ? groupType.name : '' }}</span>
    </div>
    <div class="card" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
      <p class="hint" style="margin:0; flex:1; min-width:180px;">&#128228; Share vocabulary with other teachers: export a unit (or all units here) to a file, or import a file someone sent you.</p>
      <button class="btn btn-sm btn-primary" @click="showMultiGen = true">&#10024; Generate Multiple Units</button>
      <button class="btn btn-sm" @click="exportGroupTypeUnits">&#11015;&#65039; Export all units</button>
      <button class="btn btn-sm" @click="fileInput.click()">&#11014;&#65039; Import unit file</button>
      <input ref="fileInput" type="file" accept="application/json" style="display:none;" @change="handleUnitFileImport" />
    </div>
    <p id="unitGridImportStatus" class="hint" style="margin:-4px 0 10px;" :style="statusColor ? { color: statusColor } : null">{{ status }}</p>
    <div id="unitGrid" ref="grid" class="class-grid">
      <div v-for="u in units" :key="u.id" class="class-card" :data-id="u.id" @click="openUnit(u)">
        <div class="class-card-actions">
          <button class="btn-icon drag-handle" title="Drag to reorder" @click.stop>&#8942;&#8942;</button>
          <button class="btn-icon" title="Rename" @click.stop="renameUnit(u)">&#9999;&#65039;</button>
          <button class="btn-icon btn-del" title="Delete" @click.stop="deleteUnit(u)">&#128465;&#65047;</button>
        </div>
        <div class="class-card-icon">&#128218;</div>
        <div class="class-card-body">
          <div class="class-card-name">{{ u.name }}</div>
          <div class="class-card-meta">{{ wordCount(u) }} word{{ wordCount(u) !== 1 ? 's' : '' }}</div>
        </div>
      </div>
      <div class="class-card class-add-card" @click="addUnit">
        <div class="class-card-icon">&#43;</div>
        <div class="class-card-body">
          <div class="class-card-name">New unit</div>
          <div class="class-card-meta">e.g. Unit 1</div>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <MultiGenOverlay v-if="groupType" v-show="showMultiGen" :group-type-id="groupTypeId" @close="showMultiGen = false" @created="onMultiGenCreated" />
    </Teleport>
  </div>
</template>
