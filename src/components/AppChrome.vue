<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import wallpaper from '../assets/art/wallpaper.jpg'
import logo from '../assets/art/logo.png'

// Fixed layers that sit behind/around every screen (legacy body children).
const route = useRoute()
const router = useRouter()
const showNavButtons = computed(() => !route.meta.landing && !route.meta.fullscreen)

function goBack() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'menu' })
}
</script>

<template>
  <div id="bg-img" style="position:fixed;top:0;left:0;width:100%;height:100%;z-index:0;pointer-events:none;">
    <img :src="wallpaper" style="width:100%;height:100%;object-fit:cover;object-position:center;" alt="background">
    <div style="position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(255,255,255,0.18);"></div>
  </div>
  <div id="brand-logo" style="position:fixed;top:14px;left:14px;z-index:10;pointer-events:none;">
    <img :src="logo" alt="LexiGo" style="height:46px;width:auto;filter:drop-shadow(0 4px 12px rgba(0,0,0,0.3));">
  </div>
  <div id="made-by-credit" style="position:fixed;bottom:10px;right:14px;z-index:10;pointer-events:none;font-family:'Poppins',sans-serif;font-size:12px;font-weight:600;color:rgba(0,0,0,0.45);background:rgba(255,255,255,0.7);padding:4px 10px;border-radius:8px;">Made by Abdulbosit Abdugopporov</div>
  <button v-show="showNavButtons" id="lexigoBackBtn" class="home-menu-btn" title="Back" style="display:flex;right:70px;font-family:'Nunito',sans-serif;font-size:12px;width:auto;padding:0 13px;" @click="goBack">&#8592; Back</button>
  <button v-show="showNavButtons" id="homeMenuBtn" class="home-menu-btn" title="Home menu" style="display:flex;" @click="router.push({ name: 'menu' })">&#127968;</button>
</template>
