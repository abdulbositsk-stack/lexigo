<script setup>
import { reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { shareGroupReport } from '../lib/telegram'

const router = useRouter()
const workspace = useWorkspace()

// Per-card "Share Report" status line (legacy #cardReportStatus-<id>).
const reportStatus = reactive({})

// Legacy wordCountForClass: words in the class's selected library units.
const wordCount = (classId) => workspace.quizWordsForClass(classId).length

function openClass(id) {
  router.push({ name: 'class-hub', params: { id } })
}

function addClass() {
  const name = prompt('Name for the new class (e.g. "Wednesday 9:00"):')
  if (!name || !name.trim()) return
  workspace.addClass(name)
}

function renameClass(cls) {
  const name = prompt('Rename class:', cls.name)
  if (!name || !name.trim()) return
  cls.name = name.trim()
}

function deleteClass(cls) {
  if (workspace.visibleClasses.length <= 1) { alert('You need at least one class.'); return }
  if (!confirm('Delete "' + cls.name + '"? This will also delete its saved word list and quiz history.')) return
  workspace.removeClass(cls.id)
}

async function sendReport(classId) {
  reportStatus[classId] = '⏳ Sending…'
  const setStatus = (msg) => { reportStatus[classId] = msg }
  const result = await shareGroupReport(classId, 'today', setStatus)
  if (typeof result === 'string') setStatus(result)
  else if (reportStatus[classId] === '⏳ Sending…') setStatus('')
}
</script>

<template>
  <div id="sec-dashboard" class="section active">
    <div class="card">
      <p class="hint" style="margin-bottom:0;">&#127979; Select a class to open its quiz and word list, or add a new class block below.</p>
    </div>
    <div id="classGrid" class="class-grid">
      <div v-if="!workspace.visibleClasses.length" class="card" style="grid-column:1/-1;">
        <p class="add-form-title">No groups in this mode yet</p>
        <p class="hint">Groups, students and results from the other teaching mode are kept private and do not appear here.</p>
      </div>
      <div v-for="c in workspace.visibleClasses" :key="c.id" class="class-card" @click="openClass(c.id)">
        <div class="class-card-actions">
          <button class="btn-icon" title="Rename class" @click.stop="renameClass(c)">&#9999;&#65039;</button>
          <button class="btn-icon btn-del" title="Delete class" @click.stop="deleteClass(c)">&#128465;&#65039;</button>
        </div>
        <div class="class-card-icon">&#127979;</div>
        <div class="class-card-body">
          <div class="class-card-name">{{ c.name }}</div>
          <div class="class-card-meta">{{ wordCount(c.id) }} word{{ wordCount(c.id) !== 1 ? 's' : '' }}</div>
        </div>
        <div class="class-card-report">
          <button class="btn btn-sm btn-primary" @click.stop="sendReport(c.id)">&#128228; Share Report</button>
          <span :id="'cardReportStatus-' + c.id" class="class-card-report-status">{{ reportStatus[c.id] || '' }}</span>
        </div>
      </div>
      <div class="class-card class-add-card" @click="addClass">
        <div class="class-card-icon">&#43;</div>
        <div class="class-card-body">
          <div class="class-card-name">New class</div>
          <div class="class-card-meta">Add a class block</div>
        </div>
      </div>
    </div>
  </div>
</template>
