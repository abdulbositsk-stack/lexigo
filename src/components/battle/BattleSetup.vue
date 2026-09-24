<script setup>
// Legacy renderBattleSetup(): fighters, words each and time per word.
import { computed, nextTick, ref } from 'vue'
import { useWorkspace } from '../../stores/workspace'
import {
  BATTLE_MAX_FIGHTERS, BATTLE_SECOND_OPTIONS, BATTLE_WORD_OPTIONS,
  addFighters, bucketIsOn, clampCustomWordCount, todaysBattleFinalists, todaysScoreBuckets, toggleScoreBucket,
} from '../../lib/battle'
import { studentKey } from '../../lib/util'

const props = defineProps({
  classId: { type: String, required: true },
  setup: { type: Object, required: true }, // { names, words, seconds } — mutated in place
  wordTotal: { type: Number, required: true },
})
const emit = defineEmits(['start'])
const workspace = useWorkspace()

const nameInput = ref('')
const nameInputEl = ref(null)

const full = computed(() => props.setup.names.length >= BATTLE_MAX_FIGHTERS)
const buckets = computed(() => todaysScoreBuckets(workspace.resultsFor(props.classId)))
const fighters = computed(() => props.setup.names.length)
const need = computed(() => fighters.value * props.setup.words)
const enough = computed(() => fighters.value >= 2 && need.value <= props.wordTotal)
const needMsg = computed(() => {
  if (fighters.value < 2) return 'Every fighter gets their own words — no word is asked twice in a battle.'
  const base = 'Needs ' + need.value + ' different words (' + fighters.value + ' x ' + props.setup.words + ')'
  return enough.value
    ? base + ' — this class has ' + props.wordTotal + '. ✓'
    : base + ' but this class only has ' + props.wordTotal + '. Lower the words each, remove a fighter, or select more units.'
})

async function focusInput() {
  await nextTick()
  nameInputEl.value?.focus()
}

function addNameFromInput() {
  const raw = nameInput.value.trim()
  if (!raw) { focusInput(); return }
  if (full.value) return
  if (!props.setup.names.some((n) => studentKey(n) === studentKey(raw))) props.setup.names.push(raw)
  nameInput.value = ''
  focusInput()
}

const removeName = (i) => props.setup.names.splice(i, 1)
const clearNames = () => { props.setup.names = [] }
const fillFromRoster = () => {
  props.setup.names = addFighters(props.setup.names, (workspace.doc.perClass[props.classId]?.roster || []).map((r) => r.name))
}
const addBucket = (bucket) => { props.setup.names = toggleScoreBucket(props.setup.names, bucket) }

function setWords(n) {
  props.setup.words = n
  workspace.doc.settings.battleWordCount = n
}
function setWordsCustom(e) {
  props.setup.words = clampCustomWordCount(e.target.value)
  e.target.value = props.setup.words
}
</script>

<template>
  <div class="arena-setup-grid">
    <div class="arena-panel arena-span">
      <div class="arena-label">Fighters ({{ setup.names.length }} / {{ BATTLE_MAX_FIGHTERS }})</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <input
          id="battleNameInput" ref="nameInputEl" v-model="nameInput" class="arena-input"
          placeholder="Type a student's name..." :disabled="full"
          @keydown.enter.prevent="addNameFromInput"
        />
        <button class="arena-btn primary" :disabled="full" @click="addNameFromInput">&#43; Add</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px;">
        <button class="arena-btn ghost" @click="fillFromRoster">&#128101; Add whole class</button>
        <button v-if="setup.names.length" class="arena-btn ghost" @click="clearNames">&#10005; Clear all</button>
      </div>
      <template v-if="buckets.length">
        <div class="arena-label" style="margin-top:14px;">Add by today's score</div>
        <div class="arena-opts">
          <button
            v-for="bk in buckets" :key="bk.key"
            class="arena-opt" :class="{ on: bucketIsOn(setup.names, bk) }" @click="addBucket(bk)"
          >{{ bk.key }} &middot; {{ bk.names.length }} student{{ bk.names.length === 1 ? '' : 's' }}</button>
        </div>
        <p class="arena-hint">Tap a score to add those students; tap again to remove them.</p>
      </template>
      <p v-else class="arena-hint" style="margin-top:12px;">No quizzes recorded today yet — type names above or add the whole class.</p>
      <div v-if="setup.names.length" class="arena-chip-row">
        <span v-for="(n, i) in setup.names" :key="n" class="arena-chip">{{ n }}<button title="Remove" @click="removeName(i)">&#10005;</button></span>
      </div>
      <p v-else class="arena-hint">No fighters yet — type a name above, or pull them in with the buttons.</p>
      <p v-if="full" class="arena-warn">Maximum of {{ BATTLE_MAX_FIGHTERS }} fighters reached.</p>
    </div>

    <div class="arena-panel">
      <div class="arena-label">Words each</div>
      <div class="arena-opts">
        <button
          v-for="n in BATTLE_WORD_OPTIONS" :key="n"
          class="arena-opt" :class="{ on: n === setup.words }"
          :disabled="fighters >= 2 && fighters * n > wordTotal"
          :title="fighters >= 2 && fighters * n > wordTotal ? 'Not enough words' : null"
          @click="setWords(n)"
        >{{ n }}</button>
        <input
          class="arena-input" style="max-width:110px;flex:none;" type="number" min="1" max="50"
          :value="setup.words" title="Any number of words"
          @change="setWordsCustom" @keydown.enter.prevent="setWordsCustom"
        />
      </div>
      <p class="arena-hint" :style="enough || fighters < 2 ? null : 'color:#ffc247;font-weight:700;'">{{ needMsg }}</p>
    </div>

    <div class="arena-panel">
      <div class="arena-label">Time per word</div>
      <div class="arena-opts">
        <button class="arena-opt" :class="{ on: setup.seconds === 0 }" @click="setup.seconds = 0">No limit</button>
        <button
          v-for="n in BATTLE_SECOND_OPTIONS" :key="n"
          class="arena-opt" :class="{ on: n === setup.seconds }" @click="setup.seconds = n"
        >{{ n }}s</button>
      </div>
      <p class="arena-hint">When the clock runs out the word counts as a miss and play moves on.</p>
    </div>

    <div class="arena-panel arena-span" style="text-align:center;">
      <p v-if="fighters < 2" class="arena-warn">Add at least 2 fighters to begin.</p>
      <p v-else-if="enough" class="arena-hint" style="margin:0 0 12px;">
        {{ fighters }} fighters &middot; {{ setup.words }} words each, all different &middot; {{ setup.seconds ? setup.seconds + 's per word' : 'no time limit' }}
      </p>
      <p v-else class="arena-warn">{{ needMsg }}</p>
      <button class="arena-btn primary" style="font-size:16px;padding:15px 34px;" :disabled="!enough" @click="emit('start')">&#9876;&#65039; Begin battle</button>
    </div>
  </div>
</template>
