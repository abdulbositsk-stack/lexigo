<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import '../components/community/community.css'
import { useSession } from '../stores/session'
import { useSync } from '../stores/sync'

const props = defineProps({ mode: { type: String, default: 'login' } })
const route = useRoute()
const router = useRouter()
const session = useSession()
const sync = useSync()

const form = reactive({ username: '', displayName: '', password: '', confirm: '' })
const error = ref('')
const busy = ref(false)
const isRegister = computed(() => props.mode === 'register')
watch(() => props.mode, () => { error.value = '' })

// Only same-site paths are accepted as a redirect target.
const next = computed(() => {
  const value = String(route.query.next || '')
  return value.startsWith('/') && !value.startsWith('//') ? value : '/menu'
})

async function submit() {
  error.value = ''
  const username = form.username.trim()
  if (isRegister.value) {
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) { error.value = 'Username must be 3–24 characters: letters, numbers or _.'; return }
    if (form.password.length < 8) { error.value = 'Password must be at least 8 characters.'; return }
    if (form.password !== form.confirm) { error.value = 'The two passwords do not match.'; return }
  } else if (!username || !form.password) {
    error.value = 'Enter your username and password.'
    return
  }
  busy.value = true
  try {
    if (isRegister.value) await session.register(username, form.password, form.displayName.trim())
    else await session.login(username, form.password)
    await sync.connect()
    router.replace(next.value)
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div id="sec-auth" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push(session.mode ? { name: 'menu' } : { name: 'mode-select' })">&#8592; Home page</button>
      <span class="class-bar-name">{{ isRegister ? 'Create account' : 'Sign in' }}</span>
    </div>

    <div v-if="session.user && !busy" class="card">
      <p class="add-form-title">&#9989; Signed in</p>
      <p class="hint">You are signed in as <strong>{{ session.user.displayName }}</strong> (@{{ session.user.username }}).</p>
      <div class="row" style="flex-wrap:wrap;">
        <router-link class="btn btn-primary btn-sm" :to="next">Continue</router-link>
        <router-link class="btn btn-sm" :to="{ name: 'account' }">My account</router-link>
      </div>
    </div>

    <form v-else class="card community-form" style="max-width:460px;margin-left:auto;margin-right:auto;" @submit.prevent="submit">
      <p class="add-form-title">{{ isRegister ? '✨ Create your teacher account' : '🔑 Sign in to LexiGo' }}</p>
      <p class="hint">Signing in keeps your classes, vocabulary and results on every device, and lets you publish word lists for other teachers.</p>

      <label class="community-field">
        <span>Username</span>
        <input v-model="form.username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" placeholder="e.g. ms_aziza" />
      </label>
      <label v-if="isRegister" class="community-field">
        <span>Display name (shown on lists you publish)</span>
        <input v-model="form.displayName" type="text" autocomplete="name" maxlength="40" placeholder="e.g. Ms Aziza" />
      </label>
      <label class="community-field">
        <span>Password</span>
        <input v-model="form.password" type="password" :autocomplete="isRegister ? 'new-password' : 'current-password'" :placeholder="isRegister ? 'At least 8 characters' : ''" />
      </label>
      <label v-if="isRegister" class="community-field">
        <span>Repeat password</span>
        <input v-model="form.confirm" type="password" autocomplete="new-password" />
      </label>

      <p v-if="error" class="community-error">{{ error }}</p>
      <button type="submit" class="btn btn-primary" style="width:100%;justify-content:center;" :disabled="busy">
        {{ busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in' }}
      </button>
      <p class="hint" style="margin:14px 0 0;text-align:center;">
        <template v-if="isRegister">Already have an account? <router-link :to="{ name: 'login', query: route.query }">Sign in</router-link></template>
        <template v-else>New to LexiGo? <router-link :to="{ name: 'register', query: route.query }">Create an account</router-link></template>
      </p>
    </form>
  </div>
</template>
