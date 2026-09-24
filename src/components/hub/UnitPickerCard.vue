<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'

// SELECT UNITS — two steps: 1) the class's group type, 2) tick its units.
// Selections are remembered per class AND per group type.
const props = defineProps({ classId: { type: String, required: true } })
const emit = defineEmits(['close'])

const router = useRouter()
const workspace = useWorkspace()

const cls = computed(() => workspace.classById(props.classId))
const types = computed(() => workspace.visibleGroupTypes)
const group = computed(() => types.value.find((g) => g.id === cls.value?.groupTypeId) || null)
const unitsForGroup = computed(() => (group.value ? workspace.unitsOfGroup(group.value.id).filter(workspace.unitUsableInMode) : []))
const selectedIds = computed(() => (group.value ? workspace.selectedUnitIds(props.classId, group.value.id) : []))
const wordTotal = computed(() => workspace.quizWordsForClass(props.classId).length)

const openLibrary = () => router.push({ name: 'library' })

function assignGroupType(groupTypeId) {
  if (!cls.value || !workspace.groupTypeUsableInMode(groupTypeId)) return
  cls.value.groupTypeId = groupTypeId
}

function save(ids) {
  workspace.setSelectedUnitIds(props.classId, group.value.id, ids)
}

function toggleUnit(unitId) {
  if (!group.value) return
  const ids = selectedIds.value
  save(ids.includes(unitId) ? ids.filter((id) => id !== unitId) : [...ids, unitId])
}

const selectAll = () => group.value && save(unitsForGroup.value.map((u) => u.id))
const selectNone = () => group.value && save([])
</script>

<template>
  <div id="unitPickerCard" class="card unit-picker-card">
    <div class="unit-picker-head">
      <span class="add-form-title" style="margin:0;">&#128218; Select Units</span>
      <button class="btn btn-sm" @click="emit('close')">&#10005; Close</button>
    </div>
    <div v-if="cls" id="unitPickerBody">
      <div class="up-step-label">1 &middot; Curriculum / group type</div>
      <p v-if="!types.length" class="hint">No group types yet. <button class="btn btn-sm" @click="openLibrary">&#128218; Create one in the Library</button></p>
      <template v-else>
        <div class="up-chip-row">
          <button
            v-for="g in types" :key="g.id" type="button"
            class="up-chip" :class="{ selected: g.id === cls.groupTypeId }"
            @click="assignGroupType(g.id)"
          >{{ g.name }}</button>
        </div>

        <p v-if="!group" class="hint" style="margin-top:10px;">Choose a group type above to see its units.</p>
        <template v-else>
          <div class="up-step-label" style="margin-top:14px;">2 &middot; {{ group.name }} units</div>
          <p v-if="!unitsForGroup.length" class="hint">This group type has no units yet. <button class="btn btn-sm" @click="openLibrary">&#128218; Add units in the Library</button></p>
          <template v-else>
            <div class="up-chip-row">
              <button
                v-for="u in unitsForGroup" :key="u.id" type="button"
                class="up-chip up-unit" :class="{ selected: selectedIds.includes(u.id) }"
                @click="toggleUnit(u.id)"
              ><template v-if="selectedIds.includes(u.id)">&#10003; </template>{{ u.name }} <span class="up-count">({{ (u.words || []).length }})</span></button>
            </div>
            <div class="up-footer">
              <span class="up-selected">Selected: <strong>{{ selectedIds.length }}</strong> unit{{ selectedIds.length !== 1 ? 's' : '' }} &middot; {{ wordTotal }} word{{ wordTotal !== 1 ? 's' : '' }}</span>
              <span class="up-footer-btns">
                <button class="btn btn-sm" @click="selectAll">All</button>
                <button class="btn btn-sm" @click="selectNone">None</button>
                <button class="btn btn-primary btn-sm" @click="emit('close')">Done</button>
              </span>
            </div>
          </template>
        </template>
      </template>
    </div>
  </div>
</template>
