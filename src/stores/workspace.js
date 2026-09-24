import { defineStore } from 'pinia'
import { computed, reactive, toRaw, watch } from 'vue'
import { generateId, sortUnits, studentKey, todayStr } from '../lib/util'
import { migrateLegacyStorage } from '../lib/legacyMigrate'
import { useSession } from './session'

/*
  The teacher's whole workspace as ONE document. It replaces every legacy
  `vqt_*` localStorage key and has the same shape as the legacy backup file,
  so backup/restore keeps working:

  {
    version, updatedAt,
    classes:    [{ id, name, sourceMode?, groupTypeId? }],
    groupTypes: [{ id, name, sourceMode }],
    units:      [{ id, groupTypeId, name, sourceMode, order?, words: [Word] }],
    perClass: { [classId]: {
      words, history, results, archive, roster, usedToday, absentToday,
      recentWords, battles, selectedUnits: { [groupTypeId]: [unitId] }
    } },
    settings: { smartReviewEnabled, quizMode, timer, quizWordCount, quizDirection,
                showAskedWords, battleWordCount },
    examplesCache,
    deleted: { [id]: timestamp }   // tombstones so sync merges never resurrect deletions
  }

  Word: { id, word, uzb, emoji, examples: string[] | {easy,normal,hard},
          pronunciation?, partOfSpeech?, level?, collocations?, synonyms? }
*/

export const STORAGE_KEY = 'lexigo_workspace_v2'

export const DEFAULT_CLASS_NAMES = [
  'Monday 8:30', 'Monday 10:00', 'Monday 14:00', 'Monday 16:00',
  'Tuesday 8:30', 'Tuesday 10:00', 'Tuesday 14:00', 'Tuesday 16:00',
]

export const DEFAULT_SETTINGS = {
  smartReviewEnabled: true,
  quizMode: 'random',
  timer: { enabled: true, seconds: 60 },
  quizWordCount: 5,
  quizDirection: 'en2uz',
  showAskedWords: false,
  battleWordCount: 3,
}

export function emptyClassData() {
  return {
    words: [],
    history: {},
    results: [],
    archive: [],
    roster: [],
    usedToday: { date: '', names: [] },
    absentToday: { date: '', names: [] },
    recentWords: [],
    battles: [],
    selectedUnits: {},
  }
}

export function freshDocument() {
  return {
    version: 2,
    updatedAt: 0,
    classes: DEFAULT_CLASS_NAMES.map((name) => ({ id: generateId(), name })),
    groupTypes: [],
    units: [],
    perClass: {},
    settings: { ...DEFAULT_SETTINGS, timer: { ...DEFAULT_SETTINGS.timer } },
    examplesCache: {},
    deleted: {},
  }
}

// Fill in anything missing so older/partial documents are always safe to use.
export function normalizeDocument(input) {
  const doc = input && typeof input === 'object' ? input : {}
  const out = {
    version: 2,
    updatedAt: Number(doc.updatedAt) || 0,
    classes: Array.isArray(doc.classes) ? doc.classes : [],
    groupTypes: Array.isArray(doc.groupTypes) ? doc.groupTypes : [],
    units: Array.isArray(doc.units) ? doc.units : [],
    perClass: doc.perClass && typeof doc.perClass === 'object' ? doc.perClass : {},
    settings: { ...DEFAULT_SETTINGS, ...(doc.settings || {}) },
    examplesCache: doc.examplesCache && typeof doc.examplesCache === 'object' ? doc.examplesCache : {},
    deleted: doc.deleted && typeof doc.deleted === 'object' ? doc.deleted : {},
  }
  if (!out.settings.timer || typeof out.settings.timer !== 'object') out.settings.timer = { ...DEFAULT_SETTINGS.timer }
  for (const id of Object.keys(out.perClass)) out.perClass[id] = { ...emptyClassData(), ...out.perClass[id] }
  for (const unit of out.units) if (!Array.isArray(unit.words)) unit.words = []
  return out
}

