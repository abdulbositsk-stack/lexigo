<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CommunityBar from '../components/community/CommunityBar.vue'
import '../components/community/community.css'
import { api } from '../lib/api'
import { useSession } from '../stores/session'
import { useSync } from '../stores/sync'

const router = useRouter()
const session = useSession()
const sync = useSync()

const displayName = ref('')
const profileMsg = ref('')
const profileError = ref('')
const passwords = reactive({ current: '', next: '', confirm: '' })
const passwordMsg = ref('')
const passwordError = ref('')
const busy = ref(false)

watch(() => session.user, (user) => { displayName.value = user?.displayName || '' }, { immediate: true })

const STATUS = {
  offline: '⚪ Not syncing',
  syncing: '🔄 Syncing…',
  synced: '🟢 Up to date',
  error: '🔴 Sync problem',
}
const statusText = computed(() => STATUS[sync.status] || sync.status)
const lastSynced = computed(() => (sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString() : 'not yet in this session'))

async function saveProfile() {
  profileMsg.value = ''
  profileError.value = ''
  const name = displayName.value.trim()
  if (name.length > 40) { profileError.value = 'Display name can be at most 40 characters.'; return }
  busy.value = true
  try {
    const data = await api('/auth/me', { method: 'PATCH', body: { displayName: name } })
    session.user = data.user
    profileMsg.value = '✓ Saved. New lists and edits show this name.'
  } catch (e) {
    profileError.value = e.message
  } finally {
    busy.value = false
  }
}

async function changePassword() {
  passwordMsg.value = ''
  passwordError.value = ''
  if (passwords.next.length < 8) { passwordError.value = 'New password must be at least 8 characters.'; return }
  if (passwords.next !== passwords.confirm) { passwordError.value = 'The two new passwords do not match.'; return }
  busy.value = true
  try {
    await api('/auth/me', { method: 'PATCH', body: { currentPassword: passwords.current, newPassword: passwords.next } })
    Object.assign(passwords, { current: '', next: '', confirm: '' })
    passwordMsg.value = '✓ Password changed.'
  } catch (e) {
    passwordError.value = e.message
  } finally {
    busy.value = false
  }
}

async function signOut() {
  if (!confirm('Sign out? Your classes stay saved in your account, and this browser is cleared.')) return
  busy.value = true
  await sync.pushNow()
  await session.logout()
  sync.disconnect()
  // Full reload so the in-memory workspace of this account is dropped.
  window.location.assign('/')
}
</script>

<template>
  <div id="sec-account" class="section active">
    <CommunityBar title="My account" />

    <div v-if="!session.checked" class="card"><p class="hint">Checking your account…</p></div>
    <div v-else-if="!session.user" class="card">
      <p class="add-form-title">&#128100; You are not signed in</p>
      <p class="hint">Signing in keeps your classes, vocabulary and results on every device, and lets you publish word lists for other teachers.</p>
      <div class="row" style="flex-wrap:wrap;">
        <router-link class="btn btn-primary btn-sm" :to="{ name: 'login', query: { next: '/account' } }">Sign in</router-link>
        <router-link class="btn btn-sm" :to="{ name: 'register', query: { next: '/account' } }">Create account</router-link>
      </div>
    </div>

    <template v-else>
      <div class="card">
        <p class="add-form-title">&#9729;&#65039; Sync</p>
        <p class="hint" style="margin-bottom:6px;">Signed in as <strong>{{ session.user.displayName }}</strong> (@{{ session.user.username }})</p>
        <p class="hint" style="margin-bottom:6px;">Status: <strong>{{ statusText }}</strong> · Last synced: {{ lastSynced }}</p>
        <p v-if="sync.status === 'error' && sync.lastError" class="community-error">{{ sync.lastError }}</p>
        <div class="row" style="flex-wrap:wrap;margin-top:10px;">
          <button class="btn btn-primary btn-sm" :disabled="sync.status === 'syncing'" @click="sync.pushNow()">&#128260; Sync now</button>
          <button class="btn btn-sm" @click="router.push({ name: 'my-lists' })">&#128218; My lists</button>
          <button class="btn btn-sm" @click="router.push({ name: 'publish' })">&#127760; Publish a list</button>
        </div>
      </div>

      <form class="card community-form" @submit.prevent="saveProfile">
        <p class="add-form-title">&#128100; Profile</p>
        <label class="community-field">
          <span>Display name (shown on lists you publish)</span>
          <input v-model="displayName" type="text" maxlength="40" />
        </label>
        <p v-if="profileError" class="community-error">{{ profileError }}</p>
        <p v-if="profileMsg" class="hint">{{ profileMsg }}</p>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">Save name</button>
      </form>

      <form class="card community-form" @submit.prevent="changePassword">
        <p class="add-form-title">&#128273; Change password</p>
        <input type="text" autocomplete="username" :value="session.user.username" hidden readonly />
        <label class="community-field">
          <span>Current password</span>
          <input v-model="passwords.current" type="password" autocomplete="current-password" />
        </label>
        <label class="community-field">
          <span>New password</span>
          <input v-model="passwords.next" type="password" autocomplete="new-password" placeholder="At least 8 characters" />
        </label>
        <label class="community-field">
          <span>Repeat new password</span>
          <input v-model="passwords.confirm" type="password" autocomplete="new-password" />
        </label>
        <p v-if="passwordError" class="community-error">{{ passwordError }}</p>
        <p v-if="passwordMsg" class="hint">{{ passwordMsg }}</p>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">Change password</button>
      </form>

      <div class="card">
        <p class="add-form-title">&#128682; Sign out</p>
        <p class="hint">Your data stays in your account. Signing out removes it from this browser.</p>
        <button class="btn btn-danger btn-sm" :disabled="busy" @click="signOut">Sign out</button>
      </div>
    </template>
  </div>
</template>
