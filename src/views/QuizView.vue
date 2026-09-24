<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { useSession } from '../stores/session'
import { useClassroom } from '../stores/classroom'
import { initials, studentKey } from '../lib/util'
import { pickWordsForStudent, pushRecentClassWords, recentClassWordIds } from '../lib/smartReview'
import {
  applyHistory, buildQuizResult, findNextSkipTarget, guessGenderEmoji, nextAfterMark,
  quizDirectionsFor, quizPromptText, reviewBadgeFor,
} from '../lib/quiz'
import { playClap, playSad, startBgMusic, stopBgMusic } from '../lib/audio'
import { launchConfetti, showSadFace } from '../lib/fx'
import { callStudentByName, speakText } from '../lib/speech'
import QuizTimer from '../components/quiz/QuizTimer.vue'
import QuizWordCard from '../components/quiz/QuizWordCard.vue'
import AskedWordsPanel from '../components/quiz/AskedWordsPanel.vue'

const props = defineProps({ id: { type: String, required: true } })

const route = useRoute()
const router = useRouter()
const workspace = useWorkspace()
const session = useSession()
const classroom = useClassroom()
const settings = computed(() => workspace.doc.settings)

/* ---- Quiz state (reset for every student) ---- */
const phase = ref('idle') // 'idle' | 'quiz' | 'next'
const student = ref('')
const words = ref([])
const dirs = ref([])
const marks = ref([])
const current = ref(0)
const lastMark = ref(null) // index of the most recent mark, until saved/undone
const saved = ref(false) // locks answering/undo and blocks a duplicate save
const pending = ref(false) // a mark is animating before the auto-advance
const facetState = reactive({}) // word index -> { meaning: true, easy: true, ... }
const timerKey = ref(0) // bumped to restart the timer for the word on screen
const timer = ref(null)
let startedAt = null
let lastSpokenId = null
let markTimeout = null
let saveTimeout = null

const allDone = computed(() => marks.value.length > 0 && marks.value.every((m) => m !== null))
const word = computed(() => words.value[current.value])
const dir = computed(() => dirs.value[current.value] || 'en2uz')
const canSkip = computed(() => findNextSkipTarget(marks.value, current.value) !== -1)
const correctCount = computed(() => marks.value.filter((m) => m === true).length)
const wrongCount = computed(() => marks.value.filter((m) => m === false).length)
const wordCount = computed(() => settings.value.quizWordCount)

const badge = computed(() => {
  if (!settings.value.smartReviewEnabled || !word.value) return null
  const hist = workspace.doc.perClass[props.id]?.history?.[studentKey(student.value)]?.[word.value.id]
  return reviewBadgeFor(hist)
})

// A word counts as "asked" once it has been marked, or is on screen now.
const askedItems = computed(() => {
  if (phase.value !== 'quiz' || !settings.value.showAskedWords) return []
  return words.value.flatMap((w, i) => {
    const marked = marks.value[i] !== null && marks.value[i] !== undefined
    const isCurrent = i === current.value && !allDone.value
    return marked || isCurrent
      ? [{ key: w.id + ':' + i, text: quizPromptText(w, dirs.value[i]), mark: marked ? marks.value[i] : null, isCurrent }]
      : []
  })
})

/* ---- Next student (random mode, after saving) ---- */
const nextName = computed(() => classroom.nextFor(props.id))
const rosterEmpty = computed(() => !(workspace.doc.perClass[props.id]?.roster || []).length)

function clearTimeouts() {
  clearTimeout(markTimeout)
  clearTimeout(saveTimeout)
  markTimeout = saveTimeout = null
}

function stopTimer() {
  timer.value?.stop()
}

const backToHub = () => router.replace({ name: 'class-hub', params: { id: props.id } })

// Legacy startQuiz(): validate, pick + reserve words, per-word directions.
function startQuiz() {
  clearTimeouts()
  const cls = workspace.classById(props.id)
  const name = String(route.query.student || '').trim()
  if (!cls || !name) return backToHub()
  const pool = workspace.quizWordsForClass(props.id)
  const count = settings.value.quizWordCount
  if (pool.length < count) {
    alert('This class needs at least ' + count + ' words. Open Vocabulary Selection and tick some units first.')
    return backToHub()
  }
  const data = workspace.classData(props.id)
  const picked = pickWordsForStudent({
    words: pool,
    count,
    history: data.history,
    studentName: name,
    recentIds: recentClassWordIds(data),
    smartReview: settings.value.smartReviewEnabled,
  })
  // Reserve immediately, so an abandoned quiz still rotates the words.
  pushRecentClassWords(data, picked.map((w) => w.id), pool.length, count)
  if (settings.value.quizMode === 'random') classroom.markUsedToday(props.id, name)

  student.value = name
  words.value = picked
  dirs.value = quizDirectionsFor(picked, settings.value.quizDirection)
  marks.value = picked.map(() => null)
  current.value = 0
  lastMark.value = null
  saved.value = false
  pending.value = false
  for (const k of Object.keys(facetState)) delete facetState[k]
  timerKey.value++
  startedAt = Date.now()
  lastSpokenId = null
  phase.value = 'quiz'
  startBgMusic(session.isAdult)
}

