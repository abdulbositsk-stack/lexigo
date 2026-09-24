import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../lib/api'
import { normalizeImportedWordItem } from '../lib/importers'
import { generateId } from '../lib/util'
import { useWorkspace } from './workspace'

// Public word lists (official Word Bank packs + lists shared by teachers).
export const usePublicLibrary = defineStore('publicLibrary', () => {
  const workspace = useWorkspace()
  const cache = ref({}) // id -> full list

  async function fetchLists({ q = '', mode = '', level = '', sort = 'popular', mine = false, signal } = {}) {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (mode) params.set('mode', mode)
    if (level) params.set('level', level)
    if (sort) params.set('sort', sort)
    if (mine) params.set('mine', '1')
    const data = await api('/lists?' + params, { signal })
    return data.lists || []
  }

  async function getList(id, { fresh = false } = {}) {
    if (!fresh && cache.value[id]) return cache.value[id]
    const data = await api('/lists/' + encodeURIComponent(id))
    cache.value[id] = data.list
    return data.list
  }

  async function createList(payload) {
    const data = await api('/lists', { method: 'POST', body: payload })
    cache.value[data.list.id] = data.list
    return data.list
  }

  async function updateList(id, payload) {
    const data = await api('/lists/' + encodeURIComponent(id), { method: 'PUT', body: payload })
    cache.value[id] = data.list
    return data.list
  }

  async function deleteList(id) {
    await api('/lists/' + encodeURIComponent(id), { method: 'DELETE' })
    delete cache.value[id]
  }

  /*
    Legacy addWordBankUnitToLibrary: copies units into the teacher's Library
    under a group type named after the list. Units whose name already exists
    in that group are skipped. `unitIndex` imports a single unit.
  */
  async function importToLibrary(list, { unitIndex = null } = {}) {
    const units = unitIndex === null ? list.units || [] : [list.units[unitIndex]].filter(Boolean)
    const group = workspace.ensureGroupType(list.title)
    const existing = new Set(workspace.unitsOfGroup(group.id).map((u) => String(u.name).trim().toLowerCase()))
    let added = 0
    let skipped = 0
    for (const unit of units) {
      const key = String(unit.name).trim().toLowerCase()
      if (existing.has(key)) { skipped++; continue }
      const words = (unit.words || [])
        .map((word) => normalizeImportedWordItem(word))
        .filter(Boolean)
        .map((word) => ({ ...word, id: generateId() }))
      workspace.addUnit(group.id, unit.name, words)
      existing.add(key)
      added++
    }
    if (added) {
      api('/lists/' + encodeURIComponent(list.id) + '/import', { method: 'POST' })
        .then((data) => { if (data.imports != null && cache.value[list.id]) cache.value[list.id].imports = data.imports })
        .catch(() => { /* popularity counter is best-effort */ })
    }
    return { added, skipped, groupTypeId: group.id }
  }

  return { fetchLists, getList, createList, updateList, deleteList, importToLibrary }
})
