<script setup>
import { ref } from 'vue'

// Legacy .import-drop-zone: click to pick files or drag & drop them. Emits
// `files` with an array of File objects. The text inside comes from the slot.
defineProps({
  accept: { type: String, default: '' },
  multiple: { type: Boolean, default: false },
})
const emit = defineEmits(['files'])

const input = ref(null)
const dragOver = ref(false)

function onDrop(e) {
  dragOver.value = false
  const files = Array.from(e.dataTransfer?.files || [])
  if (files.length) emit('files', files)
}
function onChange(e) {
  const files = Array.from(e.target.files || [])
  e.target.value = ''
  if (files.length) emit('files', files)
}
defineExpose({ reset: () => { if (input.value) input.value.value = '' } })
</script>

<template>
  <div class="import-drop-zone" :class="{ 'drag-over': dragOver }" @click="input.click()" @dragover.prevent="dragOver = true" @dragleave="dragOver = false" @drop.prevent="onDrop">
    <slot />
    <input ref="input" type="file" :accept="accept" :multiple="multiple" @click.stop @change="onChange" />
  </div>
</template>
