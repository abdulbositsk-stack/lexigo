<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { playTimerBeep, playTimerTick } from '../../lib/audio'

// Per-word countdown (legacy 3449-3632). Starts as soon as it is mounted; the
// parent re-mounts it (via :key) for every new word. The bar shrinks with a
// CSS width transition; pausing freezes it at its current width.
const props = defineProps({ seconds: { type: Number, default: 60 } })

const total = Math.max(1, Number(props.seconds) || 60)
const remaining = ref(total)
const running = ref(false)
const paused = ref(false)
const expired = ref(false)
const fill = ref(null)
const fillStyle = ref({ width: '100%' })
let interval = null

const low = computed(() => remaining.value <= Math.ceil(total * 0.3))
const critical = computed(() => running.value && remaining.value <= 5)

const afterTwoFrames = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn))

function shrinkFrom(secondsLeft) {
  afterTwoFrames(() => {
    if (!running.value) return
    fillStyle.value = { transition: 'width ' + Math.max(secondsLeft, 0.001) + 's linear', width: '0%' }
  })
}

function freezeBar() {
  const px = fill.value ? fill.value.getBoundingClientRect().width : 0
  fillStyle.value = { transition: 'none', width: px + 'px' }
}

function clearTick() {
  if (interval) { clearInterval(interval); interval = null }
}

function startInterval() {
  clearTick()
  interval = setInterval(() => {
    remaining.value -= 1
    if (remaining.value <= 0) {
      clearTick()
      running.value = false
      expired.value = true
      playTimerBeep()
      return
    }
    if (remaining.value <= 5) playTimerTick()
  }, 1000)
}

function start() {
  running.value = true
  remaining.value = total
  fillStyle.value = { width: '100%' }
  shrinkFrom(total)
  startInterval()
}

function pause() {
  if (!running.value || paused.value || expired.value) return
  clearTick()
  freezeBar()
  running.value = false
  paused.value = true
}

function resume() {
  if (!paused.value) return
  paused.value = false
  running.value = true
  freezeBar()
  shrinkFrom(remaining.value)
  startInterval()
}

// Stops the countdown (e.g. the word was just marked).
function stop() {
  clearTick()
  running.value = false
}

defineExpose({ stop })
onMounted(start)
onBeforeUnmount(clearTick)
</script>

<template>
  <div id="timerWidget" class="timer-widget">
    <div class="timer-bar-track">
      <div
        id="timerBarFill"
        ref="fill"
        class="timer-bar-fill"
        :class="{ paused, expired, critical }"
        :style="expired ? { width: '0%' } : fillStyle"
      ></div>
    </div>
    <div class="timer-row">
      <div id="timerCount" class="timer-count" :class="{ low: low && !expired, critical, expired }">
        <template v-if="expired">⏰ Time's up!</template>
        <template v-else>{{ paused ? '⏸ ' : '' }}{{ remaining }}</template>
      </div>
      <template v-if="!expired">
        <button v-if="paused" class="btn btn-sm btn-primary timer-pause-btn" @click="resume">▶ Resume</button>
        <button v-else class="btn btn-sm timer-pause-btn" @click="pause">⏸ Pause</button>
      </template>
    </div>
  </div>
</template>
