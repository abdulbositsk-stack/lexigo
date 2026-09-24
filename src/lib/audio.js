import { usePrefs } from '../stores/prefs'

/* ===== AUDIO =====
   Everything is synthesised with Web Audio (no audio files, works offline),
   except the battle champions' applause recording. Mute preferences are read
   from usePrefs() at call time: welcomeMuted gates the welcome / menu /
   adult / mode-select music (and the adult quiz loop), battleMusicMuted
   gates the battle music. */

let audioCtx = null

export function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  return audioCtx
}

// Unlocks the context after a user gesture (browsers start it suspended).
export function resumeAudio() {
  try { return getAudioCtx().resume() } catch { return Promise.resolve() }
}

function welcomeMuted() {
  try { return !!usePrefs().welcomeMuted } catch { return false }
}

function battleMuted() {
  try { return !!usePrefs().battleMusicMuted } catch { return false }
}

/* ---- HELPER: convolution reverb ---- */
function makeReverb(ctx, secs, decay) {
  const len = Math.floor(ctx.sampleRate * secs)
  const ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
  }
  const conv = ctx.createConvolver()
  conv.buffer = ir
  return conv
}

/* ---- HELPER: single piano-like note ---- */
// Sine + triangle blend, strong attack, slow exponential decay (piano character)
function pianoNote(ctx, dest, freq, when, vol) {
  // Layer 1: fundamental (sine – warm body)
  const osc1 = ctx.createOscillator()
  osc1.type = 'sine'
  osc1.frequency.value = freq

  // Layer 2: 2nd harmonic (triangle – adds slight brightness)
  const osc2 = ctx.createOscillator()
  osc2.type = 'triangle'
  osc2.frequency.value = freq * 2

  // Layer 3: 3rd harmonic (very quiet sine – gives key click character)
  const osc3 = ctx.createOscillator()
  osc3.type = 'sine'
  osc3.frequency.value = freq * 3

  const g1 = ctx.createGain(); g1.gain.value = 1.0
  const g2 = ctx.createGain(); g2.gain.value = 0.25
  const g3 = ctx.createGain(); g3.gain.value = 0.08

  // Piano envelope: near-instant attack, long exponential decay
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(vol, when + 0.008) // sharp attack
  env.gain.exponentialRampToValueAtTime(vol * 0.6, when + 0.15)
  env.gain.exponentialRampToValueAtTime(0.001, when + 2.2) // long sustain decay

  osc1.connect(g1); osc2.connect(g2); osc3.connect(g3)
  g1.connect(env); g2.connect(env); g3.connect(env)
  env.connect(dest)

  ;[osc1, osc2, osc3].forEach((o) => { o.start(when); o.stop(when + 2.4) })
}

function playHiHat(ctx, dest, when, vol) {
  const bufSize = Math.floor(ctx.sampleRate * 0.05)
  const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 6000
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, when)
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.05)
  src.connect(hp); hp.connect(g); g.connect(dest)
  src.start(when); src.stop(when + 0.06)
}

function playSynthNote(ctx, dest, freq, when, dur, vol, type) {
  const osc = ctx.createOscillator()
  osc.type = type || 'square'
  osc.frequency.value = freq
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, when)
  g.gain.linearRampToValueAtTime(vol, when + 0.01)
  g.gain.exponentialRampToValueAtTime(0.001, when + dur)
  osc.connect(g); g.connect(dest)
  osc.start(when); osc.stop(when + dur + 0.02)
}

function playModeKick(ctx, dest, when, vol) {
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(150, when)
  osc.frequency.exponentialRampToValueAtTime(48, when + 0.11)
  g.gain.setValueAtTime(vol, when)
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.15)
  osc.connect(g); g.connect(dest)
  osc.start(when); osc.stop(when + 0.16)
}

// A looping step sequencer: `step()` runs now and then every `ms()` until stopped.
function makeLoop() {
  const loop = { running: false, timeouts: [] }
  loop.stop = () => {
    loop.running = false
    loop.timeouts.forEach((t) => clearTimeout(t))
    loop.timeouts = []
  }
  loop.later = (fn, ms) => loop.timeouts.push(setTimeout(fn, ms))
  return loop
}

/* ============================================================
   BACKGROUND PIANO MUSIC (Kids quiz)
   Soft, slow C-major waltz-like pattern — melody + gentle chords
   ============================================================ */
const bg = makeLoop()

export function startBgMusic(isAdult) {
  if (isAdult) { startAdultQuizMusic(); return }
  startKidsBgMusic()
}

