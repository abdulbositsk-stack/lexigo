<script setup>
import { useRouter } from 'vue-router'

defineProps({ title: { type: String, required: true } })
const router = useRouter()
</script>

<template>
  <div class="class-bar">
    <button class="btn btn-sm" @click="router.push({ name: 'menu' })">&#8592; Home page</button>
    <span class="class-bar-name">{{ title }}</span>
    <span style="flex:1;"></span>
    <slot />
  </div>
</template>
