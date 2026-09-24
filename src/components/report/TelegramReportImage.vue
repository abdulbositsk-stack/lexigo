<script setup>
// Off-screen report card captured as a PNG (legacy buildTelegramReportDOM).
import { computed } from 'vue'
import { fmtBattleTime, studentScoreLabel } from '../../lib/report'

const props = defineProps({ report: { type: Object, required: true } })

const band = (pct) => (pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'low')
const clampBar = (pct) => Math.max(2, Math.min(100, pct))
const clampLine = (pct) => Math.max(0, Math.min(100, pct))
const bs = computed(() => props.report.battleSummary)
const winsLabel = (f) => (f.wins ? ' 🏆'.repeat(Math.min(f.wins, 3)) + (f.wins > 3 ? '×' + f.wins : '') : '')
const fighterNote = (f) => f.name + ' ' + f.correct + '/' + f.possible
  + (f.battles > 1 ? ' (' + f.battles + ' battles)' : '')
  + (f.bestMs != null ? ' · best ' + fmtBattleTime(f.bestMs) : '')
</script>

<template>
  <div class="gp-report" style="position:fixed;left:-99999px;top:0;">
    <div class="gp-report-header">
      <div class="gp-report-brand">
        <div class="gp-report-logo">📘</div>
        <div><div class="gp-report-brand-text">LexiGo</div><div class="gp-report-brand-sub">English Vocabulary Learning</div></div>
      </div>
      <div class="gp-report-meta">Report<br />{{ report.dateLabel }}</div>
    </div>
    <div class="gp-report-title">{{ report.className }}</div>
    <div class="gp-report-subtitle">{{ report.unitName ? report.unitName + ' — ' : '' }}{{ report.total }} student{{ report.total !== 1 ? 's' : '' }}</div>

    <div v-if="report.perStudent.length" class="tg-report-section">
      <div class="gp-report-section-title">📊 {{ report.dateLabel }} — every student</div>
      <div class="tg-bars">
        <div v-for="e in report.perStudent" :key="e.name" class="tg-bar-row">
          <div class="tg-bar-name">{{ e.name }}</div>
          <div class="tg-bar-track">
            <div class="tg-bar-fill" :class="band(e.pct)" :style="{ width: clampBar(e.pct) + '%' }"></div>
            <div class="tg-bar-avg-line" :style="{ left: clampLine(report.average) + '%' }"></div>
          </div>
          <div class="tg-bar-pct">{{ e.pct }}%</div>
        </div>
      </div>
      <div class="tg-bar-legend">
        <span><i class="good"></i>80% and above</span>
        <span><i class="mid"></i>50–79%</span>
        <span><i class="low"></i>Below 50%</span>
        <span><i class="avg"></i>Class average {{ report.average }}%</span>
      </div>
    </div>

    <div v-if="bs && bs.fighters.length" class="tg-report-section">
      <div class="gp-report-section-title">⚔️ Battle progress{{ bs.count > 1 ? ' — ' + bs.count + ' battles' : '' }}</div>
      <div v-if="bs.latestChampions.length && bs.latestTop" class="tg-battle">
        <div class="tg-battle-emoji">🏆</div>
        <div>
          <div class="tg-battle-name">{{ bs.latestChampions.join(' & ') }}{{ bs.latestChampions.length > 1 ? ' — joint champions' : '' }}</div>
          <div class="tg-battle-sub">{{ bs.latestTop.score }} / {{ bs.latestTop.total }} correct in {{ fmtBattleTime(bs.latestTop.ms) }}{{ bs.count > 1 ? ' · most recent battle' : '' }}</div>
        </div>
      </div>
      <div class="tg-bars" style="margin-top:14px;">
        <div v-for="f in bs.fighters" :key="f.name" class="tg-bar-row">
          <div class="tg-bar-name">{{ f.name }}{{ winsLabel(f) }}</div>
          <div class="tg-bar-track">
            <div class="tg-bar-fill" :class="band(f.pct)" :style="{ width: clampBar(f.pct) + '%' }"></div>
            <div class="tg-bar-avg-line" :style="{ left: clampLine(bs.average) + '%' }"></div>
          </div>
          <div class="tg-bar-pct">{{ f.pct }}%</div>
        </div>
      </div>
      <div class="tg-battle-others">{{ bs.fighters.map(fighterNote).join(' · ') }}</div>
    </div>

    <div class="tg-report-section">
      <div class="gp-report-section-title">🟩 Smart Card (80%+)</div>
      <div v-if="report.smartCard.length" class="tg-chip-row"><span v-for="n in report.smartCard" :key="n" class="tg-chip tg-chip-good">{{ n }}</span></div>
      <p v-else class="hint">No one yet — encourage them tomorrow!</p>
    </div>

    <div class="tg-report-section">
      <div class="gp-report-section-title">🟥 Needs more practice (&lt;50%)</div>
      <div v-if="report.warningCard.length" class="tg-chip-row"><span v-for="n in report.warningCard" :key="n" class="tg-chip tg-chip-warn">{{ n }}</span></div>
      <p v-else class="hint">Nobody in this range today. 🎉</p>
    </div>

    <div class="tg-report-section">
      <div class="gp-report-section-title">❌ Did not do the quiz</div>
      <div v-if="report.missing.length" class="tg-chip-row"><span v-for="n in report.missing" :key="n" class="tg-chip tg-chip-missing">{{ n }}</span></div>
      <p v-else class="hint">Everyone completed it! 🎉</p>
    </div>

    <!-- Missed words stay out of the image (too big for a full class); they go in the text report. -->
    <div class="tg-report-section">
      <div class="gp-report-section-title">📋 Every student's result</div>
      <div v-if="report.perStudent.length" class="tg-student-list">
        <div v-for="e in report.perStudent" :key="e.name" class="tg-student-row tg-student-row-compact">
          <div class="tg-student-head">
            <span>👨‍🎓 {{ e.name }}</span>
            <span>
              <span v-if="e.missedWords.length" class="tg-student-miss">{{ e.missedWords.length }} missed</span>
              <span v-else class="tg-student-clean">no mistakes 🎉</span>
              <span class="tg-student-score">✅ {{ studentScoreLabel(e) }}</span>
            </span>
          </div>
        </div>
      </div>
      <p v-else class="hint">No quizzes completed in this range.</p>
    </div>

    <div class="tg-report-section">
      <div class="gp-report-section-title">😖 Overall most difficult words</div>
      <div v-if="report.overallDifficult.length" class="tg-chip-row"><span v-for="w in report.overallDifficult" :key="w.word" class="tg-chip tg-chip-warn">{{ w.word }} ({{ w.wrong }}&#10007;)</span></div>
      <p v-else class="hint">No missed words in this range. 🎉</p>
    </div>

    <div class="tg-quote">{{ report.quote }}</div>
    <div class="tg-brand-owl">Smart Education 🦉</div>
    <div class="gp-report-footer">{{ report.className }} &middot; average {{ report.average }}% &middot; {{ report.perStudent.length }} of {{ report.total }} students &middot; LexiGo</div>
  </div>
</template>
