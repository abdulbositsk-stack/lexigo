import { defineStore } from 'pinia'
import { ref } from 'vue'
import { studentKey } from '../lib/util'
import { useSession } from './session'
import { useWorkspace } from './workspace'

// Live classroom state that is NOT saved: which student was just picked by
// "Pick One" but has not started their quiz yet. Shared by the group hub and
// the quiz page (which offers the next student after saving).
export const useClassroom = defineStore('classroom', () => {
  const workspace = useWorkspace()
  const session = useSession()
  const nextStudent = ref(null) // { classId, name }

  const nextFor = (classId) => (nextStudent.value && nextStudent.value.classId === classId ? nextStudent.value.name : null)

  // Roster members who are not absent and have not had a turn today.
  function availableStudents(classId) {
    const roster = workspace.doc.perClass[classId]?.roster || []
    return roster.filter((s) => !workspace.isAbsent(classId, s.name) && !workspace.wasUsedToday(classId, s.name))
  }

  const remainingTodayCount = (classId) => availableStudents(classId).length

  function pickNextRandomStudent(classId) {
    const available = availableStudents(classId)
    nextStudent.value = available.length
      ? { classId, name: available[Math.floor(Math.random() * available.length)].name }
      : null
    return nextFor(classId)
  }

  function clearIf(classId, name) {
    if (nextFor(classId) && studentKey(nextFor(classId)) === studentKey(name)) nextStudent.value = null
  }

  function addRosterName(classId, name) {
    const clean = String(name || '').trim()
    if (!clean) return false
    const data = workspace.classData(classId)
    if (data.roster.some((s) => studentKey(s.name) === studentKey(clean))) return false
    data.roster.push({ name: clean, sourceMode: session.sourceMode })
    return true
  }

  function removeRosterName(classId, name) {
    const data = workspace.classData(classId)
    data.roster = data.roster.filter((s) => studentKey(s.name) !== studentKey(name))
    if (nextFor(classId) && studentKey(nextFor(classId)) === studentKey(name)) pickNextRandomStudent(classId)
  }

  function toggleAbsent(classId, name) {
    const list = workspace.todayList(classId, 'absentToday')
    if (workspace.isAbsent(classId, name)) {
      list.names = list.names.filter((n) => studentKey(n) !== studentKey(name))
    } else {
      list.names.push(name)
      clearIf(classId, name)
    }
  }

  // "That student isn't here": mark absent and immediately pick the next one.
  function markAbsentNow(classId, name) {
    if (!workspace.isAbsent(classId, name)) workspace.todayList(classId, 'absentToday').names.push(name)
    clearIf(classId, name)
    return pickNextRandomStudent(classId)
  }

  // A name is only consumed when that student's quiz actually starts.
  function markUsedToday(classId, name) {
    if (!workspace.wasUsedToday(classId, name)) workspace.todayList(classId, 'usedToday').names.push(name)
    clearIf(classId, name)
  }

  function resetTodaysPicks(classId) {
    const list = workspace.todayList(classId, 'usedToday')
    list.names = []
    if (nextStudent.value?.classId === classId) nextStudent.value = null
  }

  return {
    nextStudent, nextFor, availableStudents, remainingTodayCount, pickNextRandomStudent,
    addRosterName, removeRosterName, toggleAbsent, markAbsentNow, markUsedToday, resetTodaysPicks,
  }
})
