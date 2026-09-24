<script setup>
import { nextTick, ref } from 'vue'

// Legacy showChipInput(): the "✏️ Custom" chip swaps itself for an inline
// number input. Enter or ✓ applies (clamped to min..max), Esc cancels.
const props = defineProps({
  current: { type: Number, required: true },
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  unit: { type: String, default: '' },
})
const emit = defineEmits(['apply'])

const editing = ref(false)
const value = ref('')
const input = ref(null)

async function open() {
  value.value = props.current
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}

function commit() {
  let v = parseInt(value.value, 10)
  editing.value = false
  if (isNaN(v)) return
  v = Math.max(props.min, Math.min(props.max, v))
  emit('apply', v)
}

function onKeydown(e) {
  if (e.key === 'Enter') { e.preventDefault(); commit() } else if (e.key === 'Escape') editing.value = false
}
</script>

<template>
  <span v-if="editing" style="display:inline-flex;align-items:center;gap:4px;">
    <input
      ref="input" v-model="value" type="number" :min="min" :max="max"
      style="width:72px;padding:6px 8px;font:inherit;border-radius:10px;border:1.5px solid rgba(128,128,128,.45);background:inherit;color:inherit;"
      @keydown="onKeydown"
    />
    <button type="button" class="btn btn-sm btn-primary" @click="commit">✓{{ unit ? ' ' + unit : '' }}</button>
  </span>
  <button v-else type="button" class="btn btn-sm" @click="open">✏️ Custom</button>
</template>
