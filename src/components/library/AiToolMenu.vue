<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

// "🤖 Generate with AI ▾" dropdown (legacy .ai-tool-menu). Emits `pick` with
// the tool id synchronously inside the click, so window.open is allowed.
defineProps({
  wrapperClass: { type: String, default: 'ai-tool-dropdown' },
  wrapperStyle: { type: String, default: '' },
})
const emit = defineEmits(['pick'])

const open = ref(false)
const root = ref(null)

function pick(tool) {
  open.value = false
  emit('pick', tool)
}

function onDocClick(e) {
  if (open.value && root.value && !root.value.contains(e.target)) open.value = false
}
onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocClick))
</script>

<template>
  <div ref="root" :class="wrapperClass" :style="wrapperStyle">
    <button class="btn btn-sm btn-primary" @click.stop="open = !open">&#129302; Generate with AI &#9662;</button>
    <div class="ai-tool-menu" :style="{ display: open ? 'flex' : 'none' }">
      <button @click="pick('copilot')">&#129302; Copilot</button>
      <button @click="pick('gemini')">&#10024; Gemini AI</button>
      <button @click="pick('claude')">&#127775; Claude AI</button>
      <button @click="pick('chatgpt')">&#128172; ChatGPT <span style="font-weight:400; color:var(--text3); font-size:11px;">(auto-fills)</span></button>
    </div>
  </div>
</template>
