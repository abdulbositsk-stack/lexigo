<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePrefs } from '../stores/prefs'
import { useSession } from '../stores/session'
import { stopBgMusic, stopMenuMusic } from '../lib/audio'

const router = useRouter()
const session = useSession()
const prefs = usePrefs()

// Arriving at the menu from anywhere silences quiz / landing music.
onMounted(() => {
  stopBgMusic()
  stopMenuMusic()
})

const go = (name) => router.push({ name })

// Replays the introduction for the current mode (Adult has its own landing).
function menuReplayIntro() {
  go(session.isAdult ? 'adult-welcome' : 'kids-welcome')
}

function toggleWelcomeMute() {
  prefs.welcomeMuted = !prefs.welcomeMuted
  if (prefs.welcomeMuted) stopMenuMusic()
}
</script>

<template>
  <div id="sec-main-menu" class="section active">
    <div class="control-panel">
      <div class="cp-secondary-grid">
        <button class="cp-btn" @click="go('library')"><span class="cp-icon">&#128218;</span><span>Vocabulary<br />Library</span></button>
        <button class="cp-btn" @click="go('explore')"><span class="cp-icon">&#127974;</span><span>Word<br />Bank</span></button>
        <button class="cp-btn" @click="go('classes')"><span class="cp-icon">&#127979;</span><span>My<br />Groups</span></button>
        <button class="cp-btn" @click="go('all-progress')"><span class="cp-icon">&#128200;</span><span>Students'<br />Progress</span></button>
        <button class="cp-btn" @click="menuReplayIntro"><span class="cp-icon">&#9654;&#65039;</span><span>Replay<br />Introduction</span></button>
        <button id="muteToggleBtn" class="cp-btn" @click="toggleWelcomeMute">
          <template v-if="prefs.welcomeMuted"><span class="cp-icon">&#128263;</span><span>Unmute<br />Sounds</span></template>
          <template v-else><span class="cp-icon">&#128266;</span><span>Mute<br />Sounds</span></template>
        </button>
        <button class="cp-btn" @click="go('settings')"><span class="cp-icon">&#9881;&#65039;</span><span>Settings</span></button>
        <button class="cp-btn" @click="go('mode-select')"><span class="cp-icon">&#128256;</span><span id="switchModeLabel">Mode:<br />{{ session.isAdult ? 'Teens / Adults' : 'Kids' }}</span></button>
      </div>
    </div>
  </div>
</template>
