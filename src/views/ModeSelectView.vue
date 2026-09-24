<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePrefs } from '../stores/prefs'
import { useSession } from '../stores/session'
import { modeMusicAutostart, resumeAudio, startModeMusic, stopBgMusic, stopMenuMusic, stopModeMusic } from '../lib/audio'

// Opening screen: the designed artwork with invisible hotspots over the
// painted Kids Mode / Adult Mode cards, plus energetic background music.
const router = useRouter()
const session = useSession()
const prefs = usePrefs()

let disarmAutostart = () => {}

onMounted(() => {
  stopBgMusic()
  stopMenuMusic()
  disarmAutostart = modeMusicAutostart()
})

onBeforeUnmount(() => {
  disarmAutostart()
  stopModeMusic()
})

function selectAppMode(mode) {
  stopModeMusic()
  session.setMode(mode)
  resumeAudio()
  router.push({ name: session.isAdult ? 'adult-welcome' : 'kids-welcome' })
}

// Shares the "welcome muted" preference with the menu's Mute Sounds button.
function toggleModeMusic() {
  prefs.welcomeMuted = !prefs.welcomeMuted
  if (prefs.welcomeMuted) stopModeMusic()
  else startModeMusic()
}
</script>

<template>
  <div id="sec-mode-select" class="section active">
    <div class="mode-select-screen msv2">
      <div class="ms-blurbg"></div>
      <div class="ms-stage">
        <button class="ms-hotspot ms-hot-kids" title="Kids Mode" aria-label="Kids Mode — fun and engaging vocabulary learning for children" @click="selectAppMode('kids')"></button>
        <button class="ms-hotspot ms-hot-adult" title="Adult Mode" aria-label="Adult Mode — advanced tools for teenage and adult learners" @click="selectAppMode('adult')"></button>
      </div>
      <button id="msMusicBtn" class="ms-music-btn" :class="{ muted: prefs.welcomeMuted }" title="Toggle background music" @click.stop="toggleModeMusic">{{ prefs.welcomeMuted ? '🔇 Music: Off' : '🎵 Music: On' }}</button>
    </div>
  </div>
</template>