export function startKidsBgMusic() {
  try {
    const ctx = getAudioCtx()
    if (bg.running) return
    bg.running = true

    // Master bus — very quiet
    const master = ctx.createGain()
    master.gain.value = 0.08
    master.connect(ctx.destination)

    // Reverb bus (makes it feel like a room)
    const rev = makeReverb(ctx, 2.8, 3.5)
    const revGain = ctx.createGain(); revGain.gain.value = 0.4
    master.connect(rev); rev.connect(revGain); revGain.connect(ctx.destination)

    // C major scale frequencies
    const C4 = 261.63, D4 = 293.66, E4 = 329.63, F4 = 349.23,
      G4 = 392.00, A4 = 440.00, B4 = 493.88, C5 = 523.25
    // Low bass / chord notes
    const C3 = 130.81, G3 = 196.00, E3 = 164.81, F3 = 174.61

    // Melody pattern (gentle, singable phrase — loops)
    const melodySeq = [
      { f: E4, d: 0.9 }, { f: G4, d: 0.9 }, { f: A4, d: 1.3 }, { f: G4, d: 0.9 },
      { f: E4, d: 0.9 }, { f: C4, d: 1.3 }, { f: D4, d: 0.9 }, { f: F4, d: 0.9 },
      { f: G4, d: 1.8 }, { f: E4, d: 0.9 }, { f: C5, d: 0.9 }, { f: B4, d: 1.3 },
      { f: A4, d: 0.9 }, { f: G4, d: 0.9 }, { f: E4, d: 1.8 },
    ]
    // Bass / inner chord hits (every ~1.8 s)
    const bassSeq = [
      { f: C3, d: 1.7 }, { f: G3, d: 1.7 }, { f: E3, d: 1.7 }, { f: F3, d: 1.7 },
      { f: G3, d: 1.7 }, { f: C3, d: 1.7 },
    ]

    let mi = 0
    function scheduleMelody() {
      if (!bg.running) return
      const note = melodySeq[mi % melodySeq.length]
      mi++
      pianoNote(ctx, master, note.f, ctx.currentTime, 0.45)
      bg.later(scheduleMelody, note.d * 1000)
    }

    let bi = 0
    function scheduleBass() {
      if (!bg.running) return
      const note = bassSeq[bi % bassSeq.length]
      bi++
      pianoNote(ctx, master, note.f, ctx.currentTime, 0.3)
      bg.later(scheduleBass, note.d * 1000)
    }

    scheduleMelody()
    // Stagger bass start slightly for musical feel
    bg.later(scheduleBass, 450)
  } catch (e) { console.error('bg music error', e) }
}

export function stopBgMusic() {
  bg.stop()
  stopAdultBgMusic()
  stopAdultQuizMusic()
}

/* ============================================================
   BATTLE MUSIC — driving minor-key loop: taiko-ish drum pulse,
   pumping bass ostinato and brass stabs.
   ============================================================ */
const battle = makeLoop()
let battleMusicMode = 'march' // 'march' = arena lobby theme, 'fight' = scary in-battle theme

function battleDrum(ctx, dest, when, kind) {
  if (kind === 'kick') {
    const o = ctx.createOscillator(); o.type = 'sine'
    o.frequency.setValueAtTime(150, when)
    o.frequency.exponentialRampToValueAtTime(42, when + 0.14)
    const g = ctx.createGain()
    g.gain.setValueAtTime(1.0, when)
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.34)
    o.connect(g); g.connect(dest); o.start(when); o.stop(when + 0.36)
  } else {
    // Snare / hat from filtered noise
    const len = Math.floor(ctx.sampleRate * 0.2)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource(); src.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = kind === 'snare' ? 1900 : 7200; bp.Q.value = 0.8
    const g = ctx.createGain()
    g.gain.setValueAtTime(kind === 'snare' ? 0.55 : 0.22, when)
    g.gain.exponentialRampToValueAtTime(0.001, when + (kind === 'snare' ? 0.19 : 0.06))
    src.connect(bp); bp.connect(g); g.connect(dest); src.start(when); src.stop(when + 0.22)
  }
}

function battleStab(ctx, dest, freq, when, dur, vol) {
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = freq
  const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = freq * 0.5
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'
  f.frequency.setValueAtTime(340, when)
  f.frequency.exponentialRampToValueAtTime(2600, when + 0.07)
  f.frequency.exponentialRampToValueAtTime(700, when + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, when)
  g.gain.linearRampToValueAtTime(vol, when + 0.02)
  g.gain.exponentialRampToValueAtTime(0.001, when + dur)
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(dest)
  ;[o1, o2].forEach((o) => { o.start(when); o.stop(when + dur + 0.05) })
}

