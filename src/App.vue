<script setup>
import { computed, onMounted, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppChrome from './components/AppChrome.vue'
import AppHeader from './components/AppHeader.vue'
import { useSession } from './stores/session'
import { useSync } from './stores/sync'
import { useWorkspace } from './stores/workspace'

const route = useRoute()
const router = useRouter()
const session = useSession()
const sync = useSync()
const workspace = useWorkspace()

const fullscreen = computed(() => !!route.meta.fullscreen)
const classId = computed(() => (route.meta.classBar ? route.params.id : null))
const currentClass = computed(() => (classId.value ? workspace.classById(classId.value) : null))

watch(() => route.meta.menuPage, (on) => document.body.classList.toggle('menu-page', !!on), { immediate: true })

onMounted(async () => {
  if (await session.refreshUser()) sync.connect()
})

function goToMainMenu() {
  router.push({ name: 'menu' })
}
</script>

<template>
  <AppChrome />

  <RouterView v-if="fullscreen" />

  <div v-else class="app-wrap">
    <AppHeader :show-quote="!!currentClass" />

    <div v-if="currentClass" id="classBar" class="class-bar" style="display:flex;">
      <button class="btn btn-sm" @click="goToMainMenu">&#8592; Main Menu</button>
      <span id="currentClassLabel" class="class-bar-name">{{ currentClass.name }}</span>
    </div>

    <RouterView />
  </div>
</template>
