<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useSession } from '../stores/session'
import { useSync } from '../stores/sync'

const props = defineProps({ showQuote: Boolean })
const session = useSession()
const sync = useSync()

const HEADER_QUOTES = [
  '"Every word learned is a door opened."',
  '"Small steps, spoken daily, become fluency."',
  '"Mistakes are proof you are trying."',
  '"A new word today, a new idea tomorrow."',
  '"Practice makes progress, not perfection."',
  '"Great learners ask questions, not for permission."',
  '"Consistency beats intensity."',
  '"Language is the roadmap of a culture."',
]
const quote = ref('')
watch(() => props.showQuote, (on) => {
  if (on) quote.value = HEADER_QUOTES[Math.floor(Math.random() * HEADER_QUOTES.length)]
}, { immediate: true })

const syncTitle = computed(() => ({
  synced: 'All changes saved to your account',
  syncing: 'Saving…',
  error: 'Not saved yet: ' + sync.lastError,
  offline: 'Saved in this browser only',
}[sync.status]))
</script>

<template>
  <div class="app-header">
    <span class="app-title"><span class="inline-brand-lexi">Lexi</span><span class="inline-brand-go">Go</span> Where Words Come Alive</span>
    <div v-show="showQuote" id="classNavTabs" class="nav-tabs" style="display:flex;">
      <span id="headerQuote" class="header-quote">{{ quote }}</span>
    </div>
    <RouterLink v-if="session.user" to="/account" class="account-chip" :class="{ compact: showQuote }" :title="syncTitle">
      <span class="sync-dot" :class="sync.status"></span>
      <span class="account-name">{{ session.user.displayName || session.user.username }}</span>
    </RouterLink>
    <RouterLink v-else-if="session.checked" to="/login" class="account-chip" :class="{ compact: showQuote }" title="Sign in to sync and publish word lists">
      &#128100; <span class="account-name">Sign in</span>
    </RouterLink>
  </div>
</template>