// Auto-pronounce each new word — but never in UZ→EN, where the English word IS the answer.
watch([word, allDone, phase], () => {
  if (phase.value !== 'quiz' || allDone.value || !word.value) return
  if (lastSpokenId === word.value.id) return
  lastSpokenId = word.value.id
  if (dir.value === 'en2uz') speakText(word.value.word)
})

function toggleFacet(key) {
  const st = facetState[current.value] || (facetState[current.value] = {})
  st[key] = !st[key]
}

function markWord(pass) {
  if (saved.value || pending.value) return
  const i = current.value
  pending.value = true
  stopTimer()
  if (pass) { launchConfetti(); playClap() } else { playSad(); showSadFace() }
  // Short delay so the animation plays before advancing.
  markTimeout = setTimeout(() => {
    marks.value[i] = pass
    lastMark.value = i
    current.value = nextAfterMark(marks.value, i, current.value)
    pending.value = false
    timerKey.value++
  }, 380)
}

function goToNextWord() {
  if (saved.value || pending.value) return
  const target = findNextSkipTarget(marks.value, current.value)
  if (target === -1) return
  current.value = target
  timerKey.value++
}

function undoLastMark() {
  if (saved.value || lastMark.value === null) return
  const idx = lastMark.value
  lastMark.value = null
  if (marks.value[idx] === undefined) return
  marks.value[idx] = null
  current.value = idx
  timerKey.value++
}

function saveResultsAndFinishQuiz() {
  if (saved.value) return
  saved.value = true
  stopBgMusic()
  stopTimer()
  const result = buildQuizResult({
    name: student.value,
    sourceMode: session.sourceMode,
    words: words.value,
    marks: marks.value,
    startedAt,
  })
  startedAt = null
  lastMark.value = null
  try {
    const data = workspace.classData(props.id)
    applyHistory(data.history, result.name, words.value, marks.value, result.date)
    // Words were already reserved in the rotation log at quiz start.
    data.results.push(result)
  } catch (err) {
    console.error('Save Results: saving the result failed:', err)
    saved.value = false
    alert('Something went wrong saving this result. Please try "Save Results and Finish the Quiz" again.')
    return
  }
  // Give a beat for "Saved — returning..." to be visible.
  saveTimeout = setTimeout(() => {
    if (settings.value.quizMode === 'random') {
      const next = classroom.pickNextRandomStudent(props.id)
      if (next) callStudentByName(next)
      phase.value = 'next'
    } else {
      backToHub()
    }
  }, 500)
}

// Discards this session (nothing is saved) and returns to the class hub.
function cancelQuiz() {
  clearTimeouts()
  stopBgMusic()
  stopTimer()
  backToHub()
}

function startNextStudent() {
  const name = nextName.value
  if (!name) return
  classroom.markUsedToday(props.id, name)
  router.replace({ name: 'quiz', params: { id: props.id }, query: { student: name } })
}

function markNextAbsent() {
  const next = classroom.markAbsentNow(props.id, nextName.value)
  if (next) callStudentByName(next)
}

// A new ?student= (next student) reuses this component: start over completely.
watch([() => props.id, () => route.query.student], () => {
  if (route.name === 'quiz') startQuiz()
})
onMounted(startQuiz)
onBeforeUnmount(() => {
  clearTimeouts()
  stopBgMusic()
  stopTimer()
})
</script>