function loadDocument() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return normalizeDocument(JSON.parse(saved))
  } catch { /* corrupt or blocked storage: fall through */ }
  const migrated = migrateLegacyStorage()
  const doc = migrated ? { ...normalizeDocument(migrated), updatedAt: Date.now() } : freshDocument()
  // Persist straight away so the seeded class ids stay stable across reloads.
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(doc)) } catch { /* storage blocked */ }
  return doc
}

export const useWorkspace = defineStore('workspace', () => {
  const session = useSession()
  const doc = reactive(loadDocument())

  // Every change is persisted locally; the sync store listens to `changeTick`.
  const meta = reactive({ changeTick: 0, suppress: false })
  watch(doc, () => {
    if (meta.suppress) return
    // Written on the raw object so the timestamp doesn't re-trigger this watcher.
    toRaw(doc).updatedAt = Date.now()
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(doc)) } catch { /* quota */ }
    meta.changeTick++
  }, { deep: true })

  // Replace the whole document (restore, account switch, sync pull).
  function replaceDocument(next, { silent = false } = {}) {
    const normalized = normalizeDocument(next)
    meta.suppress = silent
    for (const key of Object.keys(doc)) delete doc[key]
    Object.assign(doc, normalized)
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(doc)) } catch { /* quota */ }
    // Let the deep watcher flush before re-enabling change tracking.
    queueMicrotask(() => { meta.suppress = false })
  }

  /* ---------- Mode isolation (Kids vs Adult) ---------- */
  const visibleInMode = (rec) => !rec || (rec.sourceMode || 'kids') === session.sourceMode
  const visibleClasses = computed(() => doc.classes.filter(visibleInMode))
  const visibleGroupTypes = computed(() => doc.groupTypes.filter(visibleInMode))
  const visibleUnits = computed(() => doc.units.filter(visibleInMode))
  const groupTypeById = (id) => doc.groupTypes.find((g) => g.id === id)
  const groupTypeUsableInMode = (id) => {
    const g = groupTypeById(id)
    return !!g && visibleInMode(g)
  }
  const unitUsableInMode = (u) => visibleInMode(u) && visibleInMode(groupTypeById(u.groupTypeId))

  /* ---------- Classes ---------- */
  const classById = (id) => doc.classes.find((c) => c.id === id)

  function classData(classId) {
    if (!doc.perClass[classId]) doc.perClass[classId] = emptyClassData()
    return doc.perClass[classId]
  }

  function addClass(name) {
    const cls = { id: generateId(), name: String(name).trim(), sourceMode: session.sourceMode }
    doc.classes.push(cls)
    return cls
  }

  function removeClass(classId) {
    doc.classes = doc.classes.filter((c) => c.id !== classId)
    delete doc.perClass[classId]
    doc.deleted[classId] = Date.now()
  }

  /* ---------- Library: group types + units ---------- */
  function addGroupType(name) {
    const g = { id: generateId(), name: String(name).trim(), sourceMode: session.sourceMode }
    doc.groupTypes.push(g)
    return g
  }

  function removeGroupType(id) {
    const unitIds = doc.units.filter((u) => u.groupTypeId === id).map((u) => u.id)
    doc.groupTypes = doc.groupTypes.filter((g) => g.id !== id)
    doc.units = doc.units.filter((u) => u.groupTypeId !== id)
    const now = Date.now()
    doc.deleted[id] = now
    for (const uid of unitIds) doc.deleted[uid] = now
  }

  const unitById = (id) => doc.units.find((u) => u.id === id)
  const unitsOfGroup = (groupTypeId) => sortUnits(doc.units.filter((u) => u.groupTypeId === groupTypeId && visibleInMode(u)))

  function addUnit(groupTypeId, name, words = []) {
    const unit = { id: generateId(), groupTypeId, name: String(name).trim(), sourceMode: session.sourceMode, words }
    doc.units.push(unit)
    return unit
  }

  function removeUnit(id) {
    doc.units = doc.units.filter((u) => u.id !== id)
    doc.deleted[id] = Date.now()
  }

  // Find (or create) a group type by name in the current mode.
  function ensureGroupType(name) {
    const key = String(name).trim().toLowerCase()
    return visibleGroupTypes.value.find((g) => g.name.trim().toLowerCase() === key) || addGroupType(name)
  }

  /* ---------- Unit selection + quiz words for a class ---------- */
  function selectedUnitIds(classId, groupTypeId) {
    const unitIds = doc.units.filter((u) => u.groupTypeId === groupTypeId).map((u) => u.id)
    const saved = doc.perClass[classId]?.selectedUnits?.[groupTypeId]
    if (Array.isArray(saved)) return saved.filter((id) => unitIds.includes(id))
    return unitIds // default: every unit of the group is selected
  }

  function setSelectedUnitIds(classId, groupTypeId, ids) {
    classData(classId).selectedUnits[groupTypeId] = [...ids]
  }

  // Legacy refreshQuizWordsFromUnits(): the words a class quizzes from.
  function quizWordsForClass(classId) {
    const cls = classById(classId)
    if (!cls || !cls.groupTypeId || !groupTypeUsableInMode(cls.groupTypeId)) return []
    const selected = selectedUnitIds(classId, cls.groupTypeId)
    const relevant = sortUnits(doc.units.filter((u) => u.groupTypeId === cls.groupTypeId && unitUsableInMode(u) && selected.includes(u.id)))
    return relevant.flatMap((u) => u.words || [])
  }

  /* ---------- Per-class helpers ---------- */
  // Results/battles of the CURRENT mode only (legacy loadResultsData split).
  const resultsFor = (classId) => (doc.perClass[classId]?.results || []).filter(visibleInMode)
  const battlesFor = (classId) => (doc.perClass[classId]?.battles || []).filter(visibleInMode)

  // usedToday / absentToday reset themselves every new day.
  function todayList(classId, field) {
    const data = classData(classId)
    const today = todayStr()
    if (!data[field] || data[field].date !== today) data[field] = { date: today, names: [] }
    return data[field]
  }

  // Read-only view of today's names (safe to call while rendering).
  function todayNames(classId, field) {
    const value = doc.perClass[classId]?.[field]
    return value && value.date === todayStr() ? value.names : []
  }
  const isAbsent = (classId, name) => todayNames(classId, 'absentToday').some((n) => studentKey(n) === studentKey(name))
  const wasUsedToday = (classId, name) => todayNames(classId, 'usedToday').some((n) => studentKey(n) === studentKey(name))

  /* ---------- Backup ---------- */
  function exportBackup() {
    return { app: 'LexiGo', backupVersion: 2, exportedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(doc)) }
  }

  // Accepts both this app's backups and the legacy single-file backups.
  function restoreBackup(data) {
    if (!data || data.app !== 'LexiGo' || !Array.isArray(data.classes)) throw new Error('That file is not a valid LexiGo backup.')
    const next = normalizeDocument(data)
    if (data.backupVersion === 1) {
      const s = data.settings || {}
      next.settings = {
        ...DEFAULT_SETTINGS,
        smartReviewEnabled: s.smartReviewEnabled !== false,
        quizMode: s.quizMode === 'manual' ? 'manual' : 'random',
        timer: s.timer && typeof s.timer === 'object' ? s.timer : { ...DEFAULT_SETTINGS.timer },
        quizWordCount: Number(s.quizWordCount) || 5,
        quizDirection: ['en2uz', 'uz2en', 'mixed'].includes(s.quizDirection) ? s.quizDirection : 'en2uz',
        showAskedWords: !!s.showAskedWords,
      }
      next.examplesCache = s.examplesCache || {}
    }
    replaceDocument(next)
  }

  return {
    doc, meta, replaceDocument,
    visibleInMode, visibleClasses, visibleGroupTypes, visibleUnits,
    groupTypeById, groupTypeUsableInMode, unitUsableInMode,
    classById, classData, addClass, removeClass,
    addGroupType, removeGroupType, ensureGroupType,
    unitById, unitsOfGroup, addUnit, removeUnit,
    selectedUnitIds, setSelectedUnitIds, quizWordsForClass,
    resultsFor, battlesFor, todayList, todayNames, isAbsent, wasUsedToday,
    exportBackup, restoreBackup,
  }
})
