<script setup>
// Word Battle arena (legacy #sec-battle, openBattleSetup / startBattle / renderBattle).
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { useSession } from '../stores/session'
import { usePrefs } from '../stores/prefs'
import BattleSetup from '../components/battle/BattleSetup.vue'
import {
  BATTLE_MAX_FIGHTERS, BATTLE_RESULTS_CAP, buildBattleEntry, fmtBattleTime, pickBattleWordSets,
  rankBattleRows, savedBattleWordCount, todaysBattleFinalists,
} from '../lib/battle'
import { recentClassWordIds, pushRecentClassWords } from '../lib/smartReview'
import {
  playBattleApplause, playBattleFanfare, playClap, playSad, startBattleMusic, startFightMusic, stopBattleApplause, stopBattleMusic,
} from '../lib/audio'
import { callStudentByName, speakText } from '../lib/speech'
import { initials, shuffleArray } from '../lib/util'

const props = defineProps({ id: { type: String, required: true } })
const router = useRouter()
const workspace = useWorkspace()
const session = useSession()
const prefs = usePrefs()

const words = computed(() => workspace.quizWordsForClass(props.id))

const setup = ref(null) // { names, words, seconds }  (seconds 0 = no countdown)
const battle = ref(null)

/* ---- timers (all cleared on leave/unmount) ---- */
let wordTimerId = null
const timeouts = new Set()
function later(fn, ms) {
  const t = setTimeout(() => { timeouts.delete(t); fn() }, ms)
  timeouts.add(t)
}
function clearBattleTimer() {
  if (wordTimerId) { clearInterval(wordTimerId); wordTimerId = null }
}
function clearAllTimers() {
  clearBattleTimer()
  timeouts.forEach(clearTimeout)
  timeouts.clear()
}

/* ---- music: lobby march vs fight theme, honouring the mute toggle ---- */
let musicMode = 'march'
function playMusic() {
  if (prefs.battleMusicMuted) return
  if (musicMode === 'fight') startFightMusic()
  else startBattleMusic()
}
function toggleBattleMusic() {
  prefs.battleMusicMuted = !prefs.battleMusicMuted
  if (prefs.battleMusicMuted) stopBattleMusic()
  else playMusic()
}

/* ---- setup ---- */
function openBattleSetup() {
  clearAllTimers()
  const finalists = todaysBattleFinalists(workspace.resultsFor(props.id), (n) => workspace.isAbsent(props.id, n))
  setup.value = {
    names: finalists.slice(0, BATTLE_MAX_FIGHTERS),
    words: savedBattleWordCount(workspace.doc.settings.battleWordCount),
    seconds: 0,
  }
  battle.value = null
  musicMode = 'march'
  playMusic()
}

// Randomised embers drifting up behind the arena.
const embers = Array.from({ length: 26 }, () => {
  const size = (3 + Math.random() * 5).toFixed(1) + 'px'
  return {
    left: (Math.random() * 100).toFixed(1) + '%', width: size, height: size,
    animationDuration: (6 + Math.random() * 8).toFixed(1) + 's',
    animationDelay: '-' + (Math.random() * 9).toFixed(1) + 's',
  }
})

/* ---- running the battle ---- */
function startBattle() {
  const s = setup.value
  if (!s || s.names.length < 2) return
  const fighters = s.names.length
  const need = fighters * s.words
  const sets = pickBattleWordSets(words.value, recentClassWordIds(workspace.classData(props.id)), fighters, s.words)
  if (!sets) {
    alert('Not enough words for a battle where nobody repeats.\n\n'
      + fighters + ' fighters x ' + s.words + ' words = ' + need + ' different words needed,\n'
      + 'but this class has only ' + words.value.length + '.\n\n'
      + 'Use fewer words each, fewer fighters, or select more units.')
    return
  }
  battle.value = {
    sets,
    wordsEach: s.words,
    words: sets[0],
    order: shuffleArray(s.names),
    seconds: s.seconds,
    idx: 0,
    marks: Array(sets[0].length).fill(null),
    revealed: Array(sets[0].length).fill(false),
    wordIdx: 0,
    startedAt: null,
    remaining: 0,
    rows: [],
    phase: 'intro',
    result: null,
  }
  musicMode = 'fight' // swap the lobby march for the scary fight theme
  if (!prefs.battleMusicMuted) startFightMusic()
  later(() => {
    if (battle.value && battle.value.phase === 'intro') battle.value.phase = 'ready'
  }, 2200)
}

