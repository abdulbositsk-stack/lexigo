// Results archive: clear & rewind (legacy 4131-4341).
// Nothing is ever truly deleted by "Clear" — the live results are first
// snapshotted into the class's archive, then wiped. "Rewind" brings a
// snapshot back (archiving whatever is live first, so it's never one-way).
//
// A class's `results` / `archive` / `battles` hold BOTH modes' records; every
// action here only touches the current mode's and keeps the other mode's
// (legacy _hiddenResultsByClass).
import { useSession } from '../stores/session'
import { useWorkspace } from '../stores/workspace'
import { studentKey } from './util'

export function formatArchiveDate(ts) {
  return new Date(ts).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Legacy snapshots carry no mode tag: use their results' mode instead.
function archiveVisible(ws, a) {
  return a.sourceMode ? ws.visibleInMode(a) : ws.visibleInMode((a.results || [])[0])
}

// Current-mode snapshots, newest first (read-only, safe during render).
export function archivesFor(classId) {
  const ws = useWorkspace()
  return (ws.doc.perClass[classId]?.archive || []).filter((a) => archiveVisible(ws, a))
}

// Replace the current mode's live results, keeping the other mode's.
function setLiveResults(classId, arr) {
  const ws = useWorkspace()
  const data = ws.classData(classId)
  const hidden = data.results.filter((r) => !ws.visibleInMode(r))
  data.results = arr.concat(hidden)
}

// Snapshot the current live results; returns the snapshot or null.
export function archiveCurrentResults(classId) {
  const ws = useWorkspace()
  const current = ws.resultsFor(classId)
  if (!current.length) return null
  const snapshot = {
    id: 'arch_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    archivedAt: Date.now(),
    sourceMode: useSession().sourceMode,
    results: JSON.parse(JSON.stringify(current)),
  }
  ws.classData(classId).archive.unshift(snapshot)
  return snapshot
}

// Clear ALL progress of a class (archived first, so recoverable).
export function clearClassHistory(classId) {
  const ws = useWorkspace()
  const cls = ws.classById(classId)
  if (!ws.resultsFor(classId).length) { alert('There is no progress to clear for this class yet.'); return false }
  if (!confirm('Clear ALL progress history for "' + (cls ? cls.name : 'this class') + '"?\n\nNothing is deleted forever — this snapshot moves to History, where you can view it or bring it back anytime.')) return false
  archiveCurrentResults(classId)
  setLiveResults(classId, [])
  return true
}

// "Reset All": permanent wipe of this group's results, snapshots, per-word
// history, recent words, today's rotation and battle records. Vocabulary,
// roster, units and group settings are never touched.
export function resetAllGroupResults(classId) {
  const ws = useWorkspace()
  const cls = ws.classById(classId)
  if (!classId || !cls) { alert('Could not find that group — nothing was reset.'); return false }
  if (!confirm('Are you sure you want to reset all results for this group? This action cannot be undone.')) return false
  const data = ws.classData(classId)
  const otherMode = (list) => (list || []).filter((r) => !ws.visibleInMode(r))
  data.results = otherMode(data.results)
  data.archive = (data.archive || []).filter((a) => !archiveVisible(ws, a))
  data.battles = otherMode(data.battles)
  data.history = {}
  data.recentWords = []
  data.usedToday = { date: '', names: [] }
  alert('All results for "' + cls.name + '" have been reset.')
  return true
}

// Clear one student's results; the whole class is snapshotted first.
export function clearStudentHistory(classId, studentName) {
  const ws = useWorkspace()
  const current = ws.resultsFor(classId)
  const key = studentKey(studentName)
  const remaining = current.filter((r) => studentKey(r.name) !== key)
  if (remaining.length === current.length) { alert('No progress recorded for ' + studentName + ' yet.'); return false }
  if (!confirm('Clear ' + studentName + "'s progress history?\n\nA full snapshot of the class is saved to History first, so it can be viewed or restored anytime.")) return false
  archiveCurrentResults(classId)
  setLiveResults(classId, remaining)
  return true
}

export function deleteArchive(classId, archiveId) {
  if (!confirm('Permanently delete this saved snapshot? This cannot be undone.')) return false
  const data = useWorkspace().classData(classId)
  data.archive = data.archive.filter((a) => a.id !== archiveId)
  return true
}

// "Rewind": bring a snapshot back as the live data.
export function restoreArchive(classId, archiveId) {
  const snap = archivesFor(classId).find((a) => a.id === archiveId)
  if (!snap) return false
  if (!confirm('Rewind to this snapshot (' + formatArchiveDate(snap.archivedAt) + ')?\n\nWhatever is currently live will itself be saved to History first, so nothing is lost.')) return false
  archiveCurrentResults(classId)
  setLiveResults(classId, JSON.parse(JSON.stringify(snap.results)))
  alert('Rewound to the ' + formatArchiveDate(snap.archivedAt) + ' snapshot.')
  return true
}
