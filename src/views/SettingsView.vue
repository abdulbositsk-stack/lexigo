<script setup>
// Settings (legacy #sec-settings 2409-2483; Telegram card from IIFE 2).
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { usePrefs } from '../stores/prefs'
import { useSession } from '../stores/session'
import { useSync } from '../stores/sync'
import { useWorkspace } from '../stores/workspace'
import { autoBotRequest } from '../lib/telegram'
import { downloadJsonFile, readFileAsText, todayStr } from '../lib/util'

const router = useRouter()
const prefs = usePrefs()
const session = useSession()
const sync = useSync()
const workspace = useWorkspace()

/* ---------- Teaching mode ---------- */
const modeName = computed(() => (session.isAdult ? 'Teens / Adults' : 'Kids'))

/* ---------- AI key ---------- */
const apiKeyInput = ref(prefs.apiKey || '')
const apiSaved = ref(false)
const apiKeyReady = computed(() => apiKeyInput.value.trim().length > 10)
const apiStatus = computed(() => {
  const typed = apiKeyInput.value.trim()
  if (prefs.apiKey && typed === prefs.apiKey) return { text: '✓ Saved', cls: 'saved' }
  return apiKeyReady.value ? { text: 'Ready', cls: 'saved' } : { text: 'Not set', cls: 'missing' }
})

function saveApiKey() {
  const val = apiKeyInput.value.trim()
  prefs.apiKey = val
  apiKeyInput.value = val
  if (!val) return
  apiSaved.value = true
  setTimeout(() => { apiSaved.value = false }, 1500)
}

/* ---------- Backup & restore ---------- */
const backupStatus = ref('')
const restoreInput = ref(null)

function downloadBackup() {
  downloadJsonFile('lexigo-backup-' + todayStr() + '.json', workspace.exportBackup())
  backupStatus.value = '✅ Backup downloaded just now.'
}

async function restoreBackup(event) {
  const file = event.target.files && event.target.files[0]
  event.target.value = '' // allow re-selecting the same file later
  if (!file) return
  let data
  try { data = JSON.parse(await readFileAsText(file)) } catch {
    backupStatus.value = '⚠️ That file is not a valid backup.'
    return
  }
  if (!data || data.app !== 'LexiGo' || !Array.isArray(data.classes)) {
    backupStatus.value = '⚠️ That file is not a valid LexiGo backup.'
    return
  }
  if (!confirm('This will replace all current classes, word lists, rosters and results in this browser with the ones from the backup file. Continue?')) return
  try {
    workspace.restoreBackup(data)
    backupStatus.value = '✅ Backup restored.'
  } catch (error) {
    backupStatus.value = '⚠️ ' + error.message
  }
}

/* ---------- Account & sync ---------- */
const SYNC_TEXT = {
  offline: 'Not signed in — data is saved in this browser only.',
  syncing: '⏳ Syncing…',
  synced: '✅ Synced with your account.',
  error: '⚠️ Sync problem',
}
const syncText = computed(() => {
  const base = SYNC_TEXT[sync.status] || ''
  return sync.status === 'error' && sync.lastError ? base + ': ' + sync.lastError : base
})

/* ---------- Telegram: optional auto send with the teacher's own bot ---------- */
const botToken = ref('')
const botClassId = ref('')
const foundGroups = ref([])
const botStatus = ref({ text: '', good: null })
const setBotStatus = (text, good = null) => { botStatus.value = { text: text || '', good } }
const botStatusColor = computed(() => (botStatus.value.good === false ? 'var(--red-text)' : botStatus.value.good === true ? 'var(--green-text)' : ''))

watch(() => workspace.visibleClasses.map((c) => c.id), (ids) => {
  if (!ids.includes(botClassId.value)) botClassId.value = ids[0] || ''
}, { immediate: true })

async function configureBot() {
  const token = botToken.value.trim()
  if (!token) { setBotStatus('Paste the token from BotFather first.', false); return }
  setBotStatus('⏳ Checking and securely saving your bot…')
  try {
    const data = await autoBotRequest('configure', { token })
    botToken.value = ''
    setBotStatus('✅ ' + (data.bot?.name || 'Your bot') + ' is connected securely. Add it to a group, send /connect there, then choose Find my groups.', true)
  } catch (error) { setBotStatus('⚠️ ' + error.message, false) }
}

async function findGroups() {
  if (!botClassId.value) { setBotStatus('Choose the LexiGo class first.', false); return }
  setBotStatus('⏳ Looking for groups where you sent /connect…')
  try {
    const data = await autoBotRequest('groups')
    foundGroups.value = Array.isArray(data.groups) ? data.groups : []
    setBotStatus(foundGroups.value.length
      ? 'Choose the Telegram group below. Same-named groups remain separate.'
      : 'No group found. Add the bot to your Telegram group, send /connect in that group, then try again.', !!foundGroups.value.length)
  } catch (error) { setBotStatus('⚠️ ' + error.message, false) }
}

async function saveGroup(group) {
  const classId = botClassId.value
  if (!group || !classId) return
  setBotStatus('⏳ Saving the group for this class…')
  try {
    await autoBotRequest('save-group', { classId, chatId: group.id, title: group.title })
    setBotStatus('✅ ' + group.title + ' is saved. Future Auto send reports will go there.', true)
  } catch (error) { setBotStatus('⚠️ ' + error.message, false) }
}