<template>
  <div id="sec-quiz" class="section active">
    <div id="quizLayout" class="quiz-layout">
      <aside v-show="askedItems.length" id="askedWordsPanelL" class="asked-panel asked-left">
        <AskedWordsPanel :items="askedItems" />
      </aside>
      <div class="quiz-main">
        <div class="quiz-header">
          <div id="quizAvatar" class="avatar">{{ phase === 'next' ? '🎉' : initials(student) }}</div>
          <div>
            <div id="quizName" class="quiz-student-name">{{ phase === 'next' ? '' : student }}</div>
            <div id="quizSub" class="quiz-sub">{{ phase === 'next' ? '' : 'answer ' + wordCount + ' word' + (wordCount > 1 ? 's' : '') }}</div>
          </div>
        </div>
        <div id="stepIndicator" class="step-indicator">
          <template v-if="phase === 'quiz'">
            <div
              v-for="(m, i) in marks"
              :key="i"
              class="step-dot"
              :class="{ done: m !== null, current: m === null && i === current }"
            ></div>
          </template>
        </div>

        <div id="quizWords">
          <!-- Next student prompt (random mode, after saving) -->
          <div v-if="phase === 'next'" class="word-card" style="min-height:160px;">
            <div style="text-align:center;margin-bottom:14px;">
              <div style="font-size:28px;margin-bottom:6px;">🎉</div>
              <div style="font-size:17px;font-weight:800;color:var(--text);">Quiz Complete!</div>
            </div>
            <div v-if="rosterEmpty" class="next-student-empty" style="text-align:center;">Add students on the home screen to keep going.</div>
            <div v-else-if="!nextName" class="next-student-empty" style="text-align:center;">🎉 Everyone has had a turn today. Go to the home screen and press "Reset today's picks" to go again.</div>
            <div v-else class="next-student-box" style="justify-content:center;">
              <div class="next-student-avatar">{{ guessGenderEmoji(nextName) }}</div>
              <div class="next-student-info">
                <div class="next-student-label">Next up</div>
                <div class="next-student-name">{{ nextName }}</div>
              </div>
              <button class="btn btn-call" title="Call out this student's name" @click="callStudentByName(nextName)">🔊 Call</button>
              <button class="btn btn-primary" @click="startNextStudent">▶ Start</button>
              <button class="btn" title="Mark absent for today and pick someone else" @click="markNextAbsent">🚶 Absent</button>
            </div>
          </div>

          <!-- Summary once every word is marked -->
          <template v-else-if="phase === 'quiz' && allDone">
            <div v-if="session.isAdult" class="word-card awa-card" style="min-height:140px;">
              <div class="awa-label" style="margin-bottom:10px;">Session complete</div>
              <div style="font-size:22px;font-weight:700;color:var(--text);margin-bottom:6px;">{{ correctCount }} correct &nbsp;&middot;&nbsp; {{ wrongCount }} to review</div>
              <div style="font-size:13px;color:var(--text3);">Save the results to record this student's progress.</div>
            </div>
            <div v-else class="word-card" style="min-height:140px;">
              <div style="font-size:28px;margin-bottom:10px;">🎉</div>
              <div style="font-size:20px;font-weight:800;color:var(--text);margin-bottom:6px;">Quiz Complete!</div>
              <div style="font-size:15px;color:var(--text2);">{{ correctCount }} correct &nbsp;·&nbsp; {{ wrongCount }} wrong</div>
            </div>
          </template>

          <!-- The word on screen -->
          <template v-else-if="phase === 'quiz' && word">
            <QuizWordCard
              :word="word"
              :index="current"
              :total="words.length"
              :dir="dir"
              :adult="session.isAdult"
              :badge="badge"
              :facets="facetState[current] || {}"
              @toggle="toggleFacet"
            >
              <QuizTimer
                v-if="settings.timer && settings.timer.enabled"
                ref="timer"
                :key="timerKey"
                :seconds="Number(settings.timer.seconds) || 60"
              />
            </QuizWordCard>
            <div class="mark-row">
              <button class="btn btn-danger" @click="markWord(false)">✗ Wrong</button>
              <button class="btn btn-success" @click="markWord(true)">✓ Correct</button>
            </div>
          </template>
        </div>

        <div class="quiz-footer">
          <button id="quizCancelBtn" type="button" class="btn btn-sm" @click.stop="cancelQuiz">✕ Cancel</button>
          <button
            v-show="phase === 'quiz' && lastMark !== null && !allDone && !saved"
            id="undoMarkBtn"
            type="button"
            class="btn btn-sm"
            @click.stop="undoLastMark"
          >↩️ Undo</button>
          <button
            v-show="phase === 'quiz' && !allDone"
            id="quizNextBtn"
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="!canSkip"
            @click.stop="goToNextWord"
          >Next →</button>
          <button
            v-show="phase === 'quiz' && allDone"
            id="finishSaveBtn"
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="saved"
            @click.stop="saveResultsAndFinishQuiz"
          >{{ saved ? '✓ Saved — returning...' : '💾 Save Results' }}</button>
        </div>
      </div>
      <aside v-show="askedItems.length" id="askedWordsPanel" class="asked-panel">
        <AskedWordsPanel :items="askedItems" />
      </aside>
    </div>
  </div>
</template>
