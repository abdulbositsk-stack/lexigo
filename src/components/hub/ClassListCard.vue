<script setup>
import { computed, ref } from 'vue'
import { useClassroom } from '../../stores/classroom'
import { useWorkspace } from '../../stores/workspace'

// Attendance-style class list: numbered rows, search when the class is big,
// absent / picked-today tags. Collapsed by default so the page stays short.
const props = defineProps({ classId: { type: String, required: true } })
const open = defineModel('open', { type: Boolean, default: false })

const workspace = useWorkspace()
const classroom = useClassroom()

const newName = ref('')
const search = ref('')
const nameInput = ref(null)

const roster = computed(() => workspace.doc.perClass[props.classId]?.roster || [])
const absentCount = computed(() => roster.value.filter((s) => workspace.isAbsent(props.classId, s.name)).length)

const rows = computed(() => {
  const q = search.value.trim().toLowerCase()
  return roster.value
    .map((s, i) => ({
      name: s.name,
      num: String(i + 1).padStart(2, '0'),
      used: workspace.wasUsedToday(props.classId, s.name),
      absent: workspace.isAbsent(props.classId, s.name),
    }))
    .filter((r) => !q || r.name.toLowerCase().includes(q))
})

function addName() {
  const name = newName.value.trim()
  if (name) classroom.addRosterName(props.classId, name)
  newName.value = ''
  nameInput.value?.focus()
}

function focusInput() {
  nameInput.value?.focus()
}

defineExpose({ focusInput })
</script>

<template>
  <div id="classListCard" class="card att-card">
    <button type="button" class="att-head" @click="open = !open">
      <span class="att-head-left">&#128101; Class List</span>
      <span class="att-head-right">
        <span id="attCount">{{ roster.length }} student{{ roster.length !== 1 ? 's' : '' }}{{ absentCount ? ' · ' + absentCount + ' absent' : '' }}</span>
        <span id="attCaret" class="att-caret">{{ open ? '▴' : '▾' }}</span>
      </span>
    </button>
    <div v-show="open" id="attBody" class="att-body">
      <div class="row att-add-row">
        <input id="rosterNameInput" ref="nameInput" v-model="newName" type="text" placeholder="Add student name..." @keydown.enter="addName" />
        <button class="btn" @click="addName">&#43; Add</button>
      </div>
      <div v-if="roster.length > 6" id="attSearchRow" class="row att-search-row" style="display:flex;">
        <input id="attSearch" v-model="search" type="text" placeholder="&#128269; Search students..." />
      </div>
      <div id="attRows">
        <div v-if="!roster.length" class="roster-empty">No students added yet &mdash; add each name once above.</div>
        <div v-else-if="!rows.length" class="roster-empty">No student matches &ldquo;{{ search.trim().toLowerCase() }}&rdquo;.</div>
        <template v-else>
          <div v-for="r in rows" :key="r.name" class="att-row" :class="{ used: r.used, absent: r.absent }">
            <span class="att-num">{{ r.num }}</span>
            <span class="att-name">{{ r.name }}</span>
            <span v-if="r.absent" class="att-abs-tag">absent</span>
            <span v-else-if="r.used" class="att-tick" title="Picked today">&#10003;</span>
            <button
              class="att-abs-btn" :class="{ 'is-absent': r.absent }"
              :title="r.absent ? 'Mark as present' : 'Mark as absent today'"
              @click="classroom.toggleAbsent(classId, r.name)"
            >{{ r.absent ? '🚶' : '🙋' }}</button>
            <button class="roster-x" title="Remove" @click="classroom.removeRosterName(classId, r.name)">&#10005;</button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
