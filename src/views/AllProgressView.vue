<script setup>
// Students' Progress dashboard: one card per class (legacy renderProgressDashboard).
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { GP_ACCENTS, computeGroupStats } from '../lib/progress'

const router = useRouter()
const workspace = useWorkspace()

const cards = computed(() => workspace.visibleClasses.map((c, idx) => ({
  cls: c,
  stats: computeGroupStats(workspace, c.id),
  accent: GP_ACCENTS[idx % GP_ACCENTS.length],
})))
</script>

<template>
  <div id="sec-all-progress" class="section active">
    <div class="class-bar">
      <button class="btn btn-sm" @click="router.push({ name: 'menu' })">&#8592; Home menu</button>
      <span class="class-bar-name">Students' Progress</span>
    </div>
    <div class="card" style="margin-bottom:14px;">
      <p class="hint" style="margin-bottom:0;">&#128200; Tap a group to open its full performance report.</p>
    </div>
    <div id="progressDashboardGrid" class="gp-dash-grid">
      <div v-if="!workspace.visibleClasses.length" class="gp-dash-empty">No classes yet. Add one from the Home menu first.</div>
      <div
        v-for="{ cls, stats, accent } in cards"
        :key="cls.id"
        class="gp-dash-card"
        :style="{ '--gp-accent': accent }"
        @click="router.push({ name: 'group-progress', params: { classId: cls.id } })"
      >
        <div class="gp-dash-name">{{ cls.name }}</div>
        <div class="gp-dash-sub">{{ stats.total }} student{{ stats.total !== 1 ? 's' : '' }}</div>
        <div class="gp-dash-metrics">
          <div class="gp-dash-metric"><div class="gp-dash-metric-num">{{ stats.avgScore }}%</div><div class="gp-dash-metric-label">Avg score</div></div>
          <div class="gp-dash-metric"><div class="gp-dash-metric-num">{{ stats.completionPct }}%</div><div class="gp-dash-metric-label">Completed</div></div>
        </div>
      </div>
    </div>
  </div>
</template>