function battlePluck(ctx, dest, freq, when, dur, vol) {
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2
  const g2 = ctx.createGain(); g2.gain.value = 0.22
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, when)
  g.gain.linearRampToValueAtTime(vol, when + 0.012)
  g.gain.exponentialRampToValueAtTime(0.001, when + dur)
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dest)
  ;[o, o2].forEach((x) => { x.start(when); x.stop(when + dur + 0.05) })
}

// Long, singing horn line — slow attack, gentle vibrato.
function battleHorn(ctx, dest, freq, when, dur, vol) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq
  const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 5.2
  const vibG = ctx.createGain(); vibG.gain.value = freq * 0.006
  vib.connect(vibG); vibG.connect(o.frequency)
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 0.7
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, when)
  g.gain.linearRampToValueAtTime(vol, when + 0.09)
  g.gain.setValueAtTime(vol, when + dur * 0.68)
  g.gain.exponentialRampToValueAtTime(0.001, when + dur)
  o.connect(f); f.connect(g); g.connect(dest)
  o.start(when); o.stop(when + dur + 0.05)
  vib.start(when); vib.stop(when + dur + 0.05)
}

// Low, growling drone pad for the fight theme — two detuned saws that
// swell in and fade, sitting under everything like distant thunder.
function fightDrone(ctx, dest, freq, when, dur, vol) {
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = freq
  const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = freq * 1.007 // slight detune = unease
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; f.Q.value = 0.9
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, when)
  g.gain.linearRampToValueAtTime(vol, when + dur * 0.25)
  g.gain.setValueAtTime(vol, when + dur * 0.7)
  g.gain.exponentialRampToValueAtTime(0.001, when + dur)
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(dest)
  ;[o1, o2].forEach((o) => { o.start(when); o.stop(when + dur + 0.05) })
}

function battleMaster(ctx, gain, revSecs, revDecay, revGain) {
  const master = ctx.createGain(); master.gain.value = gain
  master.connect(ctx.destination)
  // Reverb is a nicety — if the browser refuses it, the music still plays.
  try {
    const rev = makeReverb(ctx, revSecs, revDecay)
    const revG = ctx.createGain(); revG.gain.value = revGain
    master.connect(rev); rev.connect(revG); revG.connect(ctx.destination)
  } catch { /* no reverb */ }
  return master
}

/* Heroic tournament march in E minor: steady marching drum, plucked
   arpeggios over Em – C – G – D, and a horn melody riding on top. */
export function startBattleMusic() {
  battleMusicMode = 'march'
  if (battleMuted() || battle.running) return
  try {
    const ctx = getAudioCtx()
    try { ctx.resume() } catch { /* locked */ }
    battle.running = true
    const master = battleMaster(ctx, 0.12, 2.2, 3.0, 0.3)

    const STEP = 0.30 // eighth notes, ~100 bpm march
    // Em – C – G – D, four bars of four eighths
    const chords = [
      { root: 82.41, notes: [329.63, 392.00, 493.88] }, // Em
      { root: 65.41, notes: [261.63, 329.63, 392.00] }, // C
      { root: 98.00, notes: [392.00, 493.88, 587.33] }, // G
      { root: 73.42, notes: [293.66, 369.99, 440.00] }, // D
    ]
    // Horn melody, one entry per eighth (0 = rest)
    const melody = [
      659.25, 0, 587.33, 0, 523.25, 0, 0, 0,
      587.33, 0, 493.88, 0, 392.00, 0, 0, 0,
      587.33, 0, 659.25, 0, 783.99, 0, 0, 0,
      739.99, 0, 659.25, 0, 587.33, 0, 0, 0,
    ]
    let step = 0

    function tick() {
      if (!battle.running) return
      const t = ctx.currentTime + 0.02
      const s = step % 32
      const bar = Math.floor(s / 8) % 4
      const ch = chords[bar]
      const inBar = s % 8

      // Marching drum: strong beat, answering snare
      if (inBar === 0 || inBar === 4) battleDrum(ctx, master, t, 'kick')
      if (inBar === 2 || inBar === 6) battleDrum(ctx, master, t, 'snare')
      if (inBar % 2 === 1) battleDrum(ctx, master, t, 'hat')

      // Bass on the downbeat, arpeggio underneath
      if (inBar === 0 || inBar === 4) battlePluck(ctx, master, ch.root, t, 0.55, 0.5)
      battlePluck(ctx, master, ch.notes[inBar % ch.notes.length], t, 0.42, 0.16)

      const m = melody[s]
      if (m) battleHorn(ctx, master, m, t, STEP * 3.2, 0.2)

      step++
      battle.later(tick, STEP * 1000)
    }
    tick()
  } catch (e) { console.error('battle music error', e) }
}