function battleBeginTurn() {
  const b = battle.value
  if (!b) return
  b.words = b.sets[b.idx] // this fighter's own words
  b.marks = Array(b.words.length).fill(null)
  b.revealed = Array(b.words.length).fill(false)
  b.wordIdx = 0
  b.startedAt = Date.now()
  b.phase = 'playing'
  startBattleWordTimer()
}

// Per-word countdown. Running out counts the word as missed and moves on,
// which keeps the contest moving without the teacher having to police it.
function startBattleWordTimer() {
  clearBattleTimer()
  const b = battle.value
  if (!b || !b.seconds) return
  b.remaining = b.seconds
  wordTimerId = setInterval(() => {
    const st = battle.value
    if (!st || st.phase !== 'playing') { clearBattleTimer(); return }
    st.remaining--
    if (st.remaining <= 0) {
      clearBattleTimer()
      battleMark(st.wordIdx, false)
    }
  }, 1000)
}

function battleReveal(i) {
  if (battle.value) battle.value.revealed[i] = true
}

function battleMark(i, pass) {
  const b = battle.value
  if (!b || b.phase !== 'playing' || b.marks[i] !== null) return
  clearBattleTimer()
  b.marks[i] = pass
  if (pass) playClap()
  else playSad()
  const next = b.marks.findIndex((m, idx) => m === null && idx > i)
  const anyNext = b.marks.findIndex((m) => m === null)
  const nextIdx = next !== -1 ? next : anyNext
  later(() => {
    const st = battle.value
    if (!st || st.phase !== 'playing') return
    if (st.marks.every((m) => m !== null)) battleEndTurn()
    else { st.wordIdx = nextIdx; startBattleWordTimer() }
  }, 380)
}

function battleEndTurn() {
  // Guarded: several queued timers can land at once if the teacher marks
  // quickly, and without this the turn would advance more than once.
  const b = battle.value
  if (!b || b.phase !== 'playing') return
  b.phase = 'scoring'
  clearBattleTimer()
  b.rows.push({
    name: b.order[b.idx],
    score: b.marks.filter(Boolean).length,
    total: b.words.length,
    ms: b.startedAt ? Math.max(0, Date.now() - b.startedAt) : null,
    words: b.words.map((w) => w.word),
  })
  b.idx++
  if (b.sets[b.idx]) b.words = b.sets[b.idx]
  b.phase = b.idx >= b.order.length ? 'done' : 'ready'
  if (b.phase === 'done') finishBattle()
}

function finishBattle() {
  const b = battle.value
  if (!b || b.result) return
  clearBattleTimer()
  const entry = buildBattleEntry({
    rows: b.rows, sets: b.sets, wordsEach: b.wordsEach, seconds: b.seconds, sourceMode: session.sourceMode,
  })
  const data = workspace.classData(props.id)
  data.battles.push(entry)
  if (data.battles.length > BATTLE_RESULTS_CAP) data.battles.splice(0, data.battles.length - BATTLE_RESULTS_CAP)
  pushRecentClassWords(data, b.sets.flat().map((w) => w.id), words.value.length, workspace.doc.settings.quizWordCount)
  b.result = entry
  stopBattleMusic()
  musicMode = 'march' // fight is over — unmuting now brings back the calm march
  playBattleFanfare()
  playBattleApplause() // legacy plays the applause once, even when music is muted
}

/* ---- leaving ---- */
function stopEverything() {
  clearAllTimers()
  stopBattleMusic()
  stopBattleApplause()
}
function exitBattle() {
  stopEverything()
  battle.value = null
  setup.value = null
  if (window.history.state?.back) router.back()
  else router.push({ name: 'class-hub', params: { id: props.id } })
}

