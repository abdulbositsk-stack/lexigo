// Report sharing (legacy "SIMPLE TELEGRAM SHARING", IIFE 2 at 13096-13402).
// Every action takes (classId, mode = 'today', onStatus?) — `onStatus` gets
// each status message and the final one is also returned.
import TelegramReportImage from '../components/report/TelegramReportImage.vue'
import { useWorkspace } from '../stores/workspace'
import { classUnitLabel, renderOffscreen, reporterRangeFor } from './progress'
import { buildTelegramCaption, buildTelegramCaptionShort, computeTelegramReport, reportFileStem } from './report'
import { copyText } from './util'

const NO_RESULTS = 'No completed quiz results are available for this report yet.'
const SHARE_URL = 'https://lexi-go-smart.netlify.app/'

// mode: 'today' | 'last7' | 'month' | { from, to } (custom range)
export function buildGroupReport(classId, mode = 'today') {
  const ws = useWorkspace()
  const range = typeof mode === 'object' && mode ? reporterRangeFor('custom', mode) : reporterRangeFor(mode || 'today')
  if (!range) return null
  const cls = ws.classById(classId)
  const report = computeTelegramReport({
    className: cls ? cls.name : 'Class',
    unitName: classUnitLabel(ws, classId),
    roster: ws.doc.perClass[classId]?.roster || [],
    results: ws.resultsFor(classId),
    battles: ws.battlesFor(classId),
    range,
  })
  if (!report.completed.length) return null
  return { report, range }
}

function reporter(onStatus) {
  return (message) => {
    if (typeof onStatus === 'function') onStatus(message)
    return message
  }
}

async function captureReport(report, scale) {
  const { default: html2canvas } = await import('html2canvas')
  const view = await renderOffscreen(TelegramReportImage, { report })
  try {
    return await html2canvas(view.el, { backgroundColor: '#ffffff', scale })
  } finally {
    view.destroy()
  }
}

export async function copyGroupReport(classId, mode, onStatus) {
  const status = reporter(onStatus)
  const data = buildGroupReport(classId, mode)
  if (!data) return status(NO_RESULTS)
  const copied = await copyText(buildTelegramCaption(data.report))
  return status(copied ? '✅ Full report copied. Paste it anywhere you need.' : '⚠️ Could not copy automatically.')
}

// Opens Telegram's share page; the teacher picks the group themselves.
export async function shareGroupReport(classId, mode = 'today', onStatus) {
  const status = reporter(onStatus)
  const data = buildGroupReport(classId, mode)
  if (!data) return status(NO_RESULTS)
  const fullText = buildTelegramCaption(data.report)
  const canPrefillAll = fullText.length <= 3500
  const shareText = canPrefillAll ? fullText : buildTelegramCaptionShort(data.report)
  // Open the window before awaiting anything so pop-up blockers allow it.
  const shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(SHARE_URL) + '&text=' + encodeURIComponent(shareText)
  const popup = window.open(shareUrl, '_blank', 'noopener')
  const copied = await copyText(fullText)
  if (!popup) {
    return status(copied ? 'Report copied. Please allow pop-ups, then press Share Report again.' : 'Please allow pop-ups, then press Share Report again.')
  }
  return status(canPrefillAll
    ? '✅ Telegram opened. Choose the correct group, review the report, then send it.'
    : '✅ Telegram opened. The full report is copied too — choose the group, then paste it with Ctrl+V before sending.')
}

// Downloads the report image, split into phone-friendly pages.
export async function downloadGroupReportImages(classId, mode, onStatus) {
  const status = reporter(onStatus)
  const data = buildGroupReport(classId, mode)
  if (!data) return status(NO_RESULTS)
  status('⏳ Creating report image…')
  try {
    const canvas = await captureReport(data.report, 2)
    const pageHeight = Math.round(canvas.width * 1.35)
    const totalPages = Math.max(1, Math.ceil(canvas.height / pageHeight))
    const stem = reportFileStem(data.report)
    for (let page = 0; page < totalPages; page++) {
      const offsetY = page * pageHeight
      const height = Math.min(pageHeight, canvas.height - offsetY)
      const image = document.createElement('canvas')
      image.width = canvas.width
      image.height = height
      const context = image.getContext('2d')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, image.width, image.height)
      context.drawImage(canvas, 0, offsetY, canvas.width, height, 0, 0, image.width, height)
      const link = document.createElement('a')
      link.download = stem + (totalPages > 1 ? '-page-' + (page + 1) : '') + '.png'
      link.href = image.toDataURL('image/png')
      document.body.appendChild(link)
      link.click()
      link.remove()
    }
    return status('✅ ' + totalPages + ' report image' + (totalPages === 1 ? '' : 's') + ' downloaded. Attach it in Telegram after choosing your group.')
  } catch {
    return status('⚠️ Could not create the image. Check your internet connection and try again.')
  }
}

// Opens the system share sheet with the PNG and its caption together.
export async function shareGroupReportImage(classId, mode, onStatus) {
  const status = reporter(onStatus)
  const data = buildGroupReport(classId, mode)
  if (!data) return status(NO_RESULTS)
  if (!navigator.share || !window.File) {
    return status('This browser cannot share an image directly. Use Download images, then attach the PNG in Telegram.')
  }
  status('⏳ Preparing image and caption…')
  try {
    const canvas = await captureReport(data.report, 1.5)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Image could not be created.')
    const file = new File([blob], reportFileStem(data.report) + '.png', { type: 'image/png' })
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      return status('This browser cannot share PNG files directly. Use Download images, then attach the PNG in Telegram.')
    }
    await navigator.share({ title: 'LexiGo progress report', text: buildTelegramCaption(data.report), files: [file] })
    return status('✅ Share opened with the report image and caption. Choose Telegram and the correct group.')
  } catch (error) {
    if (error && error.name === 'AbortError') return status('Sharing cancelled. Nothing was sent.')
    return status('Could not open image sharing here. Use Download images, then attach the PNG in Telegram.')
  }
}

/* ===== OPTIONAL AUTO SEND WITH THE TEACHER'S OWN BOT =====
   The browser never gets the token back from the server. Its random
   connection key only identifies its encrypted server-side record. */
const AUTO_BOT_KEY = 'lexigo_auto_bot_connection_key_v1'

export function autoBotTeacherKey() {
  let key = ''
  try { key = localStorage.getItem(AUTO_BOT_KEY) || '' } catch { /* storage blocked */ }
  if (/^[a-f0-9]{64}$/i.test(key)) return key
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  try { localStorage.setItem(AUTO_BOT_KEY, key) } catch { /* storage blocked */ }
  return key
}

export async function autoBotRequest(action, payload) {
  const response = await fetch('/.netlify/functions/auto-telegram', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, teacherKey: autoBotTeacherKey(), ...(payload || {}) }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Auto Bot connection failed.')
  return data
}

export async function autoBotSendGroupReport(classId, mode, onStatus) {
  const status = reporter(onStatus)
  const data = buildGroupReport(classId, mode)
  if (!data) return status(NO_RESULTS)
  status('⏳ Preparing report for your saved Telegram group…')
  try {
    const canvas = await captureReport(data.report, 1)
    const result = await autoBotRequest('send', {
      classId,
      text: buildTelegramCaption(data.report),
      shortText: buildTelegramCaptionShort(data.report),
      imageDataUrl: canvas.toDataURL('image/png'),
    })
    return status('✅ Report sent automatically to ' + (result.group && result.group.title ? result.group.title : 'your saved group') + '.')
  } catch (error) {
    return status('⚠️ ' + error.message)
  }
}