export function stopBattleMusic() {
  battle.stop()
}

/* Scary in-battle theme, started the moment "Begin battle" is pressed:
   faster tempo, grinding low-E riff with half-step (F) bites and a
   tritone (Bb) fall, relentless double-kick drums, a detuned drone
   underneath and shrill minor-second horn cries on top. */
export function startFightMusic() {
  battleMusicMode = 'fight'
  if (battleMuted()) return
  stopBattleMusic() // hand over from the lobby march
  try {
    const ctx = getAudioCtx()
    try { ctx.resume() } catch { /* locked */ }
    battle.running = true
    const master = battleMaster(ctx, 0.13, 2.6, 3.4, 0.32)

    const STEP = 0.23 // pushed eighth notes, ~130 bpm — faster than the march
    // Grinding riff in low E (0 = rest). 32 eighths = 4 bars.
    const riff = [
      82.41, 82.41, 0, 82.41, 82.41, 87.31, 82.41, 0,
      82.41, 82.41, 0, 82.41, 116.54, 110.00, 87.31, 0,
      82.41, 82.41, 0, 82.41, 82.41, 87.31, 82.41, 0,
      77.78, 77.78, 0, 77.78, 87.31, 82.41, 77.78, 0,
    ]
    // Sparse high "cries": wailing minor-second pairs (step -> frequency)
    const cry = { 12: 659.25, 14: 698.46, 28: 622.25, 30: 659.25 }
    let step = 0

    function tick() {
      if (!battle.running) return
      const t = ctx.currentTime + 0.02
      const s = step % 32
      const inBar = s % 8

      // Thunder drone every two bars, growling under everything
      if (s % 16 === 0) fightDrone(ctx, master, 41.2, t, STEP * 16, 0.4)

      // Relentless drums: pounding kicks with a galloping double-hit,
      // cracking backbeat snares, hats filling the gaps
      if (inBar === 0 || inBar === 4) battleDrum(ctx, master, t, 'kick')
      if (inBar === 3 || inBar === 7) battleDrum(ctx, master, t, 'kick')
      if (inBar === 2 || inBar === 6) battleDrum(ctx, master, t, 'snare')
      if (inBar % 2 === 1) battleDrum(ctx, master, t, 'hat')

      // The riff itself — aggressive filtered stabs, accented on downbeats
      const n = riff[s]
      if (n) battleStab(ctx, master, n, t, 0.26, inBar === 0 || inBar === 4 ? 0.5 : 0.34)

      // Shrill horn cry riding on top
      const c = cry[s]
      if (c) battleHorn(ctx, master, c, t, STEP * 2.6, 0.16)

      step++
      battle.later(tick, STEP * 1000)
    }
    tick()
  } catch (e) { console.error('fight music error', e) }
}

// Arena mute button (legacy toggleBattleMusic): flips the preference and
// resumes whichever theme (march / fight) was last requested.
export function toggleBattleMusic() {
  const prefs = usePrefs()
  prefs.battleMusicMuted = !prefs.battleMusicMuted
  if (prefs.battleMusicMuted) stopBattleMusic()
  else if (battleMusicMode === 'fight') startFightMusic()
  else startBattleMusic()
  return prefs.battleMusicMuted
}

// Short fanfare when a battle is won.
export function playBattleFanfare() {
  try {
    const ctx = getAudioCtx()
    const g = ctx.createGain(); g.gain.value = 0.2; g.connect(ctx.destination)
    ;[0, 0.15, 0.3, 0.48].forEach((off, i) => {
      battleHorn(ctx, g, [392.00, 493.88, 587.33, 783.99][i], ctx.currentTime + off, 0.9, 0.5)
    })
  } catch { /* no audio */ }
}

/* Battle champions hear the supplied natural applause once, in full. */
let battleApplause = null

export function playBattleApplause() {
  try {
    if (!battleApplause) {
      battleApplause = new Audio('/assets/battle-applause.mp3')
      battleApplause.preload = 'auto'
    }
    battleApplause.pause()
    battleApplause.currentTime = 0
    battleApplause.play().catch(() => {})
  } catch { /* no audio */ }
}

// Leaving the arena cuts the applause short.
export function stopBattleApplause() {
  if (!battleApplause) return
  battleApplause.pause()
  battleApplause.currentTime = 0
}

/* ============================================================
   ADULT MODE BACKGROUND MUSIC — calm, sophisticated ambient pad
   A slow, evolving jazz-tinged chord progression (Cmaj9 - Am11 -
   Fmaj7 - G7sus4) with soft lowpass filtering and a long reverb
   tail. Serves as the Adult MENU underscore.
   ============================================================ */
