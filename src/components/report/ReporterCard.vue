<script setup>
// Legacy #reporterCard (IIFE 2 renderReporter): share today's report.
import { ref, watch } from 'vue'
import {
  autoBotSendGroupReport, copyGroupReport, downloadGroupReportImages,
  shareGroupReport, shareGroupReportImage,
} from '../../lib/telegram'

const props = defineProps({ classId: { type: String, required: true } })

const status = ref('')
const setStatus = (msg) => { status.value = msg }
watch(() => props.classId, () => { status.value = '' })

const run = (action) => action(props.classId, 'today', setStatus)
</script>

<template>
  <div id="reporterCard" class="card reporter-card">
    <div class="rep-head"><span class="rep-title">📤 Share today's progress</span><span class="rep-status on">Manual share</span></div>
    <p class="hint rep-hint">LexiGo prepares scores, missed words, and Battle results. Choose your Telegram group yourself — no token or group ID is needed.</p>
    <div class="rep-send-row" style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="btn btn-primary" @click="run(shareGroupReport)">📤 Telegramga yuborish</button>
      <button class="btn btn-sm" @click="run(autoBotSendGroupReport)">🤖 Auto send report</button>
      <button class="btn btn-sm" @click="run(shareGroupReportImage)">🖼️ Share image + caption</button>
      <button class="btn btn-sm" @click="run(downloadGroupReportImages)">🖼️ Download images</button>
      <button class="btn btn-sm" @click="run(copyGroupReport)">📋 Copy report</button>
    </div>
    <p id="reporterStatus" class="hint" style="margin:10px 0 0;">{{ status }}</p>
  </div>
</template>
