import { usePrefs } from '../stores/prefs'
import { playCallChime } from './audio'

// Text-to-speech helpers (legacy speakText / callStudentByName).
export function speakText(word) {
  if (!window.speechSynthesis || !word) return
  window.speechSynthesis.cancel()
  const utt = new SpeechSynthesisUtterance(word)
  utt.lang = 'en-US'
  utt.rate = 0.9
  window.speechSynthesis.speak(utt)
}

// Chime, then "It's your turn, <name>!" so the room hears who is next.
export function callStudentByName(name) {
  if (!name || usePrefs().nameCallMuted) return
  try { playCallChime() } catch { /* audio unavailable */ }
  try {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel()
      const utt = new SpeechSynthesisUtterance("It's your turn, " + name + '!')
      utt.lang = 'en-US'
      utt.rate = 1.05
      utt.pitch = 1.3
      utt.volume = 1
      setTimeout(() => { try { window.speechSynthesis.speak(utt) } catch { /* ignore */ } }, 600)
    }
  } catch { /* speech unavailable */ }
}
