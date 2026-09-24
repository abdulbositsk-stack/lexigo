<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import heroSrc from '../assets/art/hero.jpg'
import { resumeAudio, startWelcomeMusic, stopMenuMusic, stopWelcomeMusic } from '../lib/audio'

// Kids hero page: the artwork with invisible hotspots over its painted buttons.
const router = useRouter()
const heroBackdrop = { backgroundImage: `url("${heroSrc}")` }

onMounted(() => {
  stopMenuMusic()
  resumeAudio()
  startWelcomeMusic()
})

onBeforeUnmount(stopMenuMusic)

// Browsers block audio until the first interaction — the first tap starts it.
let tapped = false
function onFirstTap() {
  if (tapped) return
  tapped = true
  resumeAudio()
  startWelcomeMusic()
}

const destinations = { build: 'create-package', practice: 'classes', track: 'all-progress' }

function heroGo(dest) {
  tapped = true
  resumeAudio()
  stopMenuMusic()
  router.push({ name: destinations[dest] || 'menu' })
}
</script>

<template>
  <div id="sec-welcome" class="section active" @click="onFirstTap">
    <div class="welcome-screen">
      <button class="return-main-btn" title="Return to Main Page" @click.stop="router.push({ name: 'mode-select' })">&#8592; Return to Main Page</button>
      <div id="heroBackdrop" class="hero-backdrop" :style="heroBackdrop"></div>
      <div class="hero-stage">
        <div class="hero-frame">
          <img id="heroImg" class="hero-img" :src="heroSrc" alt="LexiGo - Learn words. Practise smarter. Track your progress." />
          <button class="hero-hot hot-start" aria-label="Get Started" @click="heroGo('start')"></button>
          <button class="hero-hot hot-build" aria-label="Build Vocabulary" @click="heroGo('build')"></button>
          <button class="hero-hot hot-practice" aria-label="Smart Practice" @click="heroGo('practice')"></button>
          <button class="hero-hot hot-track" aria-label="Track Progress" @click="heroGo('track')"></button>
        </div>
        <div class="hero-mobile-actions">
          <button class="hm-btn primary" @click="heroGo('start')">Get Started &#8594;</button>
          <button class="hm-btn" @click="heroGo('build')">&#128218; Build Vocabulary</button>
          <button class="hm-btn" @click="heroGo('practice')">&#127919; Smart Practice</button>
          <button class="hm-btn" style="grid-column:1 / -1;" @click="heroGo('track')">&#128200; Track Progress</button>
        </div>
      </div>
    </div>
  </div>
</template>
