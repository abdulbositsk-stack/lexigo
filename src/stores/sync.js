import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { api } from '../lib/api'
import { mergeDocuments } from '../lib/mergeWorkspace'
import { STORAGE_KEY, useWorkspace } from './workspace'
import { useSession } from './session'

const REV_KEY = 'lexigo_workspace_rev_v1'
const OWNER_KEY = 'lexigo_workspace_owner_v1'
const PUSH_DELAY = 1500

function readLocal(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(value))
  } catch { /* storage blocked */ }
}

// Keeps the workspace document in step with the signed-in account.
// status: 'offline' (guest) | 'syncing' | 'synced' | 'error'
export const useSync = defineStore('sync', () => {
  const workspace = useWorkspace()
  const session = useSession()
  const status = ref('offline')
  const lastError = ref('')
  const lastSyncedAt = ref(0)
  let rev = Number(readLocal(REV_KEY)) || 0
  let timer = null
  let pushing = false
  let pendingAgain = false

  function setRev(value) {
    rev = value
    writeLocal(REV_KEY, value)
  }

  async function push() {
    if (!session.user) return
    if (pushing) { pendingAgain = true; return }
    pushing = true
    status.value = 'syncing'
    try {
      const body = { rev, doc: JSON.parse(JSON.stringify(workspace.doc)) }
      try {
        const data = await api('/workspace', { method: 'PUT', body })
        setRev(data.rev)
      } catch (error) {
        if (error.status !== 409) throw error
        // Someone (another device) saved first: merge both and try once more.
        const server = await api('/workspace')
        const merged = mergeDocuments(server.doc, workspace.doc)
        workspace.replaceDocument(merged, { silent: true })
        const data = await api('/workspace', { method: 'PUT', body: { rev: server.rev, doc: merged } })
        setRev(data.rev)
      }
      status.value = 'synced'
      lastError.value = ''
      lastSyncedAt.value = Date.now()
    } catch (error) {
      status.value = 'error'
      lastError.value = error.message
    } finally {
      pushing = false
      if (pendingAgain) { pendingAgain = false; schedulePush() }
    }
  }

  function schedulePush() {
    if (!session.user) return
    clearTimeout(timer)
    timer = setTimeout(push, PUSH_DELAY)
  }

  // Called after login and on app start when a session exists.
  async function connect() {
    if (!session.user) { status.value = 'offline'; return }
    status.value = 'syncing'
    try {
      const server = await api('/workspace')
      const owner = readLocal(OWNER_KEY)
      const localHasData = workspace.doc.updatedAt > 0
      if (!server.doc) {
        // New account: the data already in this browser becomes the account's.
        setRev(0)
        writeLocal(OWNER_KEY, session.user.id)
        await push()
        return
      }
      if (owner === session.user.id) {
        // Same account as last time: merge offline edits with the server copy.
        workspace.replaceDocument(mergeDocuments(server.doc, workspace.doc), { silent: true })
      } else if (localHasData && !owner && confirm('Add the classes and words saved in this browser to your account?')) {
        workspace.replaceDocument(mergeDocuments(server.doc, workspace.doc), { silent: true })
      } else {
        workspace.replaceDocument(server.doc, { silent: true })
      }
      writeLocal(OWNER_KEY, session.user.id)
      setRev(server.rev)
      await push()
    } catch (error) {
      status.value = 'error'
      lastError.value = error.message
    }
  }

  // On logout the account's data is removed from this browser.
  function disconnect() {
    clearTimeout(timer)
    writeLocal(REV_KEY, null)
    writeLocal(OWNER_KEY, null)
    writeLocal(STORAGE_KEY, null)
    rev = 0
    status.value = 'offline'
  }

  watch(() => workspace.meta.changeTick, schedulePush)
  window.addEventListener('online', () => { if (status.value === 'error') schedulePush() })

  return { status, lastError, lastSyncedAt, connect, disconnect, pushNow: push }
})
