<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useClassroom } from '../stores/classroom'
import { usePrefs } from '../stores/prefs'
import { useWorkspace } from '../stores/workspace'
import { computeGroupStats } from '../lib/progress'
import BattleBanner from '../components/battle/BattleBanner.vue'
import ReporterCard from '../components/report/ReporterCard.vue'
import ClassProgressPanel from '../components/progress/ClassProgressPanel.vue'
import UnitPickerCard from '../components/hub/UnitPickerCard.vue'
import ClassListCard from '../components/hub/ClassListCard.vue'
import PickOneCard from '../components/hub/PickOneCard.vue'
import QuizSettingsCard from '../components/hub/QuizSettingsCard.vue'
import SessionResults from '../components/hub/SessionResults.vue'
import ClassWordsPanel from '../components/hub/ClassWordsPanel.vue'

/*
  GROUP PAGE — teacher control center. One vertical flow: three management
  cards, then Pick One → Quiz Settings → secondary controls → Battle →
  Class Progress Reporter → today's session. Words and Progress open as
  sub-views (their own routes) with a Back button.
*/
const props = defineProps({
  id: { type: String, required: true },
  subview: { type: String, default: null }, // null | 'words' | 'progress'
})

const route = useRoute()
const router = useRouter()
const workspace = useWorkspace()
const classroom = useClassroom()
const prefs = usePrefs()

const cls = computed(() => workspace.classById(props.id))
const valid = computed(() => !!cls.value && workspace.visibleInMode(cls.value))
const settings = computed(() => workspace.doc.settings)

const unitPickerOpen = ref(false)
const attListOpen = ref(false)
const unitPickerRef = ref(null)
const classListRef = ref(null)

// Fresh control-center state for every group opened.
watch(() => props.id, () => {
  unitPickerOpen.value = false
  attListOpen.value = false
  if (valid.value) {
    workspace.classData(props.id)
    // Back on the group page = Ready state; the next PICK ONE chooses fresh.
    if (classroom.nextStudent?.classId === props.id) classroom.nextStudent = null
  }
}, { immediate: true })

// Unknown class, or one from the other teaching mode: back to the list.
watch(valid, (ok) => { if (!ok) router.replace({ name: 'classes' }) }, { immediate: true })

/* ---------- Hub card summaries ---------- */
const group = computed(() => {
  const g = cls.value?.groupTypeId ? workspace.groupTypeById(cls.value.groupTypeId) : null
  return g && workspace.visibleInMode(g) ? g : null
})
const selectedIds = computed(() => (group.value ? workspace.selectedUnitIds(props.id, group.value.id) : []))
const quizWords = computed(() => (valid.value ? workspace.quizWordsForClass(props.id) : []))

const vocabSummary = computed(() => {
  if (!cls.value) return '—'
  if (!group.value) return 'No group type set'
  const n = selectedIds.value.length
  return group.value.name + ' · ' + n + ' unit' + (n !== 1 ? 's' : '') + ' · ' + quizWords.value.length + ' words'
})

const rosterSummary = computed(() => {
  const roster = workspace.doc.perClass[props.id]?.roster || []
  if (!roster.length) return 'No students yet'
  const absentN = roster.filter((s) => workspace.isAbsent(props.id, s.name)).length
  return roster.length + ' students · ' + classroom.remainingTodayCount(props.id) + ' not picked today'
    + (absentN ? ' · ' + absentN + ' absent' : '')
})

const progressSummary = computed(() => {
  const stats = computeGroupStats(workspace, props.id)
  return stats.total
    ? 'Avg ' + stats.avgScore + '% · ' + stats.total + ' student' + (stats.total !== 1 ? 's' : '')
    : 'No results yet'
})

// Progress sub-view: which units are in play.
const progressUnitsLine = computed(() => {
  if (!group.value) return null
  const names = workspace.unitsOfGroup(group.value.id)
    .filter((u) => selectedIds.value.includes(u.id))
    .map((u) => u.name)
  return group.value.name + ' — ' + (names.length ? names.join(', ') : 'no units selected')
    + ' (' + quizWords.value.length + ' words in play)'
})

/* ---------- Navigation between hub and sub-views ---------- */
// From a sub-view, go back to the hub and let ?open= open the card there.
const backToHubAndOpen = (open) => router.push({ name: 'class-hub', params: { id: props.id }, query: { open } })

