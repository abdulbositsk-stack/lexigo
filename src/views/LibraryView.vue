<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { useCardSortable } from '../components/library/useCardSortable'

// Vocabulary Library: the group-type grid (legacy 5236-5310).
const router = useRouter()
const workspace = useWorkspace()

const unitCount = (g) => workspace.doc.units.filter((u) => u.groupTypeId === g.id && workspace.unitUsableInMode(u)).length

function openGroupType(g) {
  router.push({ name: 'library-units', params: { groupTypeId: g.id } })
}

function addGroupType() {
  const name = prompt('Name for the new group type (e.g. "Kids 1"):')
  if (!name || !name.trim()) return
  workspace.addGroupType(name)
}

function renameGroupType(g) {
  const name = prompt('Rename group type:', g.name)
  if (!name || !name.trim()) return
  g.name = name.trim()
}

function deleteGroupType(g) {
  const count = workspace.doc.units.filter((u) => u.groupTypeId === g.id).length
  if (!confirm('Delete "' + g.name + '"? This also deletes its ' + count + ' unit(s) and all their words.')) return
  workspace.removeGroupType(g.id)
}

// Drag reorder: move the dragged group type inside the visible list, then put
// the visible ones back into their slots of doc.groupTypes (other mode untouched).
function moveGroupType(from, to) {
  const visible = [...workspace.visibleGroupTypes]
  const [moved] = visible.splice(from, 1)
  visible.splice(to, 0, moved)
  const slots = []
  workspace.doc.groupTypes.forEach((g, idx) => { if (workspace.visibleInMode(g)) slots.push(idx) })
  const next = [...workspace.doc.groupTypes]
  slots.forEach((slot, i) => { next[slot] = visible[i] })
  workspace.doc.groupTypes = next
}

const grid = ref(null)
const sortable = useCardSortable(grid, moveGroupType)
onMounted(sortable.mount)
onBeforeUnmount(sortable.destroy)
</script>

<template>
  <div id="sec-library" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push({ name: 'menu' })">&#8592; Home page</button>
      <span class="class-bar-name">Vocabulary Library</span>
    </div>
    <div class="card">
      <p class="hint" style="margin-bottom:0;">&#128218; Group Types are curriculum levels (e.g. "Kids 1"). Each one holds Units, and each Unit holds its vocab words.</p>
    </div>
    <div id="groupTypeGrid" ref="grid" class="class-grid">
      <div v-for="g in workspace.visibleGroupTypes" :key="g.id" class="class-card" :data-id="g.id" @click="openGroupType(g)">
        <div class="class-card-actions">
          <button class="btn-icon drag-handle" title="Drag to reorder" @click.stop>&#8942;&#8942;</button>
          <button class="btn-icon" title="Rename" @click.stop="renameGroupType(g)">&#9999;&#65039;</button>
          <button class="btn-icon btn-del" title="Delete" @click.stop="deleteGroupType(g)">&#128465;&#65047;</button>
        </div>
        <div class="class-card-icon">&#128193;</div>
        <div class="class-card-body">
          <div class="class-card-name">{{ g.name }}</div>
          <div class="class-card-meta">{{ unitCount(g) }} unit{{ unitCount(g) !== 1 ? 's' : '' }}</div>
        </div>
      </div>
      <div class="class-card class-add-card" @click="addGroupType">
        <div class="class-card-icon">&#43;</div>
        <div class="class-card-body">
          <div class="class-card-name">New group type</div>
          <div class="class-card-meta">e.g. Kids 1, Kids 2</div>
        </div>
      </div>
    </div>
  </div>
</template>