const adultBg = makeLoop()

function padChord(ctx, dest, freqs, when, dur, vol) {
  freqs.forEach((f) => {
    const osc1 = ctx.createOscillator(); osc1.type = 'sine'; osc1.frequency.value = f
    const osc2 = ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = f * 2.003 // slight detune = gentle shimmer
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1200; filt.Q.value = 0.4
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, when)
    g.gain.linearRampToValueAtTime(vol, when + 1.7) // slow, calm attack
    g.gain.linearRampToValueAtTime(vol * 0.7, when + dur * 0.6)
    g.gain.linearRampToValueAtTime(0.0001, when + dur) // slow release
    osc1.connect(filt); osc2.connect(filt)
    filt.connect(g); g.connect(dest)
    osc1.start(when); osc1.stop(when + dur + 0.15)
    osc2.start(when); osc2.stop(when + dur + 0.15)
  })
}

export function startAdultBgMusic() {
  if (welcomeMuted()) return
  try {
    const ctx = getAudioCtx()
    if (adultBg.running) return
    adultBg.running = true

    const master = ctx.createGain()
    master.gain.value = 0.075
    master.connect(ctx.destination)

    const rev = makeReverb(ctx, 4.2, 2.2)
    const revGain = ctx.createGain(); revGain.gain.value = 0.5
    master.connect(rev); rev.connect(revGain); revGain.connect(ctx.destination)

    // Cmaj9, Am11, Fmaj7, G7sus4 — sophisticated, unresolved-feeling voicings
    const chords = [
      [130.81, 164.81, 196.00, 246.94, 293.66],
      [110.00, 130.81, 164.81, 220.00, 261.63],
      [87.31, 130.81, 174.61, 220.00, 261.63],
      [98.00, 146.83, 196.00, 246.94, 293.66],
    ]
    const chordDur = 6.4

    let ci = 0
    function scheduleChord() {
      if (!adultBg.running) return
      const chord = chords[ci % chords.length]
      ci++
      padChord(ctx, master, chord, ctx.currentTime, chordDur, 0.11)
      adultBg.later(scheduleChord, chordDur * 1000 * 0.9)
    }
    scheduleChord()
  } catch (e) { console.error('adult bg music error', e) }
}

export function stopAdultBgMusic() {
  adultBg.stop()
}

/* ============================================================
   ADULT QUIZ MUSIC — energetic house loop, 128 BPM
   Four-on-the-floor kick with a sidechain-style "pump", claps on 2 & 4,
   offbeat open hats, a rolling octave bass, detuned supersaw chord
   stabs and an 8-bar call-and-response hook with a riser into each new
   phrase. Quiet enough to talk over — it is a quiz.
   ============================================================ */
const adultQuiz = makeLoop()

