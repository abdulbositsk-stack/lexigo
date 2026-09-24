<script setup>
// "WORDS ASKED" side list (legacy renderAskedWords). items: [{ key, text, mark, isCurrent }]
// where mark is true / false / null (still on screen).
defineProps({ items: { type: Array, required: true } })
</script>

<template>
  <div class="asked-panel-title">WORDS ASKED</div>
  <div class="asked-list">
    <div v-for="(it, n) in items" :key="it.key" class="asked-item" :class="{ current: it.isCurrent }">
      <span class="a-num">{{ n + 1 }}.</span>
      <span class="a-word">{{ it.text }}</span>
      <span class="a-mark" :class="it.mark === null ? '' : (it.mark ? 'ok' : 'no')">{{ it.mark === null ? '●' : (it.mark ? '✓' : '✗') }}</span>
    </div>
  </div>
</template>
