(() => {
  'use strict';

  const STORAGE_KEY = 'oneThingNow.v1';
  const DATA_VERSION = 1;
  const ALLOWED_TABS = ['studies', 'workout'];
  const ALLOWED_VIEWS = ['dump', 'shrink', 'now', 'done'];
  const ALLOWED_ENERGIES = ['low', 'medium', 'high'];
  const ALLOWED_MINUTES = [5, 10, 25];
  const DEFAULT_MINUTES = 10;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 96;

  const TAB_INFO = {
    studies: {
      label: 'Studies',
      dumpHint: 'Write one study task per line. Don\'t worry about size yet.',
      dumpPlaceholder: 'Finish math homework\nRead history chapter 4\nMake quiz notes',
      shrinkPlaceholder: 'Example: Read just 2 pages',
      chips: [
        { text: 'Read 2 pages', minutes: 10, energy: 'low' },
        { text: 'Open notes & read headings', minutes: 5, energy: 'low' },
        { text: 'Write 3 key points', minutes: 10, energy: 'medium' },
        { text: 'Do 1 practice problem', minutes: 10, energy: 'medium' },
        { text: 'Make 5 flashcards', minutes: 10, energy: 'medium' },
        { text: 'Focus on one topic deeply', minutes: 25, energy: 'high' }
      ],
      samples: [
        'Finish history chapter for test',
        'Practice algebra worksheet'
      ]
    },
    workout: {
      label: 'Workout',
      dumpHint: 'Write one workout task per line. Keep it simple.',
      dumpPlaceholder: 'Full body workout\nGo for a run\nStretch after sitting',
      shrinkPlaceholder: 'Example: Stretch for 5 minutes',
      chips: [
        { text: 'Stretch for 5 minutes', minutes: 5, energy: 'low' },
        { text: '5 min warm-up', minutes: 5, energy: 'low' },
        { text: 'Do 10 squats', minutes: 5, energy: 'low' },
        { text: 'Walk for 10 minutes', minutes: 10, energy: 'medium' },
        { text: '1 easy set of exercises', minutes: 10, energy: 'medium' },
        { text: 'Full 25 min workout', minutes: 25, energy: 'high' }
      ],
      samples: [
        'Get back into running',
        'Do strength training today'
      ]
    }
  };

  const ENERGY_LABELS = {
    low: 'Low',
    medium: 'Medium',
    high: 'High'
  };

  const BIG_TASK_WORDS = [
    'whole', 'entire', 'everything', 'all ', 'chapter', 'finish',
    'complete', 'exam', 'project', 'full ', 'clean up', 'rewrite'
  ];

  // Runtime state (not persisted)
  let storageAvailable = true;
  let audioCtx = null;
  let tickIntervalId = null;
  let toastTimeoutId = null;
  let undoPayload = null;
  let editingTaskId = null; // When editing/shrinking a specific task
  let pendingImportTasks = null;
  let resetConfirmActive = false;

  // Draft values inside Shrink editor
  let shrinkDraftEnergy = 'medium';
  let shrinkDraftMinutes = DEFAULT_MINUTES;

  // Load or initialize persistent state
  let state = loadState();

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const el = {
    body: document.body,
    headerSubtitle: $('header-subtitle'),
    muteBtn: $('mute-btn'),
    muteIconOn: $('mute-icon-on'),
    muteIconOff: $('mute-icon-off'),
    settingsBtn: $('settings-btn'),
    storageWarning: $('storage-warning'),

    stepBtns: {
      dump: $('step-btn-dump'),
      shrink: $('step-btn-shrink'),
      now: $('step-btn-now'),
      done: $('step-btn-done')
    },
    counts: {
      dump: $('count-dump'),
      shrink: $('count-shrink'),
      now: $('count-now'),
      done: $('count-done')
    },

    views: {
      dump: $('view-dump'),
      shrink: $('view-shrink'),
      now: $('view-now'),
      done: $('view-done')
    },

    // Dump
    dumpHint: $('dump-hint'),
    dumpInput: $('dump-input'),
    dumpAddBtn: $('dump-add-btn'),
    dumpSampleBtn: $('dump-sample-btn'),
    dumpWaitingCard: $('dump-waiting-card'),
    dumpWaitingHint: $('dump-waiting-hint'),
    dumpGoShrinkBtn: $('dump-go-shrink-btn'),
    dumpList: $('dump-list'),
    dumpReadyDetails: $('dump-ready-details'),
    dumpReadySummary: $('dump-ready-summary'),
    readyList: $('ready-list'),

    // Shrink
    shrinkEditorCard: $('shrink-editor-card'),
    shrinkProgressLabel: $('shrink-progress-label'),
    shrinkCancelEditBtn: $('shrink-cancel-edit-btn'),
    shrinkOriginalText: $('shrink-original-text'),
    shrinkChips: $('shrink-chips'),
    shrinkStepInput: $('shrink-step-input'),
    shrinkSizeTip: $('shrink-size-tip'),
    shrinkEnergyGroup: $('shrink-energy-group'),
    shrinkTimerGroup: $('shrink-timer-group'),
    shrinkSaveBtn: $('shrink-save-btn'),
    shrinkNextBtn: $('shrink-next-btn'),
    shrinkDeleteBtn: $('shrink-delete-btn'),
    shrinkEmptyCard: $('shrink-empty-card'),
    shrinkEmptyTitle: $('shrink-empty-title'),
    shrinkEmptyHint: $('shrink-empty-hint'),
    shrinkEmptyCta: $('shrink-empty-cta'),

    // Now
    nowEnergyGroup: $('now-energy-group'),
    nowTaskCard: $('now-task-card'),
    nowFallbackNote: $('now-fallback-note'),
    nowTaskMeta: $('now-task-meta'),
    nowStepText: $('now-step-text'),
    nowOriginalText: $('now-original-text'),
    nowTimerPresets: $('now-timer-presets'),
    timerRingWrap: $('timer-ring-wrap'),
    timerRingProgress: $('timer-ring-progress'),
    timerDisplay: $('timer-display'),
    timerStatus: $('timer-status'),
    timerStartBtn: $('timer-start-btn'),
    timerResetBtn: $('timer-reset-btn'),
    timerPlus5Btn: $('timer-plus5-btn'),
    nowDoneBtn: $('now-done-btn'),
    nowSkipBtn: $('now-skip-btn'),
    nowReshrinkBtn: $('now-reshrink-btn'),
    nowEmptyCard: $('now-empty-card'),
    nowEmptyTitle: $('now-empty-title'),
    nowEmptyHint: $('now-empty-hint'),
    nowEmptyPrimaryBtn: $('now-empty-primary-btn'),
    nowEmptySecondaryBtn: $('now-empty-secondary-btn'),

    // Done
    doneCountText: $('done-count-text'),
    doneList: $('done-list'),
    doneEmpty: $('done-empty'),
    doneGoNowBtn: $('done-go-now-btn'),

    // Bottom tabs
    tabBtnStudies: $('tab-btn-studies'),
    tabBtnWorkout: $('tab-btn-workout'),
    runningDotStudies: $('running-dot-studies'),
    runningDotWorkout: $('running-dot-workout'),

    // Toast
    toast: $('toast'),
    toastText: $('toast-text'),
    toastUndoBtn: $('toast-undo-btn'),

    // Settings modal
    settingsModal: $('settings-modal'),
    settingsCloseBtn: $('settings-close-btn'),
    toggleSound: $('toggle-sound'),
    toggleVibrate: $('toggle-vibrate'),
    testAlertBtn: $('test-alert-btn'),
    exportBtn: $('export-btn'),
    importBtn: $('import-btn'),
    importFileInput: $('import-file-input'),
    importConfirmBox: $('import-confirm-box'),
    importConfirmText: $('import-confirm-text'),
    importMergeBtn: $('import-merge-btn'),
    importReplaceBtn: $('import-replace-btn'),
    importCancelBtn: $('import-cancel-btn'),
    backupStatus: $('backup-status'),
    clearOldDoneBtn: $('clear-old-done-btn'),
    resetAllBtn: $('reset-all-btn'),
    resetConfirmRow: $('reset-confirm-row'),
    resetConfirmBtn: $('reset-confirm-btn'),
    resetCancelBtn: $('reset-cancel-btn')
  };

  // =========================================================
  // State & Storage Helpers
  // =========================================================

  function makeTimer(minutes = DEFAULT_MINUTES, taskId = null) {
    const safeMin = normalizeMinutes(minutes);
    return {
      taskId,
      durationSec: safeMin * 60,
      remainingSec: safeMin * 60,
      running: false,
      endAt: null,
      finished: false
    };
  }

  function makeDefaultTabState() {
    return {
      view: 'dump',
      energy: 'medium',
      dumpDraft: '',
      activeTaskId: null,
      timer: makeTimer(DEFAULT_MINUTES, null)
    };
  }

  function makeDefaultState() {
    return {
      version: DATA_VERSION,
      settings: {
        soundEnabled: true,
        vibrateEnabled: true
      },
      activeTab: 'studies',
      tabs: {
        studies: makeDefaultTabState(),
        workout: makeDefaultTabState()
      },
      tasks: []
    };
  }

  function normalizeMinutes(val) {
    const num = Number(val);
    return ALLOWED_MINUTES.includes(num) ? num : DEFAULT_MINUTES;
  }

  function normalizeEnergy(val) {
    return ALLOWED_ENERGIES.includes(val) ? val : 'medium';
  }

  function normalizeTab(val) {
    return ALLOWED_TABS.includes(val) ? val : 'studies';
  }

  function normalizeView(val) {
    return ALLOWED_VIEWS.includes(val) ? val : 'dump';
  }

  function makeId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `t_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function sanitizeTask(raw, fallbackOrder = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const rawText = String(raw.rawText || '').trim().slice(0, 240);
    if (!rawText) return null;
    const tab = normalizeTab(raw.tab);
    const smallStep = String(raw.smallStep || '').trim().slice(0, 140);
    let status = raw.status;
    if (status !== 'dump' && status !== 'ready' && status !== 'done') {
      status = smallStep ? 'ready' : 'dump';
    }
    if (status === 'ready' && !smallStep) {
      status = 'dump';
    }
    const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();
    const doneAt = status === 'done'
      ? (Number.isFinite(Number(raw.doneAt)) ? Number(raw.doneAt) : Date.now())
      : null;
    const order = Number.isFinite(Number(raw.order)) ? Number(raw.order) : fallbackOrder;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : makeId();

    return {
      id,
      tab,
      rawText,
      smallStep,
      energy: normalizeEnergy(raw.energy),
      minutes: normalizeMinutes(raw.minutes),
      status,
      order,
      createdAt,
      doneAt
    };
  }

  function sanitizeTabState(raw) {
    const base = makeDefaultTabState();
    if (!raw || typeof raw !== 'object') return base;
    base.view = normalizeView(raw.view);
    base.energy = normalizeEnergy(raw.energy);
    base.dumpDraft = typeof raw.dumpDraft === 'string' ? raw.dumpDraft.slice(0, 4000) : '';
    base.activeTaskId = typeof raw.activeTaskId === 'string' ? raw.activeTaskId : null;

    if (raw.timer && typeof raw.timer === 'object') {
      const durSec = Math.max(60, Math.min(3600, Math.round(Number(raw.timer.durationSec) || DEFAULT_MINUTES * 60)));
      const remSec = Math.max(0, Math.min(3600, Math.round(Number(raw.timer.remainingSec) ?? durSec)));
      const endAt = Number.isFinite(Number(raw.timer.endAt)) ? Number(raw.timer.endAt) : null;
      base.timer = {
        taskId: typeof raw.timer.taskId === 'string' ? raw.timer.taskId : null,
        durationSec: durSec,
        remainingSec: remSec,
        running: Boolean(raw.timer.running && endAt),
        endAt: raw.timer.running && endAt ? endAt : null,
        finished: Boolean(raw.timer.finished)
      };
    }
    return base;
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return makeDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return makeDefaultState();

      const next = makeDefaultState();
      next.activeTab = normalizeTab(parsed.activeTab);
      if (parsed.settings && typeof parsed.settings === 'object') {
        next.settings.soundEnabled = parsed.settings.soundEnabled !== false;
        next.settings.vibrateEnabled = parsed.settings.vibrateEnabled !== false;
      }
      if (parsed.tabs && typeof parsed.tabs === 'object') {
        next.tabs.studies = sanitizeTabState(parsed.tabs.studies);
        next.tabs.workout = sanitizeTabState(parsed.tabs.workout);
      }
      if (Array.isArray(parsed.tasks)) {
        next.tasks = parsed.tasks
          .map((item, idx) => sanitizeTask(item, idx + 1))
          .filter(Boolean);
      }
      return next;
    } catch (_err) {
      try {
        window.localStorage.setItem('__otn_test__', '1');
        window.localStorage.removeItem('__otn_test__');
      } catch (_writeErr) {
        storageAvailable = false;
      }
      return makeDefaultState();
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageAvailable = true;
    } catch (_err) {
      storageAvailable = false;
    }
    el.storageWarning.hidden = storageAvailable;
  }

  function getActiveTab() {
    return state.activeTab;
  }

  function getTabState(tab = state.activeTab) {
    return state.tabs[tab];
  }

  function nextOrder(tab) {
    let maxOrder = 0;
    for (const task of state.tasks) {
      if (task.tab === tab && task.order > maxOrder) {
        maxOrder = task.order;
      }
    }
    return maxOrder + 1;
  }

  function getLocalDateKey(timestamp) {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatTimeClock(timestamp) {
    const d = new Date(timestamp);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function formatCountdown(totalSec) {
    const safe = Math.max(0, Math.ceil(totalSec));
    const min = Math.floor(safe / 60);
    const sec = safe % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  // =========================================================
  // Task Queries
  // =========================================================

  function getDumpTasks(tab) {
    return state.tasks
      .filter((t) => t.tab === tab && t.status === 'dump')
      .sort((a, b) => a.order - b.order);
  }

  function getReadyTasks(tab) {
    return state.tasks
      .filter((t) => t.tab === tab && t.status === 'ready')
      .sort((a, b) => a.order - b.order);
  }

  function getTodayDoneTasks(tab) {
    const today = getLocalDateKey(Date.now());
    return state.tasks
      .filter((t) => t.tab === tab && t.status === 'done' && t.doneAt && getLocalDateKey(t.doneAt) === today)
      .sort((a, b) => b.doneAt - a.doneAt);
  }

  function getOlderDoneCount() {
    const today = getLocalDateKey(Date.now());
    return state.tasks.filter(
      (t) => t.status === 'done' && (!t.doneAt || getLocalDateKey(t.doneAt) !== today)
    ).length;
  }

  function getTaskById(id) {
    return state.tasks.find((t) => t.id === id) || null;
  }

  // Pick ONE task matching chosen energy (or gently fall back to lower effort)
  function pickOneTask(tab) {
    const tabState = getTabState(tab);
    const ready = getReadyTasks(tab);
    if (ready.length === 0) {
      return { task: null, reason: 'none_ready', fallbackFrom: null };
    }

    const energy = tabState.energy;
    const exact = ready.filter((t) => t.energy === energy);

    if (exact.length > 0) {
      const sticky = exact.find((t) => t.id === tabState.activeTaskId);
      return { task: sticky || exact[0], reason: 'exact', fallbackFrom: null, poolSize: exact.length };
    }

    // Gentle lower-effort fallback order
    const lowerMap = {
      high: ['medium', 'low'],
      medium: ['low'],
      low: []
    };

    for (const candidateEnergy of lowerMap[energy]) {
      const group = ready.filter((t) => t.energy === candidateEnergy);
      if (group.length > 0) {
        const sticky = group.find((t) => t.id === tabState.activeTaskId);
        return {
          task: sticky || group[0],
          reason: 'fallback',
          fallbackFrom: energy,
          poolSize: group.length
        };
      }
    }

    // If user is Low (or Medium with only High tasks), do NOT force a harder task silently
    return { task: null, reason: 'no_energy_match', fallbackFrom: energy };
  }

  // =========================================================
  // Audio Chime & Vibration (Zero external files)
  // =========================================================

  function unlockAudioContext() {
    if (!state.settings.soundEnabled) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      try {
        audioCtx = new AudioContextClass();
      } catch (_err) {
        audioCtx = null;
        return;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playGentleChime(kind = 'finish') {
    if (!state.settings.soundEnabled) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      if (!audioCtx) {
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const now = audioCtx.currentTime;
      const notes = kind === 'done'
        ? [523.25, 659.25] // C5 -> E5 soft win
        : [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 calm finish chord

      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);

        gain.gain.setValueAtTime(0.0001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.9);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.95);
      });
    } catch (_err) {
      // Ignore if audio is blocked on device
    }
  }

  function triggerVibration(pattern) {
    if (!state.settings.vibrateEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (_err) {
        // Ignore unsupported devices
      }
    }
  }

  // =========================================================
  // Timer Logic (Wall-clock based so screen lock stays accurate)
  // =========================================================

  function syncTimerToTask(tab, task) {
    const timer = getTabState(tab).timer;
    if (!task) {
      if (!timer.running) {
        getTabState(tab).timer = makeTimer(DEFAULT_MINUTES, null);
      }
      return;
    }

    if (timer.taskId !== task.id) {
      getTabState(tab).timer = makeTimer(task.minutes, task.id);
    }
  }

  function getDisplayRemainingSec(timer) {
    if (timer.running && timer.endAt) {
      return Math.max(0, (timer.endAt - Date.now()) / 1000);
    }
    return timer.remainingSec;
  }

  function tickTimers() {
    let anyChanged = false;
    let activeTabUpdated = false;

    for (const tab of ALLOWED_TABS) {
      const timer = getTabState(tab).timer;
      if (!timer.running || !timer.endAt) continue;

      const leftMs = timer.endAt - Date.now();
      if (leftMs <= 0) {
        timer.running = false;
        timer.endAt = null;
        timer.remainingSec = 0;
        timer.finished = true;
        anyChanged = true;
        if (tab === getActiveTab()) {
          activeTabUpdated = true;
        }
        playGentleChime('finish');
        triggerVibration([180, 90, 180]);
        showToast(`${TAB_INFO[tab].label} timer is up. Good job showing up.`);
      } else {
        timer.remainingSec = Math.ceil(leftMs / 1000);
        if (tab === getActiveTab()) {
          activeTabUpdated = true;
        }
      }
    }

    if (anyChanged) {
      saveState();
      updateRunningDots();
    }
    if (activeTabUpdated) {
      renderTimerOnly();
    }
    updateDocumentTitle();
  }

  function updateDocumentTitle() {
    const activeTimer = getTabState().timer;
    if (activeTimer.running && activeTimer.endAt) {
      const left = Math.max(0, (activeTimer.endAt - Date.now()) / 1000);
      document.title = `${formatCountdown(left)} · One Thing Now`;
      return;
    }
    const otherTab = getActiveTab() === 'studies' ? 'workout' : 'studies';
    const otherTimer = getTabState(otherTab).timer;
    if (otherTimer.running && otherTimer.endAt) {
      const left = Math.max(0, (otherTimer.endAt - Date.now()) / 1000);
      document.title = `${formatCountdown(left)} · One Thing Now`;
      return;
    }
    document.title = 'One Thing Now';
  }

  function updateRunningDots() {
    el.runningDotStudies.hidden = !state.tabs.studies.timer.running;
    el.runningDotWorkout.hidden = !state.tabs.workout.timer.running;
  }

  function startOrPauseTimer() {
    const tab = getActiveTab();
    const tabState = getTabState(tab);
    const pick = pickOneTask(tab);
    if (!pick.task) return;

    syncTimerToTask(tab, pick.task);
    const timer = tabState.timer;

    if (timer.running) {
      timer.remainingSec = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
      timer.running = false;
      timer.endAt = null;
    } else {
      unlockAudioContext();
      if (timer.finished || timer.remainingSec <= 0) {
        timer.durationSec = normalizeMinutes(pick.task.minutes) * 60;
        timer.remainingSec = timer.durationSec;
        timer.finished = false;
      }
      timer.running = true;
      timer.endAt = Date.now() + timer.remainingSec * 1000;
    }

    saveState();
    renderTimerOnly();
    updateRunningDots();
    updateDocumentTitle();
  }

  function resetTimer() {
    const tab = getActiveTab();
    const pick = pickOneTask(tab);
    const minutes = pick.task ? pick.task.minutes : DEFAULT_MINUTES;
    getTabState(tab).timer = makeTimer(minutes, pick.task ? pick.task.id : null);
    saveState();
    renderTimerOnly();
    updateRunningDots();
    updateDocumentTitle();
  }

  function addFiveMinutes() {
    const tab = getActiveTab();
    const tabState = getTabState(tab);
    const timer = tabState.timer;
    unlockAudioContext();
    timer.durationSec = 5 * 60;
    timer.remainingSec = 5 * 60;
    timer.finished = false;
    timer.running = true;
    timer.endAt = Date.now() + timer.remainingSec * 1000;
    saveState();
    renderTimerOnly();
    updateRunningDots();
    updateDocumentTitle();
  }

  function selectNowMinutes(minutes) {
    const safeMin = normalizeMinutes(minutes);
    const tab = getActiveTab();
    const pick = pickOneTask(tab);
    if (pick.task) {
      pick.task.minutes = safeMin;
    }
    getTabState(tab).timer = makeTimer(safeMin, pick.task ? pick.task.id : null);
    saveState();
    renderTimerOnly();
    updateRunningDots();
    updateDocumentTitle();
  }

  // =========================================================
  // Toast Notifications + Undo
  // =========================================================

  function showToast(message, undoFn = null) {
    clearTimeout(toastTimeoutId);
    undoPayload = typeof undoFn === 'function' ? undoFn : null;
    el.toastText.textContent = message;
    el.toastUndoBtn.hidden = !undoPayload;
    el.toast.hidden = false;

    const duration = undoPayload ? 5500 : 3200;
    toastTimeoutId = setTimeout(() => {
      el.toast.hidden = true;
      undoPayload = null;
    }, duration);
  }

  // =========================================================
  // Actions
  // =========================================================

  function switchTab(tab) {
    const safeTab = normalizeTab(tab);
    if (state.activeTab === safeTab) return;
    editingTaskId = null;
    state.activeTab = safeTab;
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function switchView(view) {
    const safeView = normalizeView(view);
    if (safeView !== 'shrink') {
      editingTaskId = null;
    }
    getTabState().view = safeView;
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function addDumpedTasks() {
    const tab = getActiveTab();
    const lines = el.dumpInput.value
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\]]+\s*/, '').trim())
      .filter(Boolean);

    if (lines.length === 0) {
      el.dumpInput.focus();
      showToast('Write at least one task first.');
      return;
    }

    let order = nextOrder(tab);
    const createdAt = Date.now();
    for (const rawText of lines) {
      state.tasks.push({
        id: makeId(),
        tab,
        rawText: rawText.slice(0, 240),
        smallStep: '',
        energy: 'medium',
        minutes: DEFAULT_MINUTES,
        status: 'dump',
        order: order++,
        createdAt,
        doneAt: null
      });
    }

    el.dumpInput.value = '';
    getTabState(tab).dumpDraft = '';
    saveState();
    showToast(lines.length === 1 ? 'Added 1 task.' : `Added ${lines.length} tasks.`);
    render();
  }

  function addSampleTasks() {
    const tab = getActiveTab();
    const samples = TAB_INFO[tab].samples;
    let order = nextOrder(tab);
    const createdAt = Date.now();
    for (const rawText of samples) {
      state.tasks.push({
        id: makeId(),
        tab,
        rawText,
        smallStep: '',
        energy: 'medium',
        minutes: DEFAULT_MINUTES,
        status: 'dump',
        order: order++,
        createdAt,
        doneAt: null
      });
    }
    saveState();
    showToast('Added 2 example tasks. Try shrinking them!');
    render();
  }

  function openShrinkForTask(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    editingTaskId = task.id;
    el.shrinkEditorCard.dataset.taskId = '';
    getTabState(task.tab).view = 'shrink';
    state.activeTab = task.tab;
    shrinkDraftEnergy = task.energy || 'medium';
    shrinkDraftMinutes = normalizeMinutes(task.minutes);
    el.shrinkStepInput.value = task.smallStep || '';
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function getShrinkTargetTask(tab) {
    if (editingTaskId) {
      const explicit = getTaskById(editingTaskId);
      if (explicit && explicit.tab === tab && explicit.status !== 'done') {
        return explicit;
      }
      editingTaskId = null;
    }
    const waiting = getDumpTasks(tab);
    return waiting[0] || null;
  }

  function saveShrunkTask() {
    const tab = getActiveTab();
    const target = getShrinkTargetTask(tab);
    if (!target) return;

    const stepText = el.shrinkStepInput.value.trim().slice(0, 140);
    if (!stepText) {
      el.shrinkStepInput.focus();
      showToast('Write a small step or tap one of the ideas.');
      return;
    }

    const wasEditingReady = target.status === 'ready';
    target.smallStep = stepText;
    target.energy = normalizeEnergy(shrinkDraftEnergy);
    target.minutes = normalizeMinutes(shrinkDraftMinutes);
    target.status = 'ready';

    // Update timer if this task is already on the Now screen
    const tabState = getTabState(tab);
    if (tabState.timer.taskId === target.id && !tabState.timer.running) {
      tabState.timer = makeTimer(target.minutes, target.id);
    }

    // If edited directly from Now or ready list, return cleanly to Now
    if (wasEditingReady && editingTaskId) {
      editingTaskId = null;
      tabState.activeTaskId = target.id;
      tabState.energy = target.energy;
      tabState.view = 'now';
      saveState();
      showToast('Small step updated.');
      render();
      return;
    }

    editingTaskId = null;
    el.shrinkEditorCard.dataset.taskId = '';
    const remainingWaiting = getDumpTasks(tab);

    if (remainingWaiting.length === 0) {
      tabState.activeTaskId = target.id;
      tabState.energy = target.energy;
      tabState.view = 'now';
      saveState();
      showToast('Saved! Here is your one thing.');
      render();
      return;
    }

    saveState();
    showToast(`Saved! ${remainingWaiting.length} left to shrink.`);
    render();
  }

  function deferShrinkTask() {
    const tab = getActiveTab();
    const target = getShrinkTargetTask(tab);
    if (!target) return;
    target.order = nextOrder(tab);
    editingTaskId = null;
    el.shrinkEditorCard.dataset.taskId = '';
    saveState();
    render();
  }

  function deleteTaskWithUndo(taskId) {
    const idx = state.tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const [removed] = state.tasks.splice(idx, 1);
    const tabState = getTabState(removed.tab);

    if (tabState.activeTaskId === removed.id) {
      tabState.activeTaskId = null;
    }
    if (tabState.timer.taskId === removed.id) {
      tabState.timer = makeTimer(DEFAULT_MINUTES, null);
    }
    if (editingTaskId === removed.id) {
      editingTaskId = null;
      el.shrinkEditorCard.dataset.taskId = '';
    }

    saveState();
    render();
    updateRunningDots();
    updateDocumentTitle();

    showToast('Task removed.', () => {
      state.tasks.splice(Math.min(idx, state.tasks.length), 0, removed);
      saveState();
      render();
    });
  }

  function markCurrentDone() {
    const tab = getActiveTab();
    const pick = pickOneTask(tab);
    if (!pick.task) return;

    const task = pick.task;
    const prevOrder = task.order;
    const prevActive = getTabState(tab).activeTaskId;

    task.status = 'done';
    task.doneAt = Date.now();
    getTabState(tab).activeTaskId = null;
    getTabState(tab).timer = makeTimer(DEFAULT_MINUTES, null);

    playGentleChime('done');
    triggerVibration([60, 40, 60]);

    saveState();
    render();
    updateRunningDots();
    updateDocumentTitle();

    showToast('Nice! Marked done.', () => {
      task.status = 'ready';
      task.doneAt = null;
      task.order = prevOrder;
      getTabState(tab).activeTaskId = prevActive || task.id;
      saveState();
      render();
    });
  }

  function skipCurrentTask() {
    const tab = getActiveTab();
    const pick = pickOneTask(tab);
    if (!pick.task) return;

    if (pick.poolSize && pick.poolSize <= 1) {
      showToast(
        pick.reason === 'fallback'
          ? 'That is the only smaller-effort task ready right now.'
          : 'That is the only task ready at this energy.'
      );
      return;
    }

    pick.task.order = nextOrder(tab);
    getTabState(tab).activeTaskId = null;
    getTabState(tab).timer = makeTimer(DEFAULT_MINUTES, null);
    saveState();
    render();
    updateRunningDots();
    updateDocumentTitle();
    showToast('Skipped for now. Here is the next one.');
  }

  function undoDoneTask(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.status = task.smallStep ? 'ready' : 'dump';
    task.doneAt = null;
    task.order = nextOrder(task.tab);
    saveState();
    render();
    showToast('Moved back to your list.');
  }

  function setNowEnergy(energy) {
    const tab = getActiveTab();
    const tabState = getTabState(tab);
    const safeEnergy = normalizeEnergy(energy);
    if (tabState.energy === safeEnergy) return;

    tabState.energy = safeEnergy;
    const pick = pickOneTask(tab);
    tabState.activeTaskId = pick.task ? pick.task.id : null;
    if (!tabState.timer.running) {
      tabState.timer = makeTimer(pick.task ? pick.task.minutes : DEFAULT_MINUTES, pick.task ? pick.task.id : null);
    }
    saveState();
    render();
    updateRunningDots();
    updateDocumentTitle();
  }

  function checkSizeTip(rawText, stepText) {
    const lower = `${stepText}`.toLowerCase();
    const wordCount = stepText.trim().split(/\s+/).filter(Boolean).length;
    const looksBig = wordCount >= 10 || BIG_TASK_WORDS.some((w) => lower.includes(w));
    el.shrinkSizeTip.hidden = !stepText.trim() || !looksBig;
  }

  // =========================================================
  // Rendering
  // =========================================================

  function render() {
    const tab = getActiveTab();
    const tabState = getTabState(tab);
    const info = TAB_INFO[tab];

    // Theme accent & header
    el.body.dataset.tab = tab;
    el.headerSubtitle.textContent = `${info.label} · saved on this device`;

    // Mute button
    const muted = !state.settings.soundEnabled;
    el.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    el.muteBtn.setAttribute('aria-label', muted ? 'Unmute timer sound' : 'Mute timer sound');
    el.muteBtn.title = muted ? 'Sound muted' : 'Sound on';
    el.muteIconOn.hidden = muted;
    el.muteIconOff.hidden = !muted;

    // Storage banner
    el.storageWarning.hidden = storageAvailable;

    // Bottom tabs
    el.tabBtnStudies.setAttribute('aria-current', tab === 'studies' ? 'page' : 'false');
    el.tabBtnWorkout.setAttribute('aria-current', tab === 'workout' ? 'page' : 'false');
    updateRunningDots();

    // Counts for step pills
    const dumpTasks = getDumpTasks(tab);
    const readyTasks = getReadyTasks(tab);
    const doneToday = getTodayDoneTasks(tab);

    updateBadge(el.counts.dump, dumpTasks.length);
    updateBadge(el.counts.shrink, dumpTasks.length);
    updateBadge(el.counts.now, readyTasks.length);
    updateBadge(el.counts.done, doneToday.length);

    // Step pill active states + views
    for (const view of ALLOWED_VIEWS) {
      const isCurrent = tabState.view === view;
      el.stepBtns[view].classList.toggle('is-active', isCurrent);
      el.stepBtns[view].setAttribute('aria-current', isCurrent ? 'step' : 'false');
      el.views[view].hidden = !isCurrent;
    }

    if (tabState.view === 'dump') renderDumpView(tab, tabState, info, dumpTasks, readyTasks);
    if (tabState.view === 'shrink') renderShrinkView(tab, info, dumpTasks, readyTasks);
    if (tabState.view === 'now') renderNowView(tab, tabState, dumpTasks, readyTasks);
    if (tabState.view === 'done') renderDoneView(doneToday);

    updateDocumentTitle();
  }

  function updateBadge(node, count) {
    if (count > 0) {
      node.textContent = String(count);
      node.hidden = false;
    } else {
      node.hidden = true;
    }
  }

  function renderDumpView(tab, tabState, info, dumpTasks, readyTasks) {
    el.dumpHint.textContent = info.dumpHint;
    el.dumpInput.placeholder = info.dumpPlaceholder;
    if (document.activeElement !== el.dumpInput) {
      el.dumpInput.value = tabState.dumpDraft || '';
    }
    el.dumpSampleBtn.hidden = dumpTasks.length > 0 || readyTasks.length > 0;

    // Waiting to shrink list
    el.dumpWaitingCard.hidden = dumpTasks.length === 0;
    if (dumpTasks.length > 0) {
      el.dumpWaitingHint.textContent = dumpTasks.length === 1
        ? '1 task waiting to be shrunk.'
        : `${dumpTasks.length} tasks waiting to be shrunk.`;
      el.dumpList.innerHTML = '';
      for (const task of dumpTasks) {
        const li = document.createElement('li');
        li.className = 'task-row';

        const main = document.createElement('div');
        main.className = 'task-row-main';
        const title = document.createElement('p');
        title.className = 'task-row-title';
        title.textContent = task.rawText;
        main.appendChild(title);

        const actions = document.createElement('div');
        actions.className = 'task-row-actions';

        const shrinkBtn = document.createElement('button');
        shrinkBtn.type = 'button';
        shrinkBtn.className = 'row-chip-btn';
        shrinkBtn.textContent = 'Shrink';
        shrinkBtn.addEventListener('click', () => openShrinkForTask(task.id));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'row-chip-btn is-danger';
        delBtn.setAttribute('aria-label', `Remove ${task.rawText}`);
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => deleteTaskWithUndo(task.id));

        actions.append(shrinkBtn, delBtn);
        li.append(main, actions);
        el.dumpList.appendChild(li);
      }
    }

    // Already shrunk tasks (collapsed)
    el.dumpReadyDetails.hidden = readyTasks.length === 0;
    el.dumpReadySummary.textContent = `Ready tasks (${readyTasks.length})`;
    el.readyList.innerHTML = '';
    for (const task of readyTasks) {
      const li = document.createElement('li');
      li.className = 'task-row';

      const main = document.createElement('div');
      main.className = 'task-row-main';
      const title = document.createElement('p');
      title.className = 'task-row-title';
      title.textContent = task.smallStep;
      const meta = document.createElement('p');
      meta.className = 'task-row-meta';
      meta.textContent = `${ENERGY_LABELS[task.energy]} · ${task.minutes} min`;
      main.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'task-row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'row-chip-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openShrinkForTask(task.id));

      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'row-chip-btn';
      focusBtn.textContent = 'Do';
      focusBtn.addEventListener('click', () => {
        getTabState(tab).activeTaskId = task.id;
        getTabState(tab).energy = task.energy;
        getTabState(tab).view = 'now';
        getTabState(tab).timer = makeTimer(task.minutes, task.id);
        saveState();
        render();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'row-chip-btn is-danger';
      delBtn.setAttribute('aria-label', `Remove ${task.smallStep}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => deleteTaskWithUndo(task.id));

      actions.append(editBtn, focusBtn, delBtn);
      li.append(main, actions);
      el.readyList.appendChild(li);
    }
  }

  function renderShrinkView(tab, info, dumpTasks, readyTasks) {
    const target = getShrinkTargetTask(tab);

    if (!target) {
      el.shrinkEditorCard.dataset.taskId = '';
      el.shrinkEditorCard.hidden = true;
      el.shrinkEmptyCard.hidden = false;
      if (readyTasks.length > 0) {
        el.shrinkEmptyTitle.textContent = 'All tasks are shrunk';
        el.shrinkEmptyHint.textContent = 'Pick your energy and focus on one thing.';
        el.shrinkEmptyCta.textContent = 'Go to Now →';
      } else {
        el.shrinkEmptyTitle.textContent = 'Nothing to shrink yet';
        el.shrinkEmptyHint.textContent = `Dump a few ${info.label.toLowerCase()} tasks first.`;
        el.shrinkEmptyCta.textContent = 'Go to Dump →';
      }
      return;
    }

    el.shrinkEditorCard.hidden = false;
    el.shrinkEmptyCard.hidden = true;

    const isEditingReady = target.status === 'ready';
    el.shrinkProgressLabel.textContent = isEditingReady
      ? 'Editing small step'
      : (dumpTasks.length === 1 ? '1 left to shrink' : `${dumpTasks.length} left to shrink`);
    el.shrinkCancelEditBtn.hidden = !isEditingReady;
    el.shrinkOriginalText.textContent = target.rawText;
    el.shrinkStepInput.placeholder = info.shrinkPlaceholder;

    // Populate draft values when switching to a task
    if (el.shrinkEditorCard.dataset.taskId !== target.id) {
      el.shrinkEditorCard.dataset.taskId = target.id;
      shrinkDraftEnergy = target.energy || 'medium';
      shrinkDraftMinutes = normalizeMinutes(target.minutes);
      el.shrinkStepInput.value = target.smallStep || '';
    }

    // Starter chips
    el.shrinkChips.innerHTML = '';
    const currentStepVal = el.shrinkStepInput.value.trim();
    for (const chipData of info.chips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      if (currentStepVal === chipData.text) {
        btn.classList.add('is-selected');
      }
      btn.textContent = chipData.text;
      btn.addEventListener('click', () => {
        el.shrinkStepInput.value = chipData.text;
        shrinkDraftEnergy = chipData.energy;
        shrinkDraftMinutes = chipData.minutes;
        renderShrinkChoiceStates();
        checkSizeTip(target.rawText, chipData.text);
        el.shrinkChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        el.shrinkStepInput.focus();
      });
      el.shrinkChips.appendChild(btn);
    }

    checkSizeTip(target.rawText, el.shrinkStepInput.value);
    renderShrinkChoiceStates();
    el.shrinkNextBtn.hidden = isEditingReady || dumpTasks.length <= 1;
    el.shrinkSaveBtn.textContent = isEditingReady ? 'Save changes' : 'Save small step';
  }

  function renderShrinkChoiceStates() {
    el.shrinkEnergyGroup.querySelectorAll('[data-energy]').forEach((btn) => {
      btn.setAttribute('aria-checked', btn.dataset.energy === shrinkDraftEnergy ? 'true' : 'false');
    });
    el.shrinkTimerGroup.querySelectorAll('[data-minutes]').forEach((btn) => {
      btn.setAttribute('aria-checked', Number(btn.dataset.minutes) === shrinkDraftMinutes ? 'true' : 'false');
    });
  }

  function renderNowView(tab, tabState, dumpTasks, readyTasks) {
    // Energy selector state
    el.nowEnergyGroup.querySelectorAll('[data-energy]').forEach((btn) => {
      btn.setAttribute('aria-checked', btn.dataset.energy === tabState.energy ? 'true' : 'false');
    });

    const pick = pickOneTask(tab);

    if (pick.task) {
      const task = pick.task;
      tabState.activeTaskId = task.id;
      syncTimerToTask(tab, task);

      el.nowTaskCard.hidden = false;
      el.nowEmptyCard.hidden = true;

      if (pick.reason === 'fallback') {
        el.nowFallbackNote.textContent = `No ${ENERGY_LABELS[pick.fallbackFrom]} tasks left. Here is a ${ENERGY_LABELS[task.energy]} one.`;
        el.nowFallbackNote.hidden = false;
      } else {
        el.nowFallbackNote.hidden = true;
      }

      el.nowTaskMeta.textContent = `${ENERGY_LABELS[task.energy]} energy · one small step`;
      el.nowStepText.textContent = task.smallStep;

      if (task.rawText && task.rawText.toLowerCase() !== task.smallStep.toLowerCase()) {
        el.nowOriginalText.textContent = `From: ${task.rawText}`;
        el.nowOriginalText.hidden = false;
      } else {
        el.nowOriginalText.hidden = true;
      }

      el.nowSkipBtn.hidden = false;
      renderTimerOnly();
      return;
    }

    // Empty / energy mismatch states
    el.nowTaskCard.hidden = true;
    el.nowEmptyCard.hidden = false;
    el.nowEmptySecondaryBtn.hidden = true;

    if (pick.reason === 'no_energy_match') {
      const lowerLabel = ENERGY_LABELS[tabState.energy];
      const nextAvailable = readyTasks[0];
      el.nowEmptyTitle.textContent = `No ${lowerLabel}-energy tasks right now`;
      el.nowEmptyHint.textContent = 'You can shrink a task smaller, or switch energy to try one that is ready.';
      el.nowEmptyPrimaryBtn.textContent = `Switch to ${ENERGY_LABELS[nextAvailable.energy]}`;
      el.nowEmptyPrimaryBtn.onclick = () => setNowEnergy(nextAvailable.energy);

      el.nowEmptySecondaryBtn.textContent = 'Shrink one smaller';
      el.nowEmptySecondaryBtn.hidden = false;
      el.nowEmptySecondaryBtn.onclick = () => openShrinkForTask(nextAvailable.id);
    } else if (dumpTasks.length > 0) {
      el.nowEmptyTitle.textContent = dumpTasks.length === 1
        ? '1 task ready to shrink'
        : `${dumpTasks.length} tasks ready to shrink`;
      el.nowEmptyHint.textContent = 'Turn one into a small step first so it feels easy to start.';
      el.nowEmptyPrimaryBtn.textContent = 'Shrink tasks →';
      el.nowEmptyPrimaryBtn.onclick = () => switchView('shrink');
    } else {
      el.nowEmptyTitle.textContent = 'Nothing on your plate';
      el.nowEmptyHint.textContent = `Dump a few ${TAB_INFO[tab].label.toLowerCase()} tasks to begin.`;
      el.nowEmptyPrimaryBtn.textContent = 'Dump tasks →';
      el.nowEmptyPrimaryBtn.onclick = () => switchView('dump');
    }
  }

  function renderTimerOnly() {
    const tab = getActiveTab();
    const timer = getTabState(tab).timer;
    const remSec = getDisplayRemainingSec(timer);
    const activePresetMin = Math.round(timer.durationSec / 60);

    el.timerDisplay.textContent = formatCountdown(remSec);

    const fraction = timer.durationSec > 0 ? Math.max(0, Math.min(1, remSec / timer.durationSec)) : 0;
    const offset = RING_CIRCUMFERENCE * (1 - fraction);
    el.timerRingProgress.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    el.timerRingProgress.style.strokeDashoffset = String(offset);

    el.timerRingWrap.classList.toggle('is-finished', timer.finished);

    if (timer.finished) {
      el.timerStatus.textContent = 'Time is up. Well done.';
      el.timerStartBtn.textContent = 'Restart';
      el.timerPlus5Btn.hidden = false;
    } else if (timer.running) {
      el.timerStatus.textContent = 'Stay with this one thing';
      el.timerStartBtn.textContent = 'Pause';
      el.timerPlus5Btn.hidden = true;
    } else if (remSec < timer.durationSec && remSec > 0) {
      el.timerStatus.textContent = 'Paused';
      el.timerStartBtn.textContent = 'Resume';
      el.timerPlus5Btn.hidden = true;
    } else {
      el.timerStatus.textContent = 'Ready when you are';
      el.timerStartBtn.textContent = 'Start timer';
      el.timerPlus5Btn.hidden = true;
    }

    el.nowTimerPresets.querySelectorAll('[data-minutes]').forEach((btn) => {
      btn.setAttribute('aria-checked', Number(btn.dataset.minutes) === activePresetMin ? 'true' : 'false');
    });
  }

  function renderDoneView(doneToday) {
    if (doneToday.length === 0) {
      el.doneCountText.textContent = 'Nothing finished today yet.';
      el.doneList.innerHTML = '';
      el.doneEmpty.hidden = false;
      return;
    }

    el.doneCountText.textContent = doneToday.length === 1
      ? '1 small step finished today.'
      : `${doneToday.length} small steps finished today.`;
    el.doneEmpty.hidden = true;
    el.doneList.innerHTML = '';

    for (const task of doneToday) {
      const li = document.createElement('li');
      li.className = 'task-row';

      const main = document.createElement('div');
      main.className = 'task-row-main';

      const title = document.createElement('p');
      title.className = 'task-row-title';
      title.textContent = task.smallStep || task.rawText;

      const meta = document.createElement('p');
      meta.className = 'task-row-meta';
      meta.textContent = `${formatTimeClock(task.doneAt)} · ${ENERGY_LABELS[task.energy]} · ${task.minutes} min`;

      main.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'task-row-actions';
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'row-chip-btn';
      undoBtn.textContent = 'Undo';
      undoBtn.addEventListener('click', () => undoDoneTask(task.id));
      actions.appendChild(undoBtn);

      li.append(main, actions);
      el.doneList.appendChild(li);
    }
  }

  // =========================================================
  // Settings & Backup Modal
  // =========================================================

  function openSettings() {
    el.toggleSound.checked = state.settings.soundEnabled;
    el.toggleVibrate.checked = state.settings.vibrateEnabled;
    el.backupStatus.hidden = true;
    el.importConfirmBox.hidden = true;
    pendingImportTasks = null;
    resetConfirmActive = false;
    el.resetConfirmRow.hidden = true;
    el.resetAllBtn.hidden = false;

    const olderCount = getOlderDoneCount();
    el.clearOldDoneBtn.hidden = olderCount === 0;
    if (olderCount > 0) {
      el.clearOldDoneBtn.textContent = olderCount === 1
        ? 'Clear 1 done task from past days'
        : `Clear ${olderCount} done tasks from past days`;
    }

    el.settingsModal.hidden = false;
    el.settingsCloseBtn.focus();
  }

  function closeSettings() {
    el.settingsModal.hidden = true;
    pendingImportTasks = null;
    resetConfirmActive = false;
  }

  function exportBackup() {
    const payload = {
      app: 'One Thing Now',
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      tasks: state.tasks
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `one-thing-now-backup-${getLocalDateKey(Date.now())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    el.backupStatus.textContent = `Saved backup with ${state.tasks.length} task${state.tasks.length === 1 ? '' : 's'}.`;
    el.backupStatus.hidden = false;
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tasks)) {
          throw new Error('Invalid file');
        }
        const cleaned = parsed.tasks
          .map((item, idx) => sanitizeTask(item, idx + 1))
          .filter(Boolean);

        pendingImportTasks = cleaned;
        el.importConfirmText.textContent = `Found ${cleaned.length} task${cleaned.length === 1 ? '' : 's'} in this backup file. Merge with your current tasks or replace everything?`;
        el.importConfirmBox.hidden = false;
        el.backupStatus.hidden = true;
      } catch (_err) {
        pendingImportTasks = null;
        el.importConfirmBox.hidden = true;
        el.backupStatus.textContent = 'Could not read that file. Pick a One Thing Now backup (.json) file.';
        el.backupStatus.hidden = false;
      }
      el.importFileInput.value = '';
    };
    reader.readAsText(file);
  }

  function applyImport(mode) {
    if (!pendingImportTasks) return;

    if (mode === 'replace') {
      state.tasks = pendingImportTasks.slice();
      for (const tab of ALLOWED_TABS) {
        state.tabs[tab].activeTaskId = null;
        state.tabs[tab].timer = makeTimer(DEFAULT_MINUTES, null);
      }
      el.backupStatus.textContent = `Restored ${state.tasks.length} task${state.tasks.length === 1 ? '' : 's'}.`;
    } else {
      const existingIds = new Set(state.tasks.map((t) => t.id));
      let added = 0;
      for (const incoming of pendingImportTasks) {
        if (!existingIds.has(incoming.id)) {
          state.tasks.push({ ...incoming, order: nextOrder(incoming.tab) });
          existingIds.add(incoming.id);
          added++;
        }
      }
      el.backupStatus.textContent = added === 0
        ? 'All tasks from that file were already here.'
        : `Merged ${added} new task${added === 1 ? '' : 's'}.`;
    }

    pendingImportTasks = null;
    editingTaskId = null;
    el.importConfirmBox.hidden = true;
    el.backupStatus.hidden = false;
    saveState();
    render();
  }

  // =========================================================
  // Wire Event Listeners
  // =========================================================

  function bindEvents() {
    // Bottom tabs
    el.tabBtnStudies.addEventListener('click', () => switchTab('studies'));
    el.tabBtnWorkout.addEventListener('click', () => switchTab('workout'));

    // Step nav
    for (const view of ALLOWED_VIEWS) {
      el.stepBtns[view].addEventListener('click', () => switchView(view));
    }

    // Header mute
    el.muteBtn.addEventListener('click', () => {
      state.settings.soundEnabled = !state.settings.soundEnabled;
      saveState();
      render();
      showToast(state.settings.soundEnabled ? 'Timer sound on.' : 'Timer sound muted.');
    });

    // Settings modal
    el.settingsBtn.addEventListener('click', openSettings);
    el.settingsCloseBtn.addEventListener('click', closeSettings);
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettings();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !el.settingsModal.hidden) closeSettings();
    });

    el.toggleSound.addEventListener('change', () => {
      state.settings.soundEnabled = el.toggleSound.checked;
      saveState();
      render();
    });

    el.toggleVibrate.addEventListener('change', () => {
      state.settings.vibrateEnabled = el.toggleVibrate.checked;
      saveState();
    });

    el.testAlertBtn.addEventListener('click', () => {
      unlockAudioContext();
      playGentleChime('finish');
      triggerVibration([120, 60, 120]);
      if (!state.settings.soundEnabled) {
        showToast('Turn on "Gentle chime sound" first to hear it.');
      }
    });

    el.exportBtn.addEventListener('click', exportBackup);
    el.importBtn.addEventListener('click', () => el.importFileInput.click());
    el.importFileInput.addEventListener('change', (e) => handleImportFile(e.target.files[0]));
    el.importMergeBtn.addEventListener('click', () => applyImport('merge'));
    el.importReplaceBtn.addEventListener('click', () => applyImport('replace'));
    el.importCancelBtn.addEventListener('click', () => {
      pendingImportTasks = null;
      el.importConfirmBox.hidden = true;
    });

    el.clearOldDoneBtn.addEventListener('click', () => {
      const today = getLocalDateKey(Date.now());
      state.tasks = state.tasks.filter(
        (t) => t.status !== 'done' || (t.doneAt && getLocalDateKey(t.doneAt) === today)
      );
      saveState();
      openSettings();
      render();
    });

    el.resetAllBtn.addEventListener('click', () => {
      resetConfirmActive = true;
      el.resetAllBtn.hidden = true;
      el.resetConfirmRow.hidden = false;
    });
    el.resetCancelBtn.addEventListener('click', () => {
      resetConfirmActive = false;
      el.resetConfirmRow.hidden = true;
      el.resetAllBtn.hidden = false;
    });
    el.resetConfirmBtn.addEventListener('click', () => {
      if (!resetConfirmActive) return;
      state = makeDefaultState();
      editingTaskId = null;
      saveState();
      closeSettings();
      render();
      showToast('All data cleared.');
    });

    // Dump view
    el.dumpInput.addEventListener('input', () => {
      getTabState().dumpDraft = el.dumpInput.value;
      saveState();
    });
    el.dumpAddBtn.addEventListener('click', addDumpedTasks);
    el.dumpSampleBtn.addEventListener('click', addSampleTasks);
    el.dumpGoShrinkBtn.addEventListener('click', () => switchView('shrink'));

    // Shrink view
    el.shrinkStepInput.addEventListener('input', () => {
      const tab = getActiveTab();
      const target = getShrinkTargetTask(tab);
      const val = el.shrinkStepInput.value;
      checkSizeTip(target ? target.rawText : '', val);
      el.shrinkChips.querySelectorAll('.chip').forEach((chip) => {
        chip.classList.toggle('is-selected', chip.textContent === val.trim());
      });
    });

    el.shrinkStepInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveShrunkTask();
      }
    });

    el.shrinkEnergyGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-energy]');
      if (!btn) return;
      shrinkDraftEnergy = normalizeEnergy(btn.dataset.energy);
      renderShrinkChoiceStates();
    });

    el.shrinkTimerGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-minutes]');
      if (!btn) return;
      shrinkDraftMinutes = normalizeMinutes(btn.dataset.minutes);
      renderShrinkChoiceStates();
    });

    el.shrinkSaveBtn.addEventListener('click', saveShrunkTask);
    el.shrinkNextBtn.addEventListener('click', deferShrinkTask);
    el.shrinkCancelEditBtn.addEventListener('click', () => {
      editingTaskId = null;
      el.shrinkEditorCard.dataset.taskId = '';
      switchView('now');
    });
    el.shrinkDeleteBtn.addEventListener('click', () => {
      const target = getShrinkTargetTask(getActiveTab());
      if (target) deleteTaskWithUndo(target.id);
    });
    el.shrinkEmptyCta.addEventListener('click', () => {
      const ready = getReadyTasks(getActiveTab());
      switchView(ready.length > 0 ? 'now' : 'dump');
    });

    // Now view
    el.nowEnergyGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-energy]');
      if (!btn) return;
      setNowEnergy(btn.dataset.energy);
    });

    el.nowTimerPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-minutes]');
      if (!btn) return;
      selectNowMinutes(btn.dataset.minutes);
    });

    el.timerStartBtn.addEventListener('click', startOrPauseTimer);
    el.timerResetBtn.addEventListener('click', resetTimer);
    el.timerPlus5Btn.addEventListener('click', addFiveMinutes);
    el.nowDoneBtn.addEventListener('click', markCurrentDone);
    el.nowSkipBtn.addEventListener('click', skipCurrentTask);
    el.nowReshrinkBtn.addEventListener('click', () => {
      const pick = pickOneTask(getActiveTab());
      if (pick.task) openShrinkForTask(pick.task.id);
    });

    // Done view
    el.doneGoNowBtn.addEventListener('click', () => switchView('now'));

    // Toast undo + tap to dismiss
    el.toastUndoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (undoPayload) {
        const fn = undoPayload;
        undoPayload = null;
        clearTimeout(toastTimeoutId);
        el.toast.hidden = true;
        fn();
      }
    });
    el.toast.addEventListener('click', () => {
      if (!undoPayload) {
        clearTimeout(toastTimeoutId);
        el.toast.hidden = true;
      }
    });

    // Catch up timer instantly when returning from background / phone lock
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) tickTimers();
    });
    window.addEventListener('focus', tickTimers);
  }

  // Register offline Service Worker (works on https:// and http://localhost)
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return;
    }
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Boot
  bindEvents();
  tickTimers();
  render();
  tickIntervalId = window.setInterval(tickTimers, 250);
  registerServiceWorker();

  // Keep reference clean if needed
  window.addEventListener('beforeunload', () => {
    if (tickIntervalId) clearInterval(tickIntervalId);
  });
})();