export function startAdultQuizMusic() {
  if (welcomeMuted()) return
  try {
    const ctx = getAudioCtx()
    if (adultQuiz.running) return
    adultQuiz.running = true

    const master = ctx.createGain()
    master.gain.value = 0.10
    master.connect(ctx.destination)
    const rev = makeReverb(ctx, 1.6, 2.2)
    const revGain = ctx.createGain(); revGain.gain.value = 0.13
    master.connect(rev); rev.connect(revGain); revGain.connect(ctx.destination)

    // Shared noise buffer for claps / hats / risers.
    const nBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate)
    { const d = nBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
    const noiseHit = (t, dur, hp, vol) => {
      const s = ctx.createBufferSource(); s.buffer = nBuf
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp
      const g = ctx.createGain()
      g.gain.setValueAtTime(vol, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      s.connect(f); f.connect(g); g.connect(master)
      s.start(t); s.stop(t + dur + 0.02)
    }
    // Sidechain feel: every kick briefly ducks the whole mix, then swells back.
    const duck = (t) => {
      master.gain.cancelScheduledValues(t)
      master.gain.setValueAtTime(0.052, t)
      master.gain.linearRampToValueAtTime(0.105, t + 0.19)
    }

    // Am – F – C – G, dance voicings.
    const CH = [
      [220.00, 261.63, 329.63], // Am
      [174.61, 220.00, 261.63], // F
      [261.63, 329.63, 392.00], // C
      [196.00, 246.94, 293.66], // G
    ]
    const BASS = [55.00, 43.65, 65.41, 49.00] // A1 F1 C2 G1
    const HOOK = [440.00, 523.25, 659.25, 880.00, 659.25, 523.25, 587.33, 659.25]
    const eighth = 0.2344 // 128 BPM
    let step = 0

    function scheduleStep() {
      if (!adultQuiz.running) return
      const now = ctx.currentTime + 0.03
      const bar = Math.floor(step / 8)
      const b8 = step % 8
      const chord = CH[bar % 4]
      const bass = BASS[bar % 4]
      const phrase = bar % 8 // position in the 8-bar phrase

      // Kick on every beat + pump.
      if (b8 % 2 === 0) { playModeKick(ctx, master, now, 0.6); duck(now) }
      // Open hat on the offbeats, faint 16th ticks in between.
      if (b8 % 2 === 1) noiseHit(now, 0.16, 6500, 0.15)
      noiseHit(now + eighth / 2, 0.05, 9000, 0.045)
      // Layered clap on beats 2 & 4.
      if (b8 === 2 || b8 === 6) { noiseHit(now, 0.18, 1600, 0.20); noiseHit(now + 0.012, 0.15, 2300, 0.12) }

      // Rolling bass: straight eighths, octave jump on the 4th of each pair.
      playSynthNote(ctx, master, bass * (b8 % 4 === 3 ? 2 : 1), now, eighth * 0.86, 0.28, 'sawtooth')

      // Detuned supersaw chord stabs on the offbeats.
      if (b8 % 2 === 1) chord.forEach((f) => {
        playSynthNote(ctx, master, f * 2 - 1.5, now, eighth * 0.55, 0.042, 'sawtooth')
        playSynthNote(ctx, master, f * 2 + 1.5, now, eighth * 0.55, 0.042, 'sawtooth')
      })

      // Hook melody in the back half of each 4-bar cell (call & response),
      // an octave up in the second half of the phrase, with a soft echo tail.
      if (phrase % 4 >= 2) {
        const oct = phrase >= 4 ? 2 : 1
        playSynthNote(ctx, master, HOOK[b8] * oct, now, eighth * 0.62, 0.07, 'square')
        playSynthNote(ctx, master, HOOK[b8] * oct, now + eighth * 0.5, eighth * 0.4, 0.024, 'triangle')
      }

      // White-noise riser through the last half-bar of every phrase.
      if (phrase === 7 && b8 >= 4) noiseHit(now, eighth * 0.9, 2800 + b8 * 900, 0.045 + (b8 - 4) * 0.02)

      step++
      adultQuiz.later(scheduleStep, eighth * 1000)
    }
    scheduleStep()
  } catch (e) { console.error('adult quiz music error', e) }
}

export function stopAdultQuizMusic() {
  adultQuiz.stop()
}

/* ============================================================
   WELCOME SCREEN MUSIC (Kids hero) — upbeat, energetic synth loop
   Driving bass pulse + bright arpeggio + hi-hat
   ============================================================ */
const welcome = makeLoop()

export function startWelcomeMusic() {
  if (welcomeMuted()) return
  try {
    const ctx = getAudioCtx()
    if (welcome.running) return
    welcome.running = true

    const master = ctx.createGain()
    master.gain.value = 0.10
    master.connect(ctx.destination)

    const rev = makeReverb(ctx, 1.2, 2.5)
    const revGain = ctx.createGain(); revGain.gain.value = 0.16
    master.connect(rev); rev.connect(revGain); revGain.connect(ctx.destination)

    // Energetic pop progression: C – G – Am – F
    const bassNotes = [130.81, 196.00, 220.00, 174.61] // C3 G3 A3 F3
    const arpPattern = [
      [261.63, 329.63, 392.00, 523.25], // C E G C5
      [392.00, 493.88, 587.33, 783.99], // G B D G5
      [220.00, 261.63, 329.63, 440.00], // A C E A4
      [349.23, 440.00, 523.25, 698.46], // F A C F5
    ]

    const eighth = 0.22 // ~135 bpm feel
    let step = 0

    function scheduleStep() {
      if (!welcome.running) return
      const now = ctx.currentTime
      const chordIdx = Math.floor(step / 4) % 4
      const beatInChord = step % 4

      if (beatInChord === 0) {
        playSynthNote(ctx, master, bassNotes[chordIdx], now, eighth * 3.6, 0.20, 'triangle')
      }
      playSynthNote(ctx, master, arpPattern[chordIdx][beatInChord], now, eighth * 0.9, 0.13, 'square')
      playHiHat(ctx, master, now, 0.09)

      step++
      welcome.later(scheduleStep, eighth * 1000)
    }
    scheduleStep()
  } catch (e) { console.error('welcome music error', e) }
}

export function stopWelcomeMusic() {
  welcome.stop()
}

// Silences whichever mode's MENU music is playing (Kids intro tune or the
// Adult landing pad) so audio never leaks between screens or modes.
export function stopMenuMusic() {
  stopWelcomeMusic()
  stopAdultBgMusic()
}

/* ============================================================
   MODE-SELECT PAGE — energetic background music
   Four-on-the-floor kick, hats, a bouncing sawtooth bass and a
   sparkling 16th-note arpeggio. Same mute preference as the Kids
   intro music.
   ============================================================ */
const mode = makeLoop()

export function isModeMusicRunning() {
  return mode.running
}

export function startModeMusic() {
  if (welcomeMuted()) return
  try {
    const ctx = getAudioCtx()
    try { ctx.resume() } catch { /* locked */ }
    // Browsers keep a fresh AudioContext locked until the first user
    // gesture — in that case we bail out here and modeMusicAutostart()'s
    // first-tap listener starts the music the moment the user interacts.
    if (ctx.state === 'suspended') return
    if (mode.running) return
    mode.running = true

    const master = ctx.createGain()
    master.gain.value = 0.11
    master.connect(ctx.destination)
    const rev = makeReverb(ctx, 1.1, 2.6)
    const revGain = ctx.createGain(); revGain.gain.value = 0.13
    master.connect(rev); rev.connect(revGain); revGain.connect(ctx.destination)

    // Uplifting, energetic progression: C – Am – F – G at a ~140 bpm drive
    const bassNotes = [130.81, 110.00, 87.31, 98.00] // C3 A2 F2 G2
    const arpPattern = [
      [523.25, 659.25, 783.99, 1046.50], // C5 E5 G5 C6
      [440.00, 523.25, 659.25, 880.00], // A4 C5 E5 A5
      [349.23, 523.25, 698.46, 880.00], // F4 C5 F5 A5
      [392.00, 587.33, 783.99, 987.77], // G4 D5 G5 B5
    ]
    const eighth = 0.214 // ~140 bpm
    let step = 0

    function scheduleStep() {
      if (!mode.running) return
      const now = ctx.currentTime
      const bar = Math.floor(step / 8) % 4 // 8 eighth-notes per bar
      const beat8 = step % 8

      // Four-on-the-floor kick with a stronger downbeat
      if (beat8 % 2 === 0) playModeKick(ctx, master, now, beat8 === 0 ? 0.5 : 0.36)
      // Crisp hats on every eighth, accented on the offbeats
      playHiHat(ctx, master, now, beat8 % 2 ? 0.085 : 0.05)
      // Driving bass on every eighth with an octave bounce
      const bf = bassNotes[bar] * (beat8 % 4 === 2 ? 2 : 1)
      playSynthNote(ctx, master, bf, now, eighth * 0.85, 0.15, 'sawtooth')
      // Sparkling arpeggio on top — two notes per eighth (16th feel)
      const ap = arpPattern[bar]
      playSynthNote(ctx, master, ap[beat8 % 4], now, eighth * 0.5, 0.08, 'square')
      playSynthNote(ctx, master, ap[(beat8 + 2) % 4], now + eighth / 2, eighth * 0.45, 0.055, 'triangle')

      step++
      mode.later(scheduleStep, eighth * 1000)
    }
    scheduleStep()
  } catch (e) { console.error('mode music error', e) }
}

export function stopModeMusic() {
  mode.stop()
}

// Tries to start the mode-select music immediately; if the browser's
// autoplay policy still has the audio locked, the very first
// tap/click/keypress anywhere unlocks it and the music starts then.
// Returns a cleanup function (call it when the mode page goes away).
export function modeMusicAutostart() {
  let armed = true
  const disarm = () => {
    armed = false
    document.removeEventListener('pointerdown', kick)
    document.removeEventListener('keydown', kick)
  }
  function kick() {
    document.removeEventListener('pointerdown', kick)
    document.removeEventListener('keydown', kick)
    if (!armed || welcomeMuted()) return
    try {
      getAudioCtx().resume().then(() => {
        if (armed && !welcomeMuted()) startModeMusic()
      }).catch(() => {})
    } catch { /* no audio */ }
    startModeMusic()
  }
  if (welcomeMuted()) return disarm
  startModeMusic()
  if (mode.running) return disarm
  document.addEventListener('pointerdown', kick)
  document.addEventListener('keydown', kick)
  return disarm
}

/* ============================================================
   CORRECT ANSWER — bright celebratory piano flourish
   Rising arpeggio C E G C5 + bright high chime
   ============================================================ */
export function playClap() {
  try {
    const ctx = getAudioCtx()
    const master = ctx.createGain()
    master.gain.value = 0.75
    master.connect(ctx.destination)

    const rev = makeReverb(ctx, 1.2, 4)
    const rg = ctx.createGain(); rg.gain.value = 0.28
    master.connect(rev); rev.connect(rg); rg.connect(ctx.destination)

    const now = ctx.currentTime
    // Rising C major arpeggio – quick and cheerful
    const arp = [261.63, 329.63, 392.00, 523.25, 659.25]
    arp.forEach((f, i) => pianoNote(ctx, master, f, now + i * 0.09, 0.55 + i * 0.04))

    // Bright chime accent on the top note
    const chime = ctx.createOscillator()
    chime.type = 'sine'
    chime.frequency.value = 1046.5 // C6 – bell-like
    const chimeEnv = ctx.createGain()
    chimeEnv.gain.setValueAtTime(0, now + 0.35)
    chimeEnv.gain.linearRampToValueAtTime(0.3, now + 0.37)
    chimeEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.1)
    chime.connect(chimeEnv); chimeEnv.connect(master)
    chime.start(now + 0.35); chime.stop(now + 1.2)

    // Warm chord underneath (C major) for fullness
    ;[261.63, 329.63, 392.00].forEach((f) => pianoNote(ctx, master, f, now + 0.36, 0.35))
  } catch { /* no audio */ }
}

