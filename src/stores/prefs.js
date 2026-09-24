import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

// Per-device preferences. These intentionally stay in this browser (they are
// not synced to the account) and keep the legacy localStorage keys so values
// saved by the old single-file app carry over.
function persisted(key, fallback, { parse = (v) => v, format = (v) => v } = {}) {
  let initial = fallback
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) initial = parse(raw)
  } catch { /* storage blocked */ }
  const value = ref(initial)
  watch(value, (v) => {
    try {
      if (v === null || v === '') localStorage.removeItem(key)
      else localStorage.setItem(key, format(v))
    } catch { /* storage blocked */ }
  })
  return value
}

const flag = { parse: (v) => v === '1', format: (v) => (v ? '1' : '0') }

export const usePrefs = defineStore('prefs', () => {
  const welcomeMuted = persisted('vqt_welcome_muted_v1', false, flag)
  const nameCallMuted = persisted('vqt_namecall_muted_v1', false, flag)
  const battleMusicMuted = persisted('vqt_battle_music_muted_v1', false, flag)
  // The teacher's own Anthropic key for AI import. Secret: never synced.
  const apiKey = persisted('vqt_api_key_v1', '')
  return { welcomeMuted, nameCallMuted, battleMusicMuted, apiKey }
})
