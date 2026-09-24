import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '../lib/api'

const MODE_KEY = 'lexigo_mode_v1'

// App mode (Kids vs Teens/Adults) and the signed-in teacher account.
export const useSession = defineStore('session', () => {
  let savedMode = null
  try { savedMode = localStorage.getItem(MODE_KEY) } catch { /* storage blocked */ }
  const mode = ref(savedMode === 'adult' ? 'adult' : savedMode === 'kids' ? 'kids' : null)
  const isAdult = computed(() => mode.value === 'adult')
  // Records created before modes existed have no tag and count as Kids.
  const sourceMode = computed(() => (mode.value === 'adult' ? 'adult' : 'kids'))

  watch(mode, (value) => {
    document.body.classList.toggle('adult-mode', value === 'adult')
    try {
      if (value) localStorage.setItem(MODE_KEY, value)
      else localStorage.removeItem(MODE_KEY)
    } catch { /* storage blocked */ }
  }, { immediate: true })

  function setMode(value) {
    mode.value = value === 'adult' ? 'adult' : 'kids'
  }

  const user = ref(null)
  const checked = ref(false)

  async function refreshUser() {
    try {
      const data = await api('/auth/me')
      user.value = data.user || null
    } catch {
      user.value = null
    } finally {
      checked.value = true
    }
    return user.value
  }

  async function login(username, password) {
    const data = await api('/auth/login', { method: 'POST', body: { username, password } })
    user.value = data.user
    return data.user
  }

  async function register(username, password, displayName) {
    const data = await api('/auth/register', { method: 'POST', body: { username, password, displayName } })
    user.value = data.user
    return data.user
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }) } catch { /* cookie is cleared anyway */ }
    user.value = null
  }

  return { mode, isAdult, sourceMode, setMode, user, checked, refreshUser, login, register, logout }
})
