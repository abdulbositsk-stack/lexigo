<script setup>
import { computed, ref } from 'vue'
import { useWorkspace } from '../../stores/workspace'
import CustomChipInput from './CustomChipInput.vue'

const workspace = useWorkspace()
const settings = computed(() => workspace.doc.settings)

const WORD_COUNT_PRESETS = [5, 7, 10, 15]
const TIMER_PRESETS = [30, 60, 90]
const DIRECTIONS = [
  ['en2uz', 'EN → UZ'],
  ['uz2en', 'UZ → EN'],
  ['mixed', '🔀 Mixed'],
]

const open = ref(false)

// The saved value — preset or custom — always has its own chip.
function withCurrent(presets, current) {
  const values = presets.slice()
  if (!values.includes(current)) values.push(current)
  return values.sort((a, b) => a - b)
}
const wordCounts = computed(() => withCurrent(WORD_COUNT_PRESETS, settings.value.quizWordCount))
const timerValues = computed(() => withCurrent(TIMER_PRESETS, settings.value.timer.seconds))

function setQuizWordCount(n) {
  settings.value.quizWordCount = n
}

function setTimerSeconds(n) {
  settings.value.timer = { enabled: true, seconds: n }
}

function setTimerNoLimit() {
  settings.value.timer = { ...settings.value.timer, enabled: false }
}
</script>

<template>
  <div class="card">
    <button id="quizSettingsToggleBtn" class="import-toggle" @click="open = !open">
      <template v-if="open">&#9881;&#65039; Quiz settings &#9650;</template>
      <template v-else>&#9881;&#65039; Quiz Settings</template>
    </button>
    <div id="quizSettingsBody" class="import-body" :class="{ open }">
      <div class="qs-row">
        <span class="qs-label">Words</span>
        <div id="wordCountPicker" class="qs-chips">
          <button
            v-for="n in wordCounts" :id="'wcp-' + n" :key="n" type="button"
            class="btn btn-sm" :class="{ 'btn-primary': n === settings.quizWordCount }"
            @click="setQuizWordCount(n)"
          >{{ n }}</button>
          <CustomChipInput :current="settings.quizWordCount" :min="1" :max="99" @apply="setQuizWordCount" />
        </div>
      </div>
      <div class="qs-row">
        <span class="qs-label">Time limit</span>
        <div id="timerSecondsPicker" class="qs-chips">
          <button
            v-for="n in timerValues" :id="'tsp-' + n" :key="n" type="button"
            class="btn btn-sm" :class="{ 'btn-primary': settings.timer.enabled && n === settings.timer.seconds }"
            @click="setTimerSeconds(n)"
          >{{ n }} sec</button>
          <button id="tsp-off" type="button" class="btn btn-sm" :class="{ 'btn-primary': !settings.timer.enabled }" @click="setTimerNoLimit">No limit</button>
          <CustomChipInput :current="settings.timer.seconds" :min="5" :max="3600" unit="sec" @apply="setTimerSeconds" />
        </div>
      </div>
      <div class="qs-row">
        <span class="qs-label">Direction</span>
        <div id="quizDirectionPicker" class="qs-chips">
          <button
            v-for="[val, label] in DIRECTIONS" :key="val" type="button"
            class="btn btn-sm" :class="{ 'btn-primary': val === settings.quizDirection }"
            @click="settings.quizDirection = val"
          >{{ label }}</button>
        </div>
      </div>
      <label class="qs-toggle">
        <input id="smartReviewToggle" v-model="settings.smartReviewEnabled" type="checkbox" />
        &#127919; Smart review &mdash; prioritize words this student struggles with
      </label>
      <label class="qs-toggle">
        <input id="showAskedWordsToggle" v-model="settings.showAskedWords" type="checkbox" />
        &#128203; Show asked words to class &mdash; a side list of the words already asked appears during the quiz
      </label>
    </div>
  </div>
</template>