/* ============================================================
   INCORRECT ANSWER — low dissonant "wrong" piano thud
   Diminished cluster + descending sad notes
   ============================================================ */
export function playSad() {
  try {
    const ctx = getAudioCtx()
    const master = ctx.createGain()
    master.gain.value = 0.7
    master.connect(ctx.destination)

    const rev = makeReverb(ctx, 1.5, 2.5)
    const rg = ctx.createGain(); rg.gain.value = 0.25
    master.connect(rev); rev.connect(rg); rg.connect(ctx.destination)

    const now = ctx.currentTime

    // Low dissonant thud — minor 2nd cluster (B2 + C3) = classic "wrong answer" impact
    pianoNote(ctx, master, 123.47, now, 0.65) // B2
    pianoNote(ctx, master, 130.81, now, 0.65) // C3
    pianoNote(ctx, master, 155.56, now, 0.4) // Eb3 (adds grit)

    // Descending sad phrase: A3 → F3 → D3 → B2
    const sadNotes = [220.00, 174.61, 146.83, 123.47]
    sadNotes.forEach((f, i) => pianoNote(ctx, master, f, now + 0.22 + i * 0.22, 0.32 - i * 0.04))
  } catch { /* no audio */ }
}

/* ============================================================
   TIMER — soft tick for the final seconds, double beep at time's up
   ============================================================ */