onMounted(() => {
  if (!workspace.classById(props.id)) { router.replace({ name: 'classes' }); return }
  openBattleSetup()
})
onUnmounted(stopEverything)

/* ---- view helpers ---- */
const b = computed(() => battle.value)
const fighterName = computed(() => (b.value ? b.value.order[b.value.idx] : ''))
const doneCount = computed(() => (b.value ? b.value.marks.filter((m) => m !== null).length : 0))
const hitCount = computed(() => (b.value ? b.value.marks.filter((m) => m === true).length : 0))
const liveBoard = computed(() => (b.value ? rankBattleRows(b.value.rows) : []))
const currentWord = computed(() => (b.value ? b.value.words[b.value.wordIdx] : null))
const timerPct = computed(() => (b.value?.seconds ? Math.max(0, (b.value.remaining / b.value.seconds) * 100) : 0))
const timerClass = computed(() => {
  const st = b.value
  if (!st?.seconds) return ''
  return st.remaining <= 3 ? 'danger' : (st.remaining <= Math.ceil(st.seconds / 2) ? 'warn' : '')
})
const medal = (i) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1)
</script>

<template>
  <div id="sec-battle" class="section active">
    <div class="arena">
      <div id="arenaEmbers" class="arena-embers">
        <div v-for="(e, i) in embers" :key="i" class="ember" :style="e"></div>
      </div>
      <div class="arena-inner">
        <div class="arena-top">
          <div class="arena-title">&#9876;&#65039; WORD <span>BATTLE</span></div>
          <div style="display:flex;gap:8px;">
            <button id="arenaMuteBtn" class="arena-btn ghost" @click="toggleBattleMusic">{{ prefs.battleMusicMuted ? '🔇' : '🔊' }}</button>
            <button class="arena-btn ghost" @click="exitBattle">&#10005; Leave</button>
          </div>
        </div>

        <div id="battleBody">
          <BattleSetup v-if="!b && setup" :class-id="id" :setup="setup" :word-total="words.length" @start="startBattle" />

          <!-- VS intro -->
          <div v-else-if="b && b.phase === 'intro'" class="arena-panel">
            <div class="vs-stage">
              <div class="vs-word">VS</div>
              <div class="vs-names">
                <template v-for="(n, i) in b.order" :key="n">
                  <span class="vs-name">{{ n }}</span>
                  <span v-if="i < b.order.length - 1" style="color:#8d84b5;font-weight:800;">·</span>
                </template>
              </div>
              <p class="arena-hint">
                {{ b.wordsEach }} words each &middot; everyone gets different words
                &middot; {{ b.seconds ? b.seconds + 's per word' : 'no time limit' }}
              </p>
            </div>
          </div>

          <!-- Results -->
          <div v-else-if="b && b.phase === 'done' && b.result" class="arena-panel">
            <div class="arena-champ">
              <div class="arena-crown">&#128081;</div>
              <div class="arena-champ-name">{{ b.result.champions.join('  &  ') }}</div>
              <div class="arena-champ-sub">
                {{ b.result.champions.length > 1 ? 'Joint champions' : 'Champion of the day' }}
                &middot; {{ b.result.rows[0].score }}/{{ b.result.rows[0].total }} in {{ fmtBattleTime(b.result.rows[0].ms) }}
              </div>
            </div>
            <div class="arena-rank">
              <div
                v-for="(row, i) in b.result.rows" :key="row.name"
                class="arena-rank-row" :class="{ champ: b.result.champions.includes(row.name) }"
              >
                <div class="arena-rank-pos">{{ medal(i) }}</div>
                <div class="arena-rank-name">{{ row.name }}</div>
                <div class="arena-rank-score">{{ row.score }}/{{ row.total }}</div>
                <div class="arena-rank-time">{{ fmtBattleTime(row.ms) }}</div>
              </div>
            </div>
            <div class="arena-panel" style="margin-top:14px;">
              <div class="arena-label">Words each fighter faced</div>
              <p v-for="row in b.result.rows" :key="row.name" class="arena-hint" style="margin:5px 0;">
                <b style="color:#e9e3ff;">{{ row.name }}:</b> {{ (row.words || []).join(', ') }}
              </p>
            </div>
            <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:14px;">
              <button class="arena-btn primary" @click="openBattleSetup">&#9876;&#65039; New battle</button>
              <button class="arena-btn" @click="exitBattle">&#10003; Done</button>
            </div>
          </div>

          <!-- A fighter's turn -->
          <div v-else-if="b" class="arena-grid">
            <div>
              <div class="arena-panel">
                <div class="arena-fighter">
                  <div class="arena-avatar">{{ initials(fighterName) }}</div>
                  <div style="flex:1;">
                    <div class="arena-fighter-name">{{ fighterName }}</div>
                    <div class="arena-fighter-sub">
                      Fighter {{ b.idx + 1 }} of {{ b.order.length }} &middot; {{ b.words.length }} words<template v-if="b.seconds"> &middot; {{ b.seconds }}s each</template>
                    </div>
                    <div class="arena-hp">
                      <div class="arena-hp-fill" :style="{ width: (b.words.length ? Math.round((doneCount / b.words.length) * 100) : 0) + '%' }"></div>
                    </div>
                  </div>
                </div>
              </div>

              <div v-if="b.phase === 'ready' || b.phase === 'scoring'" class="arena-panel">
                <div class="arena-champ">
                  <div style="font-size:38px;">&#9876;&#65039;</div>
                  <div class="arena-champ-name" style="font-size:22px;">{{ fighterName }}</div>
                  <div class="arena-champ-sub">
                    {{ b.sets[b.idx].length }} fresh words, not asked to anyone else<template v-if="b.seconds"> &middot; {{ b.seconds }}s each</template>.
                  </div>
                  <div style="display:flex;gap:9px;justify-content:center;margin-top:14px;flex-wrap:wrap;">
                    <button class="arena-btn" @click="callStudentByName(fighterName)">&#128266; Call name</button>
                    <button class="arena-btn primary" @click="battleBeginTurn">&#9654; Fight!</button>
                  </div>
                </div>
              </div>

              <div v-else-if="currentWord" class="arena-panel">
                <div class="arena-card">
                  <div class="arena-word-num">Word {{ b.wordIdx + 1 }} of {{ b.words.length }} &middot; {{ hitCount }} hit</div>
                  <div class="arena-word">{{ currentWord.word }}</div>
                  <button class="btn-speak" title="Pronounce" @click="speakText(currentWord.word)">&#128266;</button>
                  <div v-if="b.revealed[b.wordIdx]" class="arena-reveal">
                    <span class="arena-reveal-emoji">{{ currentWord.emoji }}</span>{{ currentWord.uzb }}
                  </div>
                  <div v-else class="arena-reveal" @click="battleReveal(b.wordIdx)">&#128064; tap to reveal meaning</div>
                </div>
                <div v-if="b.seconds" class="arena-timer">
                  <div class="arena-timer-bar">
                    <div id="arenaTimerFill" class="arena-timer-fill" :class="timerClass" :style="{ width: timerPct + '%' }"></div>
                  </div>
                  <div id="arenaTimerNum" class="arena-timer-num" :class="{ danger: b.remaining <= 3 }">{{ b.remaining }}s</div>
                </div>
                <div class="arena-marks">
                  <button class="arena-miss" @click="battleMark(b.wordIdx, false)">&#10007; Miss</button>
                  <button class="arena-hit" @click="battleMark(b.wordIdx, true)">&#10003; Hit!</button>
                </div>
              </div>
            </div>

            <div>
              <div class="arena-panel">
                <div class="arena-label">Running order</div>
                <div class="arena-queue">
                  <span v-for="(n, i) in b.order" :key="n" :class="i < b.idx ? 'done' : (i === b.idx ? 'now' : '')">{{ n }}</span>
                </div>
              </div>
              <div v-if="b.rows.length" class="arena-panel">
                <div class="arena-label">Scores so far</div>
                <div class="arena-live">
                  <div v-for="r in liveBoard" :key="r.name" class="arena-live-item">
                    {{ r.name }} <b>{{ r.score }}/{{ r.total }}</b> <span style="color:#a79dcd;">{{ fmtBattleTime(r.ms) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
