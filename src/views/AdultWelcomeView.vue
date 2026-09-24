<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { resumeAudio, startAdultBgMusic, stopAdultBgMusic, stopWelcomeMusic } from '../lib/audio'

// Teens/Adult landing: the designed page as artwork, hotspots over the
// painted Get Started button, mode chip and the four feature cards.
const router = useRouter()

onMounted(() => {
  stopWelcomeMusic()
  resumeAudio()
  startAdultBgMusic() // Adult MENU music — sophisticated pad, not the quiz track
})

onBeforeUnmount(stopAdultBgMusic)

// The pad is scheduled even while the browser keeps audio locked; the
// first tap unlocks it.
function onFirstTap() {
  resumeAudio()
}

const destinations = { build: 'create-package', practice: 'classes', track: 'all-progress', classes: 'classes' }

function adultGo(dest) {
  resumeAudio()
  stopAdultBgMusic()
  router.push({ name: destinations[dest] || 'menu' })
}
</script>

<template>
  <div id="sec-adult-welcome" class="section active" @pointerdown.once="onFirstTap">
    <div class="aw-screen">
      <div class="aw-blurbg"></div>
      <div class="aw-stage">
        <button class="aw-hotspot aw-hot-mode" title="Switch mode" aria-label="Adult Mode — switch teaching mode" @click="router.push({ name: 'mode-select' })"></button>
        <button class="aw-hotspot aw-hot-start" title="Get Started" aria-label="Get started" @click="adultGo('start')"></button>
        <button class="aw-hotspot aw-hot-vocab" title="Build Vocabulary" aria-label="Build vocabulary — create, import and manage your vocabulary lists" @click="adultGo('build')"></button>
        <button class="aw-hotspot aw-hot-practice" title="Smart Practice" aria-label="Smart practice — use smart review and questions to reinforce learning" @click="adultGo('practice')"></button>
        <button class="aw-hotspot aw-hot-track" title="Track Progress" aria-label="Track progress — monitor student performance and class improvement" @click="adultGo('track')"></button>
        <button class="aw-hotspot aw-hot-classes" title="Manage Classes" aria-label="Manage classes — organize students, groups and teaching materials" @click="adultGo('classes')"></button>
      </div>
    </div>
  </div>
</template>