// A very soft once-a-second tick for the final 5 seconds — a nudge, not a siren.
export function playTimerTick() {
  try {
    const ctx = getAudioCtx()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = 1180
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.06, now + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
    osc.connect(g); g.connect(ctx.destination)
    osc.start(now); osc.stop(now + 0.1)
  } catch { /* no audio */ }
}

export function playTimerBeep() {
  try {
    const ctx = getAudioCtx()
    const now = ctx.currentTime
    ;[0, 0.18].forEach((offset) => {
      const osc = ctx.createOscillator()
      osc.type = 'square'
      osc.frequency.value = 880
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, now + offset)
      g.gain.linearRampToValueAtTime(0.22, now + offset + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16)
      osc.connect(g); g.connect(ctx.destination)
      osc.start(now + offset); osc.stop(now + offset + 0.18)
    })
  } catch { /* no audio */ }
}

/* ============================================================
   "IT'S YOUR TURN!" — energetic call-out chime
   ============================================================ */
export function playCallChime() {
  try {
    const ctx = getAudioCtx()
    const master = ctx.createGain()
    master.gain.value = 0.8
    master.connect(ctx.destination)

    const rev = makeReverb(ctx, 1.0, 3)
    const rg = ctx.createGain(); rg.gain.value = 0.22
    master.connect(rev); rev.connect(rg); rg.connect(ctx.destination)

    const now = ctx.currentTime
    // Bright rising "attention please!" triad + octave
    const notes = [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
    notes.forEach((f, i) => pianoNote(ctx, master, f, now + i * 0.11, 0.5 + i * 0.05))

    // Sparkle on top
    const sparkle = ctx.createOscillator()
    sparkle.type = 'sine'
    sparkle.frequency.value = 1568 // G6
    const sEnv = ctx.createGain()
    sEnv.gain.setValueAtTime(0, now + 0.42)
    sEnv.gain.linearRampToValueAtTime(0.25, now + 0.44)
    sEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.0)
    sparkle.connect(sEnv); sEnv.connect(master)
    sparkle.start(now + 0.42); sparkle.stop(now + 1.1)
  } catch { /* no audio */ }
}