async function loadBotStatus() {
  const classId = botClassId.value
  if (!classId) return
  try {
    const data = await autoBotRequest('status', { classId })
    if (data.group) setBotStatus('✅ Saved group: ' + data.group.title, true)
    else setBotStatus('No Telegram group saved for this class yet.')
  } catch { setBotStatus('') }
}

</script>

<template>
  <div id="sec-settings" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push({ name: 'menu' })">&#8592; Home menu</button>
      <span class="class-bar-name">Settings</span>
    </div>

    <div class="card">
      <p class="add-form-title">&#128256; Teaching mode</p>
      <p class="hint" style="margin-bottom:10px;">LexiGo is currently in <strong id="settingsModeName">{{ modeName }}</strong> mode. You can switch modes anytime.</p>
      <button class="btn btn-primary btn-sm" @click="router.push({ name: 'mode-select' })">Switch mode</button>
    </div>

    <div class="card">
      <p class="add-form-title">&#128273; AI import key</p>
      <p class="hint" style="margin-bottom:10px;">Powers the "Clean with AI" button when importing vocabulary lists. Get a key from console.anthropic.com.</p>
      <div class="api-banner" style="display:flex;">
        <span class="api-banner-icon">&#128272;</span>
        <input id="apiKeyInput" v-model="apiKeyInput" type="password" placeholder="sk-ant-..." autocomplete="off" style="flex:1;" />
        <button class="btn btn-primary btn-sm" @click="saveApiKey">{{ apiSaved ? '✓ Saved!' : 'Save' }}</button>
        <span id="apiKeyStatus" class="api-key-status" :class="apiStatus.cls">{{ apiStatus.text }}</span>
      </div>
    </div>

    <div class="card" style="margin-top:12px;">
      <p class="add-form-title">&#128100; Account &amp; sync</p>
      <p class="hint" style="margin-bottom:10px;">
        <template v-if="session.user">Signed in as <strong>{{ session.user.displayName || session.user.username }}</strong>. </template>{{ syncText }}
      </p>
      <button class="btn btn-primary btn-sm" @click="router.push({ name: session.user ? 'account' : 'login' })">{{ session.user ? 'Open account' : 'Sign in' }}</button>
    </div>

    <div id="backupRestoreCard" class="card" style="margin-top:12px;">
      <p class="add-form-title">&#128190; Backup &amp; restore</p>
      <p class="hint">Your data lives in this browser only. If the cache gets cleared, it's gone &mdash; so download a backup file now and then, and keep it somewhere safe (Google Drive, email to yourself, etc).</p>
      <div class="row">
        <button class="btn btn-primary" @click="downloadBackup">&#11015;&#65039; Download backup</button>
        <button class="btn" @click="restoreInput.click()">&#11014;&#65039; Restore from backup</button>
      </div>
      <input id="restoreFileInput" ref="restoreInput" type="file" accept="application/json" style="display:none;" @change="restoreBackup" />
      <p id="backupStatus" class="hint" style="margin:8px 0 0;">{{ backupStatus }}</p>
    </div>

    <div id="telegramSyncCard" class="card" style="margin-top:12px;">
      <p class="add-form-title">📤 Telegram sharing</p>
      <p class="hint" style="margin:0;">Default: no bot, token, server, group ID, or connection is needed. Finish a quiz, open the group page, then use <strong>Telegramga yuborish</strong>. Telegram Desktop lets you choose the exact group and send the prepared report.</p>
      <div id="autoBotDetails" class="card" style="margin:14px 0 0;padding:14px;">
        <p class="add-form-title" style="margin:0 0 6px;">🤖 Auto Send with My Bot</p>
        <p class="hint" style="margin:0 0 10px;">Optional. Your token is encrypted on LexiGo’s secure server and is never put in GitHub. Create a bot in BotFather, save it here, add it to a Telegram group, and send <code>/connect</code> in that group.</p>
        <div class="row" style="gap:8px;align-items:center;">
          <input id="autoBotTokenInput" v-model="botToken" type="password" autocomplete="off" placeholder="BotFather token" style="flex:1;" />
          <button class="btn btn-primary btn-sm" @click="configureBot">Save my bot</button>
        </div>
        <div class="row" style="margin-top:10px;gap:8px;align-items:center;">
          <select id="autoBotClassSelect" v-model="botClassId" style="flex:1;min-width:160px;" @change="loadBotStatus">
            <option v-if="!workspace.visibleClasses.length" value="">Create a class first</option>
            <option v-for="c in workspace.visibleClasses" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <button class="btn btn-sm" @click="findGroups">🔎 Find my groups</button>
        </div>
        <div id="autoBotGroupChoices">
          <template v-if="foundGroups.length">
            <p class="hint" style="margin:10px 0 6px;">Choose the group for this class:</p>
            <button v-for="g in foundGroups" :key="g.id" class="btn btn-sm" style="margin:0 6px 6px 0;" @click="saveGroup(g)">📌 {{ g.title }}</button>
          </template>
        </div>
        <p id="autoBotStatus" class="hint" style="margin:10px 0 0;" :style="{ color: botStatusColor }">{{ botStatus.text }}</p>
      </div>
    </div>
  </div>
</template>