async function openUnitPicker() {
  if (props.subview) return backToHubAndOpen('units')
  unitPickerOpen.value = true
  await nextTick()
  unitPickerRef.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function openClassList() {
  if (props.subview) return backToHubAndOpen('students')
  attListOpen.value = true
  await nextTick()
  classListRef.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  if (!(workspace.doc.perClass[props.id]?.roster || []).length) setTimeout(() => classListRef.value?.focusInput(), 350)
}

const openSubview = (which) => router.push({ name: which === 'words' ? 'class-words' : 'class-progress', params: { id: props.id } })
const closeSubview = () => router.push({ name: 'class-hub', params: { id: props.id } })
const openGroupProgress = () => router.push({ name: 'group-progress', params: { classId: props.id }, query: { from: 'class' } })

// Other screens can deep-link into the hub with ?open=units|students.
watch(() => route.query.open, async (open) => {
  if (!open || props.subview || !valid.value) return
  const { open: _drop, ...rest } = route.query
  await router.replace({ query: rest })
  if (open === 'units') openUnitPicker()
  else if (open === 'students') openClassList()
}, { immediate: true })

/* ---------- Start quiz ---------- */
function startQuiz(manualName) {
  let name
  const random = settings.value.quizMode !== 'manual'
  if (random) {
    name = classroom.nextFor(props.id)
    if (!name) {
      const roster = workspace.doc.perClass[props.id]?.roster || []
      if (roster.length === 0) alert('Add at least one student to the class list first.')
      else alert('Everyone has had a turn today. Press "Reset today\'s picks" to go again.')
      return false
    }
  } else {
    name = String(manualName || '').trim()
    if (!name) return false
  }
  if (quizWords.value.length < settings.value.quizWordCount) {
    alert('This class needs at least ' + settings.value.quizWordCount + ' words. Open Vocabulary Selection and tick some units first.')
    openUnitPicker()
    return false
  }
  if (random) classroom.markUsedToday(props.id, name)
  router.push({ name: 'quiz', params: { id: props.id }, query: { student: name } })
  return true
}
</script>

<template>
  <div v-if="valid" id="sec-home" class="section active">
    <!-- Words sub-view -->
    <ClassWordsPanel v-if="subview === 'words'" :class-id="id" @back="closeSubview" @pick-units="openUnitPicker" />

    <!-- Progress sub-view -->
    <div v-else-if="subview === 'progress'" id="panel-progress">
      <div class="subview-bar">
        <button class="btn btn-sm" @click="closeSubview">&#8592; Back to group</button>
        <span class="class-bar-name">&#128200; Students' Progress</span>
      </div>
      <div class="card">
        <div class="pg-sections">
          <span class="pg-sec" @click="openUnitPicker">&#128218; Unit Selection</span>
          <span class="pg-sec" @click="openClassList">&#128101; Students</span>
          <span class="pg-sec active">&#128200; Progress</span>
        </div>
        <p id="progressUnitsLine" class="hint" style="margin:8px 0 0;">
          <template v-if="progressUnitsLine">&#128218; {{ progressUnitsLine }}</template>
          <template v-else>No group type set — open Vocabulary Selection to choose units.</template>
        </p>
        <div style="margin-top:10px;">
          <button class="btn btn-primary btn-sm" @click="openGroupProgress">&#128202; Full analytics dashboard &rarr;</button>
        </div>
      </div>
      <ClassProgressPanel :class-id="id" />
    </div>

    <!-- Group hub -->
    <div v-else id="groupHub">
      <div class="hub-grid">
        <button type="button" class="hub-card" @click="openUnitPicker">
          <span class="hub-icon">&#128218;</span>
          <span class="hub-title">Vocabulary<br />Selection</span>
          <span id="hubVocabSummary" class="hub-sub">{{ vocabSummary }}</span>
          <span class="hub-cta">Select units &rarr;</span>
        </button>
        <button type="button" class="hub-card" @click="openClassList">
          <span class="hub-icon">&#128101;</span>
          <span class="hub-title">List of<br />Names</span>
          <span id="hubRosterSummary" class="hub-sub">{{ rosterSummary }}</span>
          <span class="hub-cta">Manage students &rarr;</span>
        </button>
        <button type="button" class="hub-card" @click="openSubview('progress')">
          <span class="hub-icon">&#128200;</span>
          <span class="hub-title">Students'<br />Progress</span>
          <span id="hubProgressSummary" class="hub-sub">{{ progressSummary }}</span>
          <span class="hub-cta">View progress &rarr;</span>
        </button>
      </div>

      <UnitPickerCard v-if="unitPickerOpen" ref="unitPickerRef" :class-id="id" @close="unitPickerOpen = false" />

      <ClassListCard ref="classListRef" v-model:open="attListOpen" :class-id="id" />

      <PickOneCard :class-id="id" :start-quiz="startQuiz" @open-class-list="openClassList" />

      <QuizSettingsCard />

      <div class="secondary-controls">
        <button class="btn btn-sm" @click="classroom.resetTodaysPicks(id)">&#128260; Reset Today's Picks</button>
        <button class="btn btn-sm nameCallMuteBtn" :class="{ muted: prefs.nameCallMuted }" @click="prefs.nameCallMuted = !prefs.nameCallMuted">
          <template v-if="prefs.nameCallMuted">&#128263; Unmute name calling</template>
          <template v-else>&#128266; Mute name calling</template>
        </button>
      </div>

      <BattleBanner :class-id="id" />

      <ReporterCard :class-id="id" />

      <SessionResults :class-id="id" />
    </div>
  </div>
</template>
