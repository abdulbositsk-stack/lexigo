// One-time import of the data saved by the old single-file LexiGo. It ran on
// the same origin (inside an iframe), so its `vqt_*` localStorage keys are
// readable here. Nothing is deleted, so the migration is safe to repeat.

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

function readRaw(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

export function migrateLegacyStorage() {
  const classes = read('vqt_classes_v1', null)
  if (!Array.isArray(classes) || !classes.length) return null

  const perClass = {}
  for (const c of classes) {
    const id = c.id
    const k = (base) => base + '__' + id
    const selected = read(k('vqt_selected_units_v1'), null)
    let selectedUnits = {}
    if (selected && selected.v === 2 && selected.byGroup) selectedUnits = { ...selected.byGroup }
    else if (Array.isArray(selected) && c.groupTypeId) selectedUnits = { [c.groupTypeId]: selected }
    delete selectedUnits.__legacy
    perClass[id] = {
      words: read(k('vqt_words_v1'), []),
      history: read(k('vqt_history_v1'), {}),
      results: read(k('vqt_results_v1'), []),
      archive: read(k('vqt_results_archive_v1'), []),
      roster: read(k('vqt_roster_v1'), []),
      usedToday: read(k('vqt_used_today_v1'), { date: '', names: [] }),
      absentToday: read(k('vqt_absent_today_v1'), { date: '', names: [] }),
      recentWords: read(k('vqt_recent_words_v1'), []),
      battles: read(k('vqt_battle_results_v1'), []),
      selectedUnits,
    }
  }

  const timer = read('vqt_timer_v1', null)
  const wordCount = parseInt(readRaw('vqt_quiz_word_count_v1'), 10)
  const direction = readRaw('vqt_quiz_direction_v1')
  const battleCount = parseInt(readRaw('vqt_battle_word_count_v1'), 10)

  return {
    classes,
    groupTypes: read('vqt_group_types_v1', []),
    units: read('vqt_units_v1', []),
    perClass,
    settings: {
      smartReviewEnabled: readRaw('vqt_smart_review_v1') !== '0',
      quizMode: readRaw('vqt_quiz_mode_v1') === 'manual' ? 'manual' : 'random',
      timer: timer && typeof timer === 'object' ? timer : undefined,
      quizWordCount: wordCount >= 1 && wordCount <= 99 ? wordCount : 5,
      quizDirection: ['en2uz', 'uz2en', 'mixed'].includes(direction) ? direction : 'en2uz',
      showAskedWords: readRaw('vqt_show_asked_words_v1') === '1',
      battleWordCount: [3, 5, 7].includes(battleCount) ? battleCount : 3,
    },
    examplesCache: read('vqt_examples_v1', {}),
  }
}
