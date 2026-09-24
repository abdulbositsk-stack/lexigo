<script setup>
import { computed, nextTick, ref } from 'vue'
import { useClassroom } from '../../stores/classroom'
import { useWorkspace } from '../../stores/workspace'
import { callStudentByName } from '../../lib/speech'
import { guessGenderEmoji } from '../../lib/quiz'

// PICK ONE: one explicit tap picks a student among those not yet picked
// today; the name is only consumed when their quiz actually starts.
// `startQuiz(manualName)` comes from the hub and returns true on success.
const props = defineProps({
  classId: { type: String, required: true },
  startQuiz: { type: Function, required: true },
})
const emit = defineEmits(['open-class-list'])

const workspace = useWorkspace()
const classroom = useClassroom()

const settings = computed(() => workspace.doc.settings)
const isRandom = computed(() => settings.value.quizMode !== 'manual')
const rosterSize = computed(() => (workspace.doc.perClass[props.classId]?.roster || []).length)
const remaining = computed(() => classroom.remainingTodayCount(props.classId))
const picked = computed(() => classroom.nextFor(props.classId))

const manualName = ref('')
const manualInput = ref(null)

function pickOneNow() {
  const name = classroom.pickNextRandomStudent(props.classId)
  if (name) callStudentByName(name)
}

function markAbsent(name) {
  const next = classroom.markAbsentNow(props.classId, name)
  if (next) callStudentByName(next)
}

async function togglePickMode() {
  settings.value.quizMode = isRandom.value ? 'manual' : 'random'
  if (!isRandom.value) {
    await nextTick()
    manualInput.value?.focus()
  }
}

function startManual() {
  if (!manualName.value.trim()) { manualInput.value?.focus(); return }
  if (props.startQuiz(manualName.value)) manualName.value = ''
}
</script>

<template>
  <div id="pickOneCard" class="card pick-card">
    <div v-show="isRandom" id="randomModePanel">
      <div id="pickOneBody">
        <div v-if="!rosterSize" class="pick-ready">
          <div class="pick-ready-icon">&#128101;</div>
          <div class="pick-ready-title">No students yet</div>
          <div class="pick-ready-sub">Add your class list first, then pick names at random.</div>
          <button class="btn btn-primary pick-big-btn" @click="emit('open-class-list')">&#43; Add students</button>
        </div>
        <div v-else-if="!picked && remaining === 0" class="pick-ready">
          <div class="pick-ready-icon">&#127881;</div>
          <div class="pick-ready-title">Everyone has had a turn today!</div>
          <div class="pick-ready-sub">Use &ldquo;Reset Today's Picks&rdquo; below to start another round.</div>
        </div>
        <div v-else-if="!picked" class="pick-ready">
          <div class="pick-ready-icon">&#127922;</div>
          <div class="pick-ready-title">Ready to Pick</div>
          <div class="pick-ready-sub">{{ remaining }} student{{ remaining !== 1 ? 's' : '' }} waiting for a turn today.</div>
          <button class="btn btn-primary pick-big-btn" @click="pickOneNow">&#127922; PICK ONE</button>
        </div>
        <div v-else class="pick-chosen">
          <div class="pick-chosen-label">&#127919; TODAY'S STUDENT</div>
          <div class="pick-chosen-row">
            <div class="next-student-avatar">{{ guessGenderEmoji(picked) }}</div>
            <div class="pick-chosen-name">{{ picked }}</div>
          </div>
          <div class="pick-chosen-btns">
            <button class="btn btn-call" title="Call out this student's name" @click="callStudentByName(picked)">&#128266; Call</button>
            <button class="btn btn-primary pick-big-btn" @click="startQuiz()">&#9654; START QUIZ</button>
            <button class="btn" @click="pickOneNow">&#127922; PICK ONE AGAIN</button>
            <button class="btn" title="Mark absent for today and pick someone else" @click="markAbsent(picked)">&#128694; Absent</button>
          </div>
        </div>
      </div>
    </div>
    <div v-show="!isRandom" id="manualModePanel">
      <p class="hint" style="margin-bottom:8px;">Type the student's name to start their quiz.</p>
      <div class="row">
        <input id="studentNameInput" ref="manualInput" v-model="manualName" type="text" placeholder="Student name..." @keydown.enter="startManual" />
        <button class="btn btn-primary" @click="startManual">&#9654; Start</button>
      </div>
    </div>
    <button id="pickModeLink" type="button" class="pick-mode-link" @click="togglePickMode">
      <template v-if="isRandom">&#9000;&#65039; Prefer typing? Enter a name instead</template>
      <template v-else>&#127922; Back to random Pick One</template>
    </button>
  </div>
</template>
