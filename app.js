/* ==========================================================================
   Timebox Planer — Offline-First PWA Logic (v4)
   - Microsoft To Do Swipe-Right auf Aufgaben -> Mein Tag hinzufügen/entfernen
   - 3-teilige Listenauswahl: 1. Systemisch | 2. Eigene Listen | 3. Unterlisten
   - Wochenübersicht (Woche/Tag) mit verstellbaren Kacheln (oben & unten ziehen)
   - Monats-/Tagesaufgaben nach unten in Aufgabenbereich ziehen -> sofort aus Kalender entfernen
   - Pomodoro Timer in oberer Leiste & per Wischfunktion erreichbar
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'timebox_app_state_v2';
  const LIST_COLORS = [
    '#4f46e5', '#0ea5e9', '#10b981', '#f59e0b',
    '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6'
  ];

  const TIMELINE_START_HOUR = 6;
  const TIMELINE_END_HOUR = 23;
  const SLOT_MINUTES = 30;
  const SLOT_HEIGHT_PX = 42;      // Tagesansicht: 42px pro 30 Min = 84px/Std (1,5x)
  const WEEK_HOUR_HEIGHT_PX = 72; // Wochenansicht: 72px pro Std (1,5x)
  const DAY_NAMES_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  const VIEW_ORDER = ['tasks', 'calendar', 'pomodoro'];
  const TOUCH_DROP_OFFSET_Y = -58; // Ziel & Vorschau oberhalb der Fingerspitze

  // =========================================================================
  // Date & Time Helpers
  // =========================================================================

  function getLocalDateStr(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseLocalDate(str) {
    if (!str) return null;
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }

  function addDays(dateStr, delta) {
    const d = parseLocalDate(dateStr);
    d.setDate(d.getDate() + delta);
    return getLocalDateStr(d);
  }

  function getMondayStr(dateStr) {
    const d = parseLocalDate(dateStr);
    const dayIdx = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dayIdx);
    return getLocalDateStr(d);
  }

  function getISOWeekNumber(dateStr) {
    const d = parseLocalDate(dateStr);
    const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    return Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  }

  function formatFullDateDE(dateStr) {
    const d = parseLocalDate(dateStr);
    return d.toLocaleDateString('de-DE', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatShortDateDE(dateStr) {
    const today = getLocalDateStr();
    if (dateStr === today) return 'Heute';
    if (dateStr === addDays(today, 1)) return 'Morgen';
    if (dateStr === addDays(today, -1)) return 'Gestern';
    const d = parseLocalDate(dateStr);
    return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  }

  function formatMonthYearDE(year, month) {
    const d = new Date(year, month, 1, 12, 0, 0);
    return d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  }

  function formatDurationLabel(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} Min.`;
    if (m === 0) return `${h} Std.`;
    return `${h} Std. ${m} Min.`;
  }

  function minutesToTimeStr(mins) {
    if (mins === null || mins === undefined) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function timeStrToMinutes(str) {
    if (!str || !str.includes(':')) return null;
    const [h, m] = str.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  }

  function uid() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // =========================================================================
  // Default State & Persistence
  // =========================================================================

  function createDefaultState() {
    const today = getLocalDateStr();
    const tomorrow = addDays(today, 1);

    const workId = uid();
    const privId = uid();
    const subProjId = uid();
    const subMeetId = uid();
    const subHomeId = uid();
    const subSportId = uid();

    const now = new Date();

    return {
      lists: [
        {
          id: workId,
          name: 'Arbeit',
          color: '#4f46e5',
          sublists: [
            { id: subProjId, name: 'Projekt Alpha' },
            { id: subMeetId, name: 'Meetings' }
          ]
        },
        {
          id: privId,
          name: 'Privat',
          color: '#10b981',
          sublists: [
            { id: subHomeId, name: 'Haushalt' },
            { id: subSportId, name: 'Sport' }
          ]
        }
      ],
      tasks: [
        {
          id: uid(),
          title: 'Wochenplan & Prioritäten festlegen',
          notes: 'Klicke mich an, um Fälligkeitsdatum oder Zeitblock anzupassen.',
          completed: false,
          listId: workId,
          sublistId: subProjId,
          dueDate: today,
          manualMyDayDate: null,
          scheduledDate: today,
          startMinutes: 9 * 60,
          duration: 60,
          createdAt: Date.now() - 4000
        },
        {
          id: uid(),
          title: 'Agenda für Team-Sync vorbereiten',
          notes: '',
          completed: false,
          listId: workId,
          sublistId: subMeetId,
          dueDate: today,
          manualMyDayDate: null,
          scheduledDate: null,
          startMinutes: null,
          duration: 30,
          createdAt: Date.now() - 3000
        },
        {
          id: uid(),
          title: 'Einkaufsliste schreiben',
          notes: 'Wische mich nach rechts für „Mein Tag“ oder ziehe mich in den Kalender.',
          completed: false,
          listId: privId,
          sublistId: subHomeId,
          dueDate: null,
          manualMyDayDate: null,
          scheduledDate: null,
          startMinutes: null,
          duration: 30,
          createdAt: Date.now() - 2000
        },
        {
          id: uid(),
          title: '30 Min. Laufen gehen',
          notes: '',
          completed: false,
          listId: privId,
          sublistId: subSportId,
          dueDate: tomorrow,
          manualMyDayDate: null,
          scheduledDate: tomorrow,
          startMinutes: 17 * 60,
          duration: 45,
          createdAt: Date.now() - 1000
        }
      ],
      ui: {
        activeView: 'tasks',
        taskFilter: { type: 'myday', listId: null, sublistId: null },
        showCompleted: false,
        selectedCalDate: today,
        calMode: 'week', // 'week' | 'day'
        calMonthYear: { year: now.getFullYear(), month: now.getMonth() },
        calMonthOpen: false,
        calDayStripCollapsed: false,
        collapsedSublists: {},
        calSheetFilter: { type: 'all', listId: null, sublistId: null },
        sheetHeight: 230,
        sheetCollapsed: false,
        pomo: {
          mode: 'focus',
          focusMins: 25,
          shortMins: 5,
          longMins: 15,
          taskId: '',
          completedTodayDate: today,
          completedRoundsToday: 0
        },
        theme: window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const mergedPomo = {
        ...def.ui.pomo,
        ...((parsed.ui && parsed.ui.pomo) || {})
      };
      if (mergedPomo.completedTodayDate !== getLocalDateStr()) {
        mergedPomo.completedTodayDate = getLocalDateStr();
        mergedPomo.completedRoundsToday = 0;
      }
      return {
        lists: Array.isArray(parsed.lists) && parsed.lists.length ? parsed.lists : def.lists,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        ui: {
          ...def.ui,
          ...(parsed.ui || {}),
          calSheetFilter: { ...def.ui.calSheetFilter, ...((parsed.ui && parsed.ui.calSheetFilter) || {}) },
          collapsedSublists: { ...((parsed.ui && parsed.ui.collapsedSublists) || {}) },
          pomo: mergedPomo
        }
      };
    } catch {
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Speichern fehlgeschlagen:', e);
    }
  }

  // =========================================================================
  // Domain Lookups
  // =========================================================================

  function getListById(listId) {
    return state.lists.find((l) => l.id === listId) || null;
  }

  function getSublistInfo(listId, sublistId) {
    if (!sublistId) return null;
    const list = getListById(listId);
    if (!list) return null;
    return (list.sublists || []).find((s) => s.id === sublistId) || null;
  }

  function hexToHsl(hex) {
    const clean = (hex || '#4f46e5').replace('#', '');
    if (clean.length !== 6) return [243, 75, 59];
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
  }

  function getSublistColor(list, sublistId) {
    if (!list) return '#4f46e5';
    if (!sublistId || !Array.isArray(list.sublists)) return list.color;
    const idx = list.sublists.findIndex((s) => s.id === sublistId);
    if (idx < 0) return list.color;
    const [h, s, l] = hexToHsl(list.color);
    const shifts = [
      { dh: 14, ds: -4, dl: 10 },
      { dh: -14, ds: 4, dl: -9 },
      { dh: 26, ds: -8, dl: 16 },
      { dh: -24, ds: 6, dl: 6 },
      { dh: 8, ds: -10, dl: -14 }
    ];
    const st = shifts[idx % shifts.length];
    const nh = (h + st.dh + 360) % 360;
    const ns = Math.max(30, Math.min(92, s + st.ds));
    const nl = Math.max(32, Math.min(68, l + st.dl));
    return `hsl(${nh}, ${ns}%, ${nl}%)`;
  }

  function findReorderTarget(container, itemSelector, draggedId, probeY, tolerance = 26) {
    if (!container) return null;
    const items = Array.from(container.querySelectorAll(itemSelector))
      .filter((el) => el.getAttribute('data-task-id') !== draggedId && el.offsetParent !== null);
    if (!items.length) return null;

    let closest = null;
    let minDist = Infinity;

    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (probeY >= r.top && probeY <= r.bottom) {
        return {
          el,
          taskId: el.getAttribute('data-task-id'),
          after: probeY >= r.top + r.height / 2
        };
      }
      const dist = probeY < r.top ? r.top - probeY : probeY - r.bottom;
      if (dist < minDist) {
        minDist = dist;
        closest = {
          el,
          taskId: el.getAttribute('data-task-id'),
          after: probeY > r.bottom
        };
      }
    }
    return minDist <= tolerance ? closest : null;
  }

  function isTaskInMyDayForDate(task, dateStr) {
    return task.dueDate === dateStr || task.manualMyDayDate === dateStr || task.scheduledDate === dateStr;
  }

  function getTasksForFilter(filter, includeCompleted) {
    const today = getLocalDateStr();
    const orderIndex = new Map(state.tasks.map((t, i) => [t.id, i]));
    const listIndex = new Map(state.lists.map((l, i) => [l.id, i]));
    const subIndex = new Map();
    state.lists.forEach((l) => {
      (l.sublists || []).forEach((s, i) => subIndex.set(`${l.id}|${s.id}`, i));
    });

    const result = state.tasks.filter((t) => {
      if (!includeCompleted && t.completed) return false;
      switch (filter.type) {
        case 'myday':
          return isTaskInMyDayForDate(t, today);
        case 'planned':
          return Boolean(t.dueDate);
        case 'all':
          return true;
        case 'main':
          return t.listId === filter.listId;
        case 'sub':
          return t.listId === filter.listId && t.sublistId === filter.sublistId;
        default:
          return true;
      }
    });

    result.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;

      if (filter.type === 'planned') {
        const cmp = (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        if (cmp !== 0) return cmp;
      } else if (filter.type === 'all') {
        const lA = listIndex.has(a.listId) ? listIndex.get(a.listId) : 9999;
        const lB = listIndex.has(b.listId) ? listIndex.get(b.listId) : 9999;
        if (lA !== lB) return lA - lB;

        const sA = a.sublistId && subIndex.has(`${a.listId}|${a.sublistId}`)
          ? subIndex.get(`${a.listId}|${a.sublistId}`) : -1;
        const sB = b.sublistId && subIndex.has(`${b.listId}|${b.sublistId}`)
          ? subIndex.get(`${b.listId}|${b.sublistId}`) : -1;
        if (sA !== sB) return sA - sB;
      } else if (filter.type === 'main') {
        const sA = a.sublistId && subIndex.has(`${a.listId}|${a.sublistId}`)
          ? subIndex.get(`${a.listId}|${a.sublistId}`) : -1;
        const sB = b.sublistId && subIndex.has(`${b.listId}|${b.sublistId}`)
          ? subIndex.get(`${b.listId}|${b.sublistId}`) : -1;
        if (sA !== sB) return sA - sB;
      }

      return (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0);
    });

    return result;
  }

  function reorderTask(draggedId, targetId, insertAfter, filterType) {
    if (!draggedId || !targetId || draggedId === targetId) return false;
    const fromIdx = state.tasks.findIndex((t) => t.id === draggedId);
    const targetTask = state.tasks.find((t) => t.id === targetId);
    if (fromIdx === -1 || !targetTask) return false;

    const [moved] = state.tasks.splice(fromIdx, 1);

    if (filterType === 'all') {
      moved.listId = targetTask.listId;
      moved.sublistId = targetTask.sublistId || null;
    } else if (filterType === 'main') {
      moved.sublistId = targetTask.sublistId || null;
    }

    const toIdx = state.tasks.findIndex((t) => t.id === targetId);
    if (toIdx === -1) {
      state.tasks.push(moved);
    } else {
      state.tasks.splice(insertAfter ? toIdx + 1 : toIdx, 0, moved);
    }
    return true;
  }

  function getTasksForCalendarDay(dateStr) {
    const today = getLocalDateStr();
    return state.tasks.filter((t) => {
      if (t.dueDate === dateStr) return true;
      if (t.scheduledDate === dateStr) return true;
      if (dateStr === today && t.manualMyDayDate === today) return true;
      return false;
    });
  }

  // Side-by-side column layout for overlapping timebox blocks
  function computeDayBlockLayout(tasks) {
    if (!tasks.length) return [];
    const sorted = [...tasks].sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
      return (b.duration || 30) - (a.duration || 30);
    });

    const clusters = [];
    let currentCluster = [];
    let clusterEnd = -1;

    sorted.forEach((task) => {
      const start = task.startMinutes;
      const end = start + (task.duration || 30);
      if (!currentCluster.length || start < clusterEnd) {
        currentCluster.push(task);
        clusterEnd = Math.max(clusterEnd, end);
      } else {
        clusters.push(currentCluster);
        currentCluster = [task];
        clusterEnd = end;
      }
    });
    if (currentCluster.length) clusters.push(currentCluster);

    const laidOut = [];
    clusters.forEach((cluster) => {
      const colEnds = [];
      const itemCols = [];
      cluster.forEach((task) => {
        const start = task.startMinutes;
        const end = start + (task.duration || 30);
        let placedCol = colEnds.findIndex((ce) => ce <= start);
        if (placedCol === -1) {
          placedCol = colEnds.length;
          colEnds.push(end);
        } else {
          colEnds[placedCol] = end;
        }
        itemCols.push({ task, col: placedCol });
      });
      const totalCols = colEnds.length;
      itemCols.forEach(({ task, col }) => {
        laidOut.push({ task, col, totalCols });
      });
    });

    return laidOut;
  }

  // =========================================================================
  // DOM References
  // =========================================================================

  const els = {
    app: document.getElementById('app'),
    mainSwipeArea: document.getElementById('mainSwipeArea'),
    viewsTrack: document.getElementById('viewsTrack'),
    offlineBadge: document.getElementById('offlineBadge'),
    tabTasks: document.getElementById('tabTasks'),
    tabCalendar: document.getElementById('tabCalendar'),
    tabPomodoro: document.getElementById('tabPomodoro'),
    pomoTabBadge: document.getElementById('pomoTabBadge'),
    installAppBtn: document.getElementById('installAppBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIconSun: document.getElementById('themeIconSun'),
    themeIconMoon: document.getElementById('themeIconMoon'),
    settingsBtn: document.getElementById('settingsBtn'),

    // Tasks View
    tasksView: document.getElementById('tasksView'),
    countMyDay: document.getElementById('countMyDay'),
    countPlanned: document.getElementById('countPlanned'),
    countAll: document.getElementById('countAll'),
    addMainListBtn: document.getElementById('addMainListBtn'),
    mainListsTree: document.getElementById('mainListsTree'),
    topSystemListsBar: document.getElementById('topSystemListsBar'),
    topCustomListsBar: document.getElementById('topCustomListsBar'),
    topSublistsWrapper: document.getElementById('topSublistsWrapper'),
    topSublistsBar: document.getElementById('topSublistsBar'),
    activeListTitle: document.getElementById('activeListTitle'),
    editActiveListBtn: document.getElementById('editActiveListBtn'),
    activeListSubtitle: document.getElementById('activeListSubtitle'),
    showCompletedToggle: document.getElementById('showCompletedToggle'),
    quickAddForm: document.getElementById('quickAddForm'),
    quickAddInput: document.getElementById('quickAddInput'),
    quickAddSublistSelect: document.getElementById('quickAddSublistSelect'),
    tasksListContainer: document.getElementById('tasksListContainer'),

    // Calendar View
    calendarView: document.getElementById('calendarView'),
    calPrevBtn: document.getElementById('calPrevBtn'),
    calNextBtn: document.getElementById('calNextBtn'),
    calMonthToggleBtn: document.getElementById('calMonthToggleBtn'),
    calSelectedDateLabel: document.getElementById('calSelectedDateLabel'),
    calModeWeekBtn: document.getElementById('calModeWeekBtn'),
    calModeDayBtn: document.getElementById('calModeDayBtn'),
    calTodayBtn: document.getElementById('calTodayBtn'),
    calQuickAddBtn: document.getElementById('calQuickAddBtn'),
    calQuickAddBar: document.getElementById('calQuickAddBar'),
    calQuickAddInput: document.getElementById('calQuickAddInput'),
    calQuickAddCloseBtn: document.getElementById('calQuickAddCloseBtn'),
    calMonthDrawer: document.getElementById('calMonthDrawer'),
    monthPrevBtn: document.getElementById('monthPrevBtn'),
    monthNextBtn: document.getElementById('monthNextBtn'),
    monthLabel: document.getElementById('monthLabel'),
    monthGrid: document.getElementById('monthGrid'),
    calDayTasksStrip: document.getElementById('calDayTasksStrip'),
    calWeekDaysHeader: document.getElementById('calWeekDaysHeader'),
    calDayScroll: document.getElementById('calDayScroll'),
    calTimeline: document.getElementById('calTimeline'),

    // Bottom Sheet
    calBottomSheet: document.getElementById('calBottomSheet'),
    sheetRemoveDropBanner: document.getElementById('sheetRemoveDropBanner'),
    sheetHandleBar: document.getElementById('sheetHandleBar'),
    sheetTaskCount: document.getElementById('sheetTaskCount'),
    sheetToggleBtn: document.getElementById('sheetToggleBtn'),
    sheetToggleIcon: document.getElementById('sheetToggleIcon'),
    sheetFilterBar: document.getElementById('sheetFilterBar'),
    sheetSubfilterBar: document.getElementById('sheetSubfilterBar'),
    sheetTasksList: document.getElementById('sheetTasksList'),

    // Pomodoro View
    pomodoroView: document.getElementById('pomodoroView'),
    pomoRingProgress: document.getElementById('pomoRingProgress'),
    pomoPhaseLabel: document.getElementById('pomoPhaseLabel'),
    pomoTimeDisplay: document.getElementById('pomoTimeDisplay'),
    pomoRoundLabel: document.getElementById('pomoRoundLabel'),
    pomoStartPauseBtn: document.getElementById('pomoStartPauseBtn'),
    pomoResetBtn: document.getElementById('pomoResetBtn'),
    pomoSkipBtn: document.getElementById('pomoSkipBtn'),
    pomoTaskPickerBtn: document.getElementById('pomoTaskPickerBtn'),
    pomoPickerSelected: document.getElementById('pomoPickerSelected'),
    pomoTaskPickerPanel: document.getElementById('pomoTaskPickerPanel'),
    pomoPickerFilterBar: document.getElementById('pomoPickerFilterBar'),
    pomoPickerSubfilterBar: document.getElementById('pomoPickerSubfilterBar'),
    pomoPickerList: document.getElementById('pomoPickerList'),
    pomoCompleteTaskBtn: document.getElementById('pomoCompleteTaskBtn'),
    pomoFocusMins: document.getElementById('pomoFocusMins'),
    pomoShortMins: document.getElementById('pomoShortMins'),
    pomoLongMins: document.getElementById('pomoLongMins'),

    // Floating
    dragGhost: document.getElementById('dragGhost'),
    toast: document.getElementById('toast'),

    // Task Modal
    taskModal: document.getElementById('taskModal'),
    closeTaskModalBtn: document.getElementById('closeTaskModalBtn'),
    cancelTaskModalBtn: document.getElementById('cancelTaskModalBtn'),
    taskDetailForm: document.getElementById('taskDetailForm'),
    editTaskId: document.getElementById('editTaskId'),
    editTaskTitle: document.getElementById('editTaskTitle'),
    editTaskListTarget: document.getElementById('editTaskListTarget'),
    editTaskDueDate: document.getElementById('editTaskDueDate'),
    editTaskStartTime: document.getElementById('editTaskStartTime'),
    editTaskDuration: document.getElementById('editTaskDuration'),
    clearTimeboxWrap: document.getElementById('clearTimeboxWrap'),
    clearTimeboxBtn: document.getElementById('clearTimeboxBtn'),
    editTaskMyDay: document.getElementById('editTaskMyDay'),
    autoMyDayNote: document.getElementById('autoMyDayNote'),
    editTaskNotes: document.getElementById('editTaskNotes'),
    deleteTaskBtn: document.getElementById('deleteTaskBtn'),

    // List Modal
    listModal: document.getElementById('listModal'),
    listModalHeading: document.getElementById('listModalHeading'),
    closeListModalBtn: document.getElementById('closeListModalBtn'),
    cancelListModalBtn: document.getElementById('cancelListModalBtn'),
    listForm: document.getElementById('listForm'),
    editListId: document.getElementById('editListId'),
    editListParentId: document.getElementById('editListParentId'),
    editListName: document.getElementById('editListName'),
    listColorGroup: document.getElementById('listColorGroup'),
    colorSwatches: document.getElementById('colorSwatches'),
    deleteListBtn: document.getElementById('deleteListBtn'),

    // Settings Modal
    settingsModal: document.getElementById('settingsModal'),
    closeSettingsModalBtn: document.getElementById('closeSettingsModalBtn'),
    swStatusText: document.getElementById('swStatusText'),
    netStatusText: document.getElementById('netStatusText'),
    modalInstallBtn: document.getElementById('modalInstallBtn'),
    exportDataBtn: document.getElementById('exportDataBtn'),
    importDataInput: document.getElementById('importDataInput')
  };

  // =========================================================================
  // Toast, Theme & Online Status
  // =========================================================================

  let toastTimer = null;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2800);
  }

  function applyTheme() {
    const isDark = state.ui.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const edgeBg = isDark ? '#111827' : '#ffffff';
    document.documentElement.style.backgroundColor = edgeBg;
    if (document.body) document.body.style.backgroundColor = edgeBg;
    els.themeIconSun.classList.toggle('hidden', !isDark);
    els.themeIconMoon.classList.toggle('hidden', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', edgeBg);
  }

  function updateOnlineStatus() {
    const online = navigator.onLine;
    els.offlineBadge.classList.toggle('hidden', online);
    els.netStatusText.textContent = online ? 'Online' : 'Offline (lokal aktiv)';
  }

  // =========================================================================
  // View Switching + Horizontale Wischfunktion (Aufgaben <-> Kalender <-> Pomodoro)
  // =========================================================================

  let isSheetResizing = false;
  let taskCardSwipeActive = false;

  function applyViewsTrackOffset(idx, extraPx = 0) {
    const pct = -(idx * (100 / VIEW_ORDER.length));
    if (extraPx) {
      els.viewsTrack.style.transform = `translate3d(calc(${pct}% + ${extraPx}px), 0, 0)`;
    } else {
      els.viewsTrack.style.transform = `translate3d(${pct}%, 0, 0)`;
    }
  }

  function setActiveView(view, options = {}) {
    if (!VIEW_ORDER.includes(view)) view = 'tasks';
    const prevView = state.ui.activeView;
    const animate = options.animate !== false;
    state.ui.activeView = view;
    saveState();

    const viewsMap = {
      tasks: { el: els.tasksView, tab: els.tabTasks },
      calendar: { el: els.calendarView, tab: els.tabCalendar },
      pomodoro: { el: els.pomodoroView, tab: els.tabPomodoro }
    };

    Object.entries(viewsMap).forEach(([key, item]) => {
      const isActive = key === view;
      item.el.classList.toggle('active', isActive);
      item.el.setAttribute('aria-hidden', String(!isActive));
      item.tab.classList.toggle('active', isActive);
      item.tab.setAttribute('aria-selected', String(isActive));
    });

    const targetIdx = VIEW_ORDER.indexOf(view);
    els.viewsTrack.classList.remove('is-dragging');
    if (!animate) {
      els.viewsTrack.classList.add('no-transition');
      applyViewsTrackOffset(targetIdx, 0);
      void els.viewsTrack.offsetWidth;
      els.viewsTrack.classList.remove('no-transition');
    } else {
      applyViewsTrackOffset(targetIdx, 0);
    }

    if (view === 'calendar') {
      applyBottomSheetHeight(false);
      renderCalendar();
      if (prevView !== 'calendar' || !animate) {
        scrollTimelineToDefault();
      }
    } else if (view === 'pomodoro') {
      renderPomodoroView();
    } else {
      renderTasksView();
    }
  }

  function initViewSwipe() {
    let startX = 0;
    let startY = 0;
    let lastDx = 0;
    let startTime = 0;
    let tracking = false;
    let lock = null; // 'horizontal' | 'vertical' | null
    let startedOnTaskCard = false;

    els.mainSwipeArea.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      if (drag.active || drag.pending || resizeState.active || isSheetResizing || taskCardSwipeActive) return;

      const t = e.target;
      if (
        t.closest('.no-swipe') ||
        t.closest('[data-drag-grip]') ||
        t.closest('.resize-handle-top') ||
        t.closest('.resize-handle-bottom') ||
        t.closest('[data-cal-check]') ||
        t.closest('.modal-overlay:not(.hidden)') ||
        t.closest('input, textarea, select')
      ) {
        tracking = false;
        return;
      }

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastDx = 0;
      startTime = Date.now();
      lock = null;
      startedOnTaskCard = Boolean(t.closest('.task-swipe-wrapper'));
      tracking = true;
    }, { passive: true });

    els.mainSwipeArea.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      if (drag.active || resizeState.active || isSheetResizing || taskCardSwipeActive) {
        if (lock === 'horizontal') {
          els.viewsTrack.classList.remove('is-dragging');
          applyViewsTrackOffset(VIEW_ORDER.indexOf(state.ui.activeView), 0);
        }
        tracking = false;
        lock = null;
        return;
      }

      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (lock === null) {
        if (Math.hypot(dx, dy) < 8) return;
        // Rechts-Wischen auf einer Aufgabenkarte gehört dem „Mein Tag“-Swipe
        if (state.ui.activeView === 'tasks' && startedOnTaskCard && dx > 0) {
          lock = 'vertical';
          tracking = false;
          return;
        }
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          lock = 'horizontal';
          els.viewsTrack.classList.add('is-dragging');
        } else {
          lock = 'vertical';
          tracking = false;
          return;
        }
      }

      if (lock === 'horizontal') {
        e.preventDefault();
        lastDx = dx;
        const curIdx = VIEW_ORDER.indexOf(state.ui.activeView);
        let visualDx = dx;
        if ((curIdx === 0 && dx > 0) || (curIdx === VIEW_ORDER.length - 1 && dx < 0)) {
          visualDx = dx * 0.24;
        }
        applyViewsTrackOffset(curIdx, visualDx);
      }
    }, { passive: false });

    function finishViewSwipe() {
      if (!tracking && lock !== 'horizontal') return;
      const wasHorizontal = lock === 'horizontal';
      const dx = lastDx;
      const dt = Math.max(1, Date.now() - startTime);

      tracking = false;
      lock = null;
      lastDx = 0;

      if (!wasHorizontal) return;

      els.viewsTrack.classList.remove('is-dragging');
      const curIdx = VIEW_ORDER.indexOf(state.ui.activeView);
      const containerW = els.mainSwipeArea.clientWidth || window.innerWidth;
      const velocity = Math.abs(dx) / dt;
      const shouldSwitch = Math.abs(dx) > Math.max(52, containerW * 0.21) || (Math.abs(dx) > 32 && velocity > 0.32);

      if (shouldSwitch && dx < 0 && curIdx < VIEW_ORDER.length - 1) {
        setActiveView(VIEW_ORDER[curIdx + 1], { animate: true });
      } else if (shouldSwitch && dx > 0 && curIdx > 0) {
        setActiveView(VIEW_ORDER[curIdx - 1], { animate: true });
      } else {
        applyViewsTrackOffset(curIdx, 0);
      }
    }

    els.mainSwipeArea.addEventListener('touchend', finishViewSwipe, { passive: true });
    els.mainSwipeArea.addEventListener('touchcancel', finishViewSwipe, { passive: true });
  }

  // =========================================================================
  // Microsoft To Do Swipe-Right on Task Cards -> Add/Toggle "Mein Tag"
  // =========================================================================

  let suppressTaskCardClick = false;
  let tasksReorderActive = false;
  let cancelTasksReorderHold = null;

  function initTaskCardSwipe() {
    let activeWrapper = null;
    let activeCard = null;
    let activeTaskId = null;
    let startX = 0;
    let startY = 0;
    let currentDx = 0;
    let isHorizontalSwipe = null;

    els.tasksListContainer.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || tasksReorderActive) return;
      if (e.target.closest('[data-toggle-check]') || e.target.closest('[data-task-reorder-grip]')) return;

      const wrapper = e.target.closest('.task-swipe-wrapper[data-task-id]');
      if (!wrapper) return;

      activeWrapper = wrapper;
      activeCard = wrapper.querySelector('.task-card');
      activeTaskId = wrapper.getAttribute('data-task-id');
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      currentDx = 0;
      isHorizontalSwipe = null;
    }, { passive: true });

    els.tasksListContainer.addEventListener('touchmove', (e) => {
      if (!activeWrapper || !activeCard || e.touches.length !== 1) return;
      if (tasksReorderActive) {
        activeWrapper.classList.remove('is-swiping');
        activeCard.style.transform = '';
        activeWrapper = null;
        activeCard = null;
        isHorizontalSwipe = null;
        return;
      }

      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (isHorizontalSwipe === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Nur nach RECHTS swipen auf der Aufgabe abfangen; nach links lässt View-Swipe durch!
        if (dx > 8 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          isHorizontalSwipe = true;
          taskCardSwipeActive = true;
          if (typeof cancelTasksReorderHold === 'function') cancelTasksReorderHold();
          activeWrapper.classList.add('is-swiping');
        } else {
          isHorizontalSwipe = false;
          activeWrapper = null;
          activeCard = null;
          return;
        }
      }

      if (isHorizontalSwipe) {
        e.preventDefault();
        currentDx = Math.max(0, Math.min(130, dx));
        activeCard.style.transform = `translateX(${currentDx}px)`;
      }
    }, { passive: false });

    function finishCardSwipe() {
      if (!activeWrapper || !activeCard) {
        taskCardSwipeActive = false;
        return;
      }

      const wrapper = activeWrapper;
      const card = activeCard;
      const taskId = activeTaskId;
      const dx = currentDx;

      wrapper.classList.remove('is-swiping');
      card.style.transform = '';
      activeWrapper = null;
      activeCard = null;
      activeTaskId = null;
      currentDx = 0;
      isHorizontalSwipe = null;

      if (dx >= 68 && taskId) {
        suppressTaskCardClick = true;
        const task = state.tasks.find((t) => t.id === taskId);
        const today = getLocalDateStr();
        if (task) {
          if (navigator.vibrate) navigator.vibrate(14);
          if (task.manualMyDayDate === today && task.dueDate !== today && task.scheduledDate !== today) {
            task.manualMyDayDate = null;
            saveState();
            renderAll();
          } else {
            task.manualMyDayDate = today;
            saveState();
            renderAll();
          }
        }
        setTimeout(() => { suppressTaskCardClick = false; }, 160);
      }

      setTimeout(() => { taskCardSwipeActive = false; }, 40);
    }

    els.tasksListContainer.addEventListener('touchend', finishCardSwipe, { passive: true });
    els.tasksListContainer.addEventListener('touchcancel', finishCardSwipe, { passive: true });
  }

  function initTasksListReorder() {
    const tDrag = {
      pending: false,
      active: false,
      isTouch: false,
      taskId: null,
      sourceWrap: null,
      targetWrap: null,
      insertAfter: false,
      startX: 0,
      startY: 0,
      currentY: 0,
      holdTimer: null,
      autoScrollRaf: null
    };

    const scrollContainer = document.querySelector('.tasks-content-scroll');

    function clearIndicator() {
      if (tDrag.targetWrap) {
        tDrag.targetWrap.classList.remove('drop-before', 'drop-after');
        tDrag.targetWrap = null;
      }
    }

    cancelTasksReorderHold = () => {
      clearTimeout(tDrag.holdTimer);
      tDrag.holdTimer = null;
      if (!tDrag.active) {
        tDrag.pending = false;
        tDrag.taskId = null;
        tDrag.sourceWrap = null;
      }
    };

    function runTasksAutoScroll() {
      if (!tDrag.active || !scrollContainer) return;
      const rect = scrollContainer.getBoundingClientRect();
      const edge = 56;
      const probeY = tDrag.isTouch ? Math.max(8, tDrag.currentY + TOUCH_DROP_OFFSET_Y) : tDrag.currentY;
      if (probeY > rect.top && probeY < rect.top + edge) {
        scrollContainer.scrollTop -= 8;
      } else if (probeY < rect.bottom && probeY > rect.bottom - edge) {
        scrollContainer.scrollTop += 8;
      }
      tDrag.autoScrollRaf = requestAnimationFrame(runTasksAutoScroll);
    }

    function updateReorderPosition(x, y) {
      tDrag.currentY = y;
      positionDragGhost(x, y, tDrag.isTouch);

      const probeY = tDrag.isTouch ? Math.max(8, y + TOUCH_DROP_OFFSET_Y) : y;
      const match = findReorderTarget(
        els.tasksListContainer,
        '.task-swipe-wrapper[data-task-id]',
        tDrag.taskId,
        probeY,
        28
      );

      clearIndicator();
      if (match) {
        tDrag.insertAfter = match.after;
        tDrag.targetWrap = match.el;
        match.el.classList.add(tDrag.insertAfter ? 'drop-after' : 'drop-before');
      }
    }

    function activateTasksReorder(x, y) {
      const task = state.tasks.find((t) => t.id === tDrag.taskId);
      if (!task) return;

      tDrag.pending = false;
      tDrag.active = true;
      tasksReorderActive = true;
      suppressTaskCardClick = true;
      taskCardSwipeActive = true;
      if (tDrag.sourceWrap) tDrag.sourceWrap.classList.add('is-dragging-source');
      if (navigator.vibrate) navigator.vibrate(15);

      els.dragGhost.innerHTML = `
        <div class="drag-ghost-title">${escapeHtml(task.title)}</div>
        <div class="drag-ghost-target">↕ Reihenfolge ändern</div>
      `;
      els.dragGhost.classList.remove('hidden');
      updateReorderPosition(x, y);
      runTasksAutoScroll();
    }

    els.tasksListContainer.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('[data-toggle-check]') || e.target.closest('[data-toggle-sublist]')) return;

      const grip = e.target.closest('[data-task-reorder-grip]');
      const wrap = e.target.closest('.task-swipe-wrapper[data-task-id]');
      if (!wrap) return;

      const taskId = wrap.getAttribute('data-task-id');
      if (!taskId) return;

      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      tDrag.isTouch = isTouch;
      tDrag.startX = e.clientX;
      tDrag.startY = e.clientY;
      tDrag.currentY = e.clientY;
      tDrag.taskId = taskId;
      tDrag.sourceWrap = wrap;
      clearTimeout(tDrag.holdTimer);
      tDrag.holdTimer = null;

      if (grip || e.pointerType === 'mouse') {
        if (grip) {
          e.preventDefault();
          e.stopPropagation();
        }
        tDrag.pending = true;
      } else {
        tDrag.pending = false;
        tDrag.holdTimer = setTimeout(() => {
          activateTasksReorder(tDrag.startX, tDrag.startY);
        }, 160);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (tDrag.active) {
        e.preventDefault();
        updateReorderPosition(e.clientX, e.clientY);
        return;
      }

      if (!tDrag.taskId) return;
      const dist = Math.hypot(e.clientX - tDrag.startX, e.clientY - tDrag.startY);
      if (tDrag.pending && dist > 5) {
        activateTasksReorder(e.clientX, e.clientY);
      } else if (tDrag.holdTimer && dist > 10) {
        clearTimeout(tDrag.holdTimer);
        tDrag.holdTimer = null;
        tDrag.taskId = null;
        tDrag.sourceWrap = null;
      }
    });

    function finishReorder() {
      clearTimeout(tDrag.holdTimer);
      tDrag.holdTimer = null;
      cancelAnimationFrame(tDrag.autoScrollRaf);

      const wasActive = tDrag.active;
      if (wasActive && tDrag.taskId && tDrag.targetWrap) {
        const targetId = tDrag.targetWrap.getAttribute('data-task-id');
        if (reorderTask(tDrag.taskId, targetId, tDrag.insertAfter, state.ui.taskFilter.type)) {
          saveState();
          renderAll();
        }
      }

      clearIndicator();
      if (tDrag.sourceWrap) tDrag.sourceWrap.classList.remove('is-dragging-source');
      if (wasActive) els.dragGhost.classList.add('hidden');

      tDrag.pending = false;
      tDrag.active = false;
      tDrag.taskId = null;
      tDrag.sourceWrap = null;
      tasksReorderActive = false;

      if (wasActive) {
        setTimeout(() => {
          suppressTaskCardClick = false;
          taskCardSwipeActive = false;
        }, 120);
      }
    }

    window.addEventListener('pointerup', finishReorder);
    window.addEventListener('pointercancel', finishReorder);
    window.addEventListener('touchmove', (e) => {
      if (tDrag.active) e.preventDefault();
    }, { passive: false });
  }

  // =========================================================================
  // Render: 3-teiliges Listen-System + Aufgabenliste
  // =========================================================================

  function renderListsNavigation() {
    const today = getLocalDateStr();
    const openTasks = state.tasks.filter((t) => !t.completed);
    const filter = state.ui.taskFilter;

    const myDayCount = openTasks.filter((t) => isTaskInMyDayForDate(t, today)).length;
    const plannedCount = openTasks.filter((t) => Boolean(t.dueDate)).length;
    const allCount = openTasks.length;

    // Desktop Sidebar
    els.countMyDay.textContent = myDayCount;
    els.countPlanned.textContent = plannedCount;
    els.countAll.textContent = allCount;

    document.querySelectorAll('.smart-lists .nav-item').forEach((btn) => {
      const type = btn.getAttribute('data-filter-type');
      btn.classList.toggle('active', filter.type === type);
    });

    els.mainListsTree.innerHTML = state.lists.map((list) => {
      const mainCount = openTasks.filter((t) => t.listId === list.id).length;
      const isMainActive = filter.type === 'main' && filter.listId === list.id;

      const sublistsHtml = (list.sublists || []).map((sub) => {
        const subCount = openTasks.filter((t) => t.listId === list.id && t.sublistId === sub.id).length;
        const subColor = getSublistColor(list, sub.id);
        const isSubActive =
          filter.type === 'sub' &&
          filter.listId === list.id &&
          filter.sublistId === sub.id;

        return `
          <div class="list-row">
            <button class="nav-item sublist-item ${isSubActive ? 'active' : ''}"
                    data-select-sub="${list.id}|${sub.id}">
              <span class="sublist-branch">↳</span>
              <span class="origin-dot" style="background:${subColor}"></span>
              <span class="nav-label">${escapeHtml(sub.name)}</span>
              <span class="nav-count">${subCount}</span>
            </button>
            <div class="list-row-actions">
              <button class="mini-icon-btn" title="Unterliste bearbeiten" data-edit-sub="${list.id}|${sub.id}">✎</button>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="list-group">
          <div class="list-row">
            <button class="nav-item ${isMainActive ? 'active' : ''}" data-select-main="${list.id}">
              <span class="nav-color-dot" style="background:${list.color}"></span>
              <span class="nav-label">${escapeHtml(list.name)}</span>
              <span class="nav-count">${mainCount}</span>
            </button>
            <div class="list-row-actions">
              <button class="mini-icon-btn" title="Unterliste hinzufügen" data-add-sub="${list.id}">+</button>
              <button class="mini-icon-btn" title="Hauptliste bearbeiten" data-edit-main="${list.id}">✎</button>
            </div>
          </div>
          ${sublistsHtml ? `<div class="sublists-wrap">${sublistsHtml}</div>` : ''}
        </div>
      `;
    }).join('');

    // TEIL 1 (Oben): Systemische Listen (Mein Tag, Geplant, Alle)
    const systemChips = [
      { key: 'myday', label: '☀️ Mein Tag', count: myDayCount, active: filter.type === 'myday' },
      { key: 'planned', label: '📅 Geplant', count: plannedCount, active: filter.type === 'planned' },
      { key: 'all', label: '📋 Alle', count: allCount, active: filter.type === 'all' }
    ];

    els.topSystemListsBar.innerHTML = systemChips.map((c) => `
      <button type="button" class="list-chip system-chip ${c.active ? 'active' : ''}" data-top-key="${c.key}">
        <span>${escapeHtml(c.label)}</span>
        <span class="chip-count">${c.count}</span>
      </button>
    `).join('');

    // TEIL 2 (Darunter): Eigene Hauptlisten + "+ Liste"
    const activeMainId = (filter.type === 'main' || filter.type === 'sub') ? filter.listId : null;
    els.topCustomListsBar.innerHTML =
      state.lists.map((l) => {
        const cnt = openTasks.filter((t) => t.listId === l.id).length;
        const isActive = activeMainId === l.id;
        return `
          <button type="button" class="list-chip ${isActive ? 'active' : ''}" data-top-key="main:${l.id}">
            <span class="origin-dot" style="background:${l.color}"></span>
            <span>${escapeHtml(l.name)}</span>
            <span class="chip-count">${cnt}</span>
          </button>
        `;
      }).join('') +
      `<button type="button" class="list-chip list-chip-add" data-top-action="add-main">+ Liste</button>`;

    // TEIL 3 (Darunter): Unterlisten der ausgewählten Hauptliste + "+ Unterliste"
    if (activeMainId) {
      const activeMain = getListById(activeMainId);
      if (activeMain) {
        const allMainCount = openTasks.filter((t) => t.listId === activeMain.id).length;
        const isAllMainActive = filter.type === 'main';
        const subItemsHtml = (activeMain.sublists || []).map((sub) => {
          const subCount = openTasks.filter((t) => t.listId === activeMain.id && t.sublistId === sub.id).length;
          const subColor = getSublistColor(activeMain, sub.id);
          const isSubActive = filter.type === 'sub' && filter.sublistId === sub.id;
          return `
            <button type="button" class="sublist-chip ${isSubActive ? 'active' : ''}"
                    data-top-sub="${activeMain.id}|${sub.id}">
              <span class="origin-dot" style="background:${subColor}"></span>
              <span>${escapeHtml(sub.name)}</span>
              <span class="chip-count">${subCount}</span>
            </button>
          `;
        }).join('');

        els.topSublistsBar.innerHTML = `
          <button type="button" class="sublist-chip ${isAllMainActive ? 'active' : ''}"
                  data-top-key="main:${activeMain.id}">
            <span>Alle in ${escapeHtml(activeMain.name)}</span>
            <span class="chip-count">${allMainCount}</span>
          </button>
          ${subItemsHtml}
          <button type="button" class="sublist-chip sublist-chip-add" data-top-add-sub="${activeMain.id}">+ Unterliste</button>
        `;
        els.topSublistsWrapper.classList.remove('hidden');
      } else {
        els.topSublistsWrapper.classList.add('hidden');
      }
    } else {
      els.topSublistsWrapper.classList.add('hidden');
    }
  }

  function renderTasksView() {
    renderListsNavigation();

    const filter = state.ui.taskFilter;
    const today = getLocalDateStr();
    els.showCompletedToggle.checked = Boolean(state.ui.showCompleted);

    let title = 'Mein Tag';
    let subtitle = formatFullDateDE(today);
    let canEditList = false;

    if (filter.type === 'planned') {
      title = 'Geplant';
      subtitle = '';
    } else if (filter.type === 'all') {
      title = 'Alle Aufgaben';
      subtitle = '';
    } else if (filter.type === 'main') {
      const list = getListById(filter.listId);
      title = list ? list.name : 'Liste';
      subtitle = '';
      canEditList = Boolean(list);
    } else if (filter.type === 'sub') {
      const list = getListById(filter.listId);
      const sub = getSublistInfo(filter.listId, filter.sublistId);
      title = sub ? sub.name : 'Unterliste';
      subtitle = '';
      canEditList = Boolean(sub);
    }

    els.activeListTitle.textContent = title;
    els.activeListSubtitle.textContent = subtitle;
    els.activeListSubtitle.classList.toggle('hidden', !subtitle);
    els.editActiveListBtn.classList.toggle('hidden', !canEditList);

    if (filter.type === 'main') {
      const list = getListById(filter.listId);
      if (list && list.sublists && list.sublists.length > 0) {
        els.quickAddSublistSelect.classList.remove('hidden');
        els.quickAddSublistSelect.innerHTML =
          `<option value="">Direkt in ${escapeHtml(list.name)}</option>` +
          list.sublists.map((s) => `<option value="${s.id}">↳ ${escapeHtml(s.name)}</option>`).join('');
      } else {
        els.quickAddSublistSelect.classList.add('hidden');
      }
    } else {
      els.quickAddSublistSelect.classList.add('hidden');
    }

    const tasks = getTasksForFilter(filter, state.ui.showCompleted);
    if (!tasks.length) {
      els.tasksListContainer.innerHTML = `
        <div class="empty-state">
          <strong>Keine offenen Aufgaben</strong>
        </div>
      `;
      return;
    }

    function renderTaskItemHtml(task, badgeMode = 'default') {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const accentColor = getSublistColor(list, task.sublistId);
      const metaBadges = [];
      const inMyDayToday = isTaskInMyDayForDate(task, today);
      const canRemoveManualMyDay = task.manualMyDayDate === today && task.dueDate !== today && task.scheduledDate !== today;

      if (badgeMode === 'default') {
        if (filter.type === 'main') {
          if (sub) {
            metaBadges.push(`<span class="sublist-label">↳ ${escapeHtml(sub.name)}</span>`);
          }
        } else if (filter.type !== 'sub') {
          if (list) {
            const originText = sub ? `${list.name} › ${sub.name}` : list.name;
            metaBadges.push(`
              <span class="list-origin-label">
                <span class="origin-dot" style="background:${accentColor}"></span>
                ${escapeHtml(originText)}
              </span>
            `);
          }
        }
      }

      if (inMyDayToday && filter.type !== 'myday') {
        metaBadges.push(`<span class="myday-chip">☀️ Mein Tag</span>`);
      }

      if (task.dueDate) {
        const isToday = task.dueDate === today;
        const isOverdue = !task.completed && task.dueDate < today;
        const cls = isOverdue ? 'is-overdue' : (isToday ? 'is-today' : '');
        metaBadges.push(`<span class="due-chip ${cls}">📅 ${escapeHtml(formatShortDateDE(task.dueDate))}</span>`);
      }

      if (task.scheduledDate && task.startMinutes !== null) {
        metaBadges.push(
          `<span class="time-chip">⏱ ${minutesToTimeStr(task.startMinutes)} · ${task.duration || 30}m</span>`
        );
      }

      const swipeHintText = canRemoveManualMyDay ? '☀️ Aus Mein Tag' : '☀️ Mein Tag';

      return `
        <div class="task-swipe-wrapper ${canRemoveManualMyDay ? 'is-removing-myday' : ''}" data-task-id="${task.id}">
          <div class="task-swipe-bg">${swipeHintText}</div>
          <div class="task-card ${task.completed ? 'completed' : ''}" data-task-id="${task.id}" style="border-left-color:${accentColor}">
            <button type="button" class="task-check ${task.completed ? 'checked' : ''}"
                    data-toggle-check="${task.id}" aria-label="Aufgabe abhaken">
              ${task.completed ? '✓' : ''}
            </button>
            <div class="task-content">
              <div class="task-title">${escapeHtml(task.title)}</div>
              ${metaBadges.length ? `<div class="task-meta">${metaBadges.join('')}</div>` : ''}
            </div>
            <span class="drag-grip task-reorder-grip no-swipe" data-task-reorder-grip="${task.id}" title="Hoch-/Runterziehen">⋮⋮</span>
          </div>
        </div>
      `;
    }

    const collapsedMap = state.ui.collapsedSublists || {};

    if (filter.type === 'main') {
      const activeList = getListById(filter.listId);
      const sublists = activeList && Array.isArray(activeList.sublists) ? activeList.sublists : [];
      const validSubIds = new Set(sublists.map((s) => s.id));
      const directTasks = tasks.filter((t) => !t.sublistId || !validSubIds.has(t.sublistId));

      let html = directTasks.map((t) => renderTaskItemHtml(t, 'default')).join('');

      sublists.forEach((sub) => {
        const subTasks = tasks.filter((t) => t.sublistId === sub.id);
        if (!subTasks.length) return;
        const key = `${activeList.id}|${sub.id}`;
        const isCollapsed = Boolean(collapsedMap[key]);
        const subColor = getSublistColor(activeList, sub.id);

        html += `
          <div class="sublist-group ${isCollapsed ? 'is-collapsed' : ''}" data-sublist-group="${key}">
            <button type="button" class="sublist-group-header" data-toggle-sublist="${key}" aria-expanded="${String(!isCollapsed)}">
              <span class="sublist-group-chevron" aria-hidden="true">▾</span>
              <span class="origin-dot" style="background:${subColor}"></span>
              <span class="sublist-group-title">${escapeHtml(sub.name)}</span>
              <span class="sublist-group-count">${subTasks.length}</span>
            </button>
            <div class="sublist-group-items">
              ${subTasks.map((t) => renderTaskItemHtml(t, 'hideOrigin')).join('')}
            </div>
          </div>
        `;
      });

      els.tasksListContainer.innerHTML = html;
      return;
    }

    if (filter.type === 'all' || filter.type === 'planned') {
      const validListIds = new Set(state.lists.map((l) => l.id));
      let html = '';

      state.lists.forEach((list) => {
        const listTasks = tasks.filter((t) => t.listId === list.id);
        if (!listTasks.length) return;

        const sublists = Array.isArray(list.sublists) ? list.sublists : [];
        const validSubIds = new Set(sublists.map((s) => s.id));
        const directTasks = listTasks.filter((t) => !t.sublistId || !validSubIds.has(t.sublistId));
        const mainKey = `tasks|${filter.type}|main|${list.id}`;
        const isMainCollapsed = Boolean(collapsedMap[mainKey]);

        let innerHtml = directTasks.map((t) => renderTaskItemHtml(t, 'hideOrigin')).join('');

        sublists.forEach((sub) => {
          const subTasks = listTasks.filter((t) => t.sublistId === sub.id);
          if (!subTasks.length) return;
          const subKey = `tasks|${filter.type}|sub|${list.id}|${sub.id}`;
          const isSubCollapsed = Boolean(collapsedMap[subKey]);
          const subColor = getSublistColor(list, sub.id);

          innerHtml += `
            <div class="sublist-group ${isSubCollapsed ? 'is-collapsed' : ''}" data-sublist-group="${subKey}">
              <button type="button" class="sublist-group-header" data-toggle-sublist="${subKey}" aria-expanded="${String(!isSubCollapsed)}">
                <span class="sublist-group-chevron" aria-hidden="true">▾</span>
                <span class="origin-dot" style="background:${subColor}"></span>
                <span class="sublist-group-title">${escapeHtml(sub.name)}</span>
                <span class="sublist-group-count">${subTasks.length}</span>
              </button>
              <div class="sublist-group-items">
                ${subTasks.map((t) => renderTaskItemHtml(t, 'hideOrigin')).join('')}
              </div>
            </div>
          `;
        });

        html += `
          <div class="sublist-group is-mainlist-group ${isMainCollapsed ? 'is-collapsed' : ''}" data-sublist-group="${mainKey}">
            <button type="button" class="sublist-group-header is-mainlist-header" data-toggle-sublist="${mainKey}" aria-expanded="${String(!isMainCollapsed)}">
              <span class="sublist-group-chevron" aria-hidden="true">▾</span>
              <span class="origin-dot" style="background:${list.color}"></span>
              <span class="sublist-group-title">${escapeHtml(list.name)}</span>
              <span class="sublist-group-count">${listTasks.length}</span>
            </button>
            <div class="sublist-group-items">
              ${innerHtml}
            </div>
          </div>
        `;
      });

      const orphanTasks = tasks.filter((t) => !t.listId || !validListIds.has(t.listId));
      if (orphanTasks.length) {
        html += orphanTasks.map((t) => renderTaskItemHtml(t, 'default')).join('');
      }

      els.tasksListContainer.innerHTML = html;
      return;
    }

    els.tasksListContainer.innerHTML = tasks.map((t) => renderTaskItemHtml(t, 'default')).join('');
  }

  // =========================================================================
  // Render: Calendar View (Woche + Tag + Monat + Verstellbare Kacheln)
  // =========================================================================

  function renderCalendar() {
    const selDate = state.ui.selectedCalDate;
    const mode = state.ui.calMode || 'week';

    if (mode === 'week') {
      const kw = getISOWeekNumber(selDate);
      const d = parseLocalDate(selDate);
      els.calSelectedDateLabel.textContent = `KW ${kw} · ${MONTH_NAMES_SHORT[d.getMonth()]}`;
    } else {
      els.calSelectedDateLabel.textContent = formatFullDateDE(selDate);
    }

    els.calModeWeekBtn.classList.toggle('active', mode === 'week');
    els.calModeDayBtn.classList.toggle('active', mode === 'day');

    const isMonthOpen = Boolean(state.ui.calMonthOpen);
    els.calMonthDrawer.classList.toggle('open', isMonthOpen);
    els.calMonthDrawer.setAttribute('aria-hidden', String(!isMonthOpen));
    els.calMonthToggleBtn.classList.toggle('open', isMonthOpen);
    els.calMonthToggleBtn.setAttribute('aria-expanded', String(isMonthOpen));

    renderMonthGrid();
    renderCalDayStrip();
    renderCalTimeline();
    renderBottomSheet();
  }

  function renderMonthGrid() {
    const { year, month } = state.ui.calMonthYear;
    els.monthLabel.textContent = formatMonthYearDE(year, month);

    const today = getLocalDateStr();
    const selDate = state.ui.selectedCalDate;

    const dateTaskCounts = new Map();
    state.tasks.forEach((t) => {
      if (t.completed) return;
      if (t.dueDate) dateTaskCounts.set(t.dueDate, (dateTaskCounts.get(t.dueDate) || 0) + 1);
      if (t.scheduledDate && t.scheduledDate !== t.dueDate) {
        dateTaskCounts.set(t.scheduledDate, (dateTaskCounts.get(t.scheduledDate) || 0) + 1);
      }
    });

    const firstDay = new Date(year, month, 1, 12, 0, 0);
    const startWeekday = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    let html = '';
    for (let i = 0; i < totalCells; i++) {
      const cellDateObj = new Date(year, month, 1 - startWeekday + i, 12, 0, 0);
      const cellDateStr = getLocalDateStr(cellDateObj);
      const isOtherMonth = cellDateObj.getMonth() !== month;
      const isToday = cellDateStr === today;
      const isSelected = cellDateStr === selDate;
      const count = dateTaskCounts.get(cellDateStr) || 0;
      const dotsCount = Math.min(count, 3);

      const classes = [
        'month-day-cell',
        isOtherMonth ? 'is-other-month' : '',
        isToday ? 'is-today' : '',
        isSelected ? 'is-selected' : ''
      ].filter(Boolean).join(' ');

      html += `
        <button type="button" class="${classes}" data-month-date="${cellDateStr}" aria-label="${formatFullDateDE(cellDateStr)}">
          <span>${cellDateObj.getDate()}</span>
          <span class="month-day-dots">
            ${'<span class="month-day-dot"></span>'.repeat(dotsCount)}
          </span>
        </button>
      `;
    }
    els.monthGrid.innerHTML = html;
  }

  function renderCalDayStrip() {
    const selDate = state.ui.selectedCalDate;
    const today = getLocalDateStr();
    const dayTasks = getTasksForCalendarDay(selDate);
    const isCollapsed = Boolean(state.ui.calDayStripCollapsed);

    els.calDayTasksStrip.classList.toggle('is-collapsed', isCollapsed);

    const label = selDate === today
      ? `Mein Tag & Fällig heute (${dayTasks.length})`
      : `Aufgaben fällig am ${formatShortDateDE(selDate)} (${dayTasks.length})`;

    const headerHtml = `
      <div class="day-strip-header">
        <button type="button" class="day-strip-toggle-btn" data-toggle-day-strip aria-expanded="${String(!isCollapsed)}" title="Ein-/Ausblenden">
          <span class="day-strip-chevron" aria-hidden="true">▾</span>
          <span>${escapeHtml(label)}</span>
        </button>
      </div>
    `;

    if (!dayTasks.length) {
      els.calDayTasksStrip.innerHTML = `
        ${headerHtml}
        <div class="day-strip-body">
          <div class="day-strip-empty">Keine Aufgaben für diesen Tag — ziehe eine Aufgabe auf einen Tag/Stundenplan oder tippe oben auf +.</div>
        </div>
      `;
      return;
    }

    const pillsHtml = dayTasks.map((task) => {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const borderColor = getSublistColor(list, task.sublistId);
      const hasTime = task.scheduledDate === selDate && task.startMinutes !== null;
      return `
        <div class="day-strip-pill draggable-task ${task.completed ? 'completed' : ''}"
             data-drag-source="calendar"
             style="border-left-color:${borderColor}"
             data-task-id="${task.id}">
          <button type="button" class="cal-check-btn ${task.completed ? 'checked' : ''}"
                  data-cal-check="${task.id}" aria-label="Aufgabe abhaken">${task.completed ? '✓' : ''}</button>
          <span>${escapeHtml(task.title)}</span>
          ${sub ? `<span class="pill-sub">↳ ${escapeHtml(sub.name)}</span>` : ''}
          ${hasTime ? `<span class="time-chip">⏱ ${minutesToTimeStr(task.startMinutes)}</span>` : ''}
          <span class="drag-grip drag-grip-compact" data-drag-grip="${task.id}" title="Ziehen">⋮⋮</span>
        </div>
      `;
    }).join('');

    els.calDayTasksStrip.innerHTML = `
      ${headerHtml}
      <div class="day-strip-body">
        <div class="day-strip-list">${pillsHtml}</div>
      </div>
    `;
  }

  function renderCalTimeline() {
    const mode = state.ui.calMode || 'week';
    const selDate = state.ui.selectedCalDate;
    const today = getLocalDateStr();
    const startBaseMins = TIMELINE_START_HOUR * 60;
    const totalHours = TIMELINE_END_HOUR - TIMELINE_START_HOUR;

    if (mode === 'week') {
      const mondayStr = getMondayStr(selDate);
      const weekDates = Array.from({ length: 7 }, (_, i) => addDays(mondayStr, i));

      els.calWeekDaysHeader.classList.remove('hidden');
      els.calWeekDaysHeader.innerHTML =
        `<div class="week-time-corner">Zeit</div>` +
        weekDates.map((dStr, idx) => {
          const dObj = parseLocalDate(dStr);
          const isToday = dStr === today;
          const isSel = dStr === selDate;
          return `
            <button type="button" class="week-day-head-btn ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}"
                    data-week-jump="${dStr}" title="${formatFullDateDE(dStr)}">
              <span class="week-day-name">${DAY_NAMES_SHORT[idx]}</span>
              <span class="week-day-num">${dObj.getDate()}</span>
            </button>
          `;
        }).join('');

      const totalHeight = totalHours * WEEK_HOUR_HEIGHT_PX;
      const pxPerMin = WEEK_HOUR_HEIGHT_PX / 60;

      let hoursColHtml = `<div class="week-hours-col" style="height:${totalHeight}px">`;
      for (let h = TIMELINE_START_HOUR; h < TIMELINE_END_HOUR; h++) {
        const top = (h - TIMELINE_START_HOUR) * WEEK_HOUR_HEIGHT_PX;
        hoursColHtml += `<div class="week-hour-label" style="top:${top}px">${String(h).padStart(2, '0')}:00</div>`;
      }
      hoursColHtml += `</div>`;

      const colsHtml = weekDates.map((dStr) => {
        const isToday = dStr === today;
        const dayTasks = state.tasks.filter(
          (t) => t.scheduledDate === dStr && t.startMinutes !== null
        );
        const laidOut = computeDayBlockLayout(dayTasks);

        let hourLines = '';
        for (let h = TIMELINE_START_HOUR; h < TIMELINE_END_HOUR; h++) {
          const top = (h - TIMELINE_START_HOUR) * WEEK_HOUR_HEIGHT_PX;
          hourLines += `<div class="week-hour-cell" style="position:absolute;left:0;right:0;top:${top}px;height:${WEEK_HOUR_HEIGHT_PX}px;"></div>`;
        }

        let nowLine = '';
        if (isToday) {
          const now = new Date();
          const nowMins = now.getHours() * 60 + now.getMinutes();
          if (nowMins >= startBaseMins && nowMins <= TIMELINE_END_HOUR * 60) {
            const nowTop = (nowMins - startBaseMins) * pxPerMin;
            nowLine = `<div class="now-line is-week-now" style="top:${nowTop}px"></div>`;
          }
        }

        const blocksHtml = laidOut.map(({ task, col, totalCols }) => {
          const list = getListById(task.listId);
          const color = getSublistColor(list, task.sublistId);
          const dur = task.duration || 30;
          const top = Math.max(0, (task.startMinutes - startBaseMins) * pxPerMin);
          const height = Math.max(22, dur * pxPerMin - 2);
          const leftPct = (col / totalCols) * 100;
          const widthPct = (1 / totalCols) * 100;

          return `
            <div class="timebox-block is-week-block ${height <= 36 ? 'is-compact-block' : ''} draggable-task ${task.completed ? 'completed' : ''}"
                 data-drag-source="calendar"
                 data-task-id="${task.id}"
                 style="top:${top}px; height:${height}px; left:calc(${leftPct}% + 1px); width:calc(${widthPct}% - 2px); border-left-color:${color};">
              <div class="resize-handle-top" data-resize-top="${task.id}" title="Startzeit anpassen">
                <div class="resize-pill"></div>
              </div>
              <div class="tb-week-row">
                <div class="tb-title">${escapeHtml(task.title)}</div>
              </div>
              ${height >= 34 && totalCols === 1 ? `<div class="tb-time">${minutesToTimeStr(task.startMinutes)}</div>` : ''}
              <div class="resize-handle-bottom" data-resize-bottom="${task.id}" title="Dauer anpassen">
                <div class="resize-pill"></div>
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="week-day-col ${isToday ? 'is-today' : ''}" data-week-date="${dStr}" style="height:${totalHeight}px">
            ${hourLines}
            <div class="week-drop-highlight hidden"></div>
            ${nowLine}
            ${blocksHtml}
          </div>
        `;
      }).join('');

      els.calTimeline.innerHTML = `<div class="week-timeline-grid">${hoursColHtml}${colsHtml}</div>`;
      return;
    }

    // TAG-ANSICHT (Day View mit verstellbaren Kacheln)
    els.calWeekDaysHeader.classList.add('hidden');

    let slotsHtml = '';
    for (let h = TIMELINE_START_HOUR; h <= TIMELINE_END_HOUR; h++) {
      for (let m = 0; m < 60; m += SLOT_MINUTES) {
        if (h === TIMELINE_END_HOUR && m > 0) break;
        const mins = h * 60 + m;
        const isHalf = m === 30;
        slotsHtml += `
          <div class="timeline-slot ${isHalf ? 'is-half' : ''}" data-slot-minutes="${mins}">
            ${!isHalf ? `<span class="timeline-hour-label">${String(h).padStart(2, '0')}:00</span>` : ''}
          </div>
        `;
      }
    }

    const scheduled = state.tasks.filter(
      (t) => t.scheduledDate === selDate && t.startMinutes !== null
    );
    const laidOut = computeDayBlockLayout(scheduled);
    const pxPerMin = SLOT_HEIGHT_PX / SLOT_MINUTES;

    const blocksHtml = laidOut.map(({ task, col, totalCols }) => {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const color = getSublistColor(list, task.sublistId);
      const dur = task.duration || 30;
      const top = Math.max(0, (task.startMinutes - startBaseMins) * pxPerMin);
      const height = Math.max(30, dur * pxPerMin - 2);
      const timeRange = `${minutesToTimeStr(task.startMinutes)}–${minutesToTimeStr(task.startMinutes + dur)}`;
      const leftPct = (col / totalCols) * 100;
      const widthPct = (1 / totalCols) * 100;

      return `
        <div class="timebox-block ${height <= 36 ? 'is-compact-block' : ''} draggable-task ${task.completed ? 'completed' : ''}"
             data-drag-source="calendar"
             data-task-id="${task.id}"
             style="top:${top}px; height:${height}px; left:calc(${leftPct}% + 2px); width:calc(${widthPct}% - 4px); border-left-color:${color};">
          <div class="resize-handle-top" data-resize-top="${task.id}" title="Oben ziehen: Startzeit & Dauer anpassen">
            <div class="resize-pill"></div>
          </div>
          <div class="tb-row">
            <span class="tb-title">${escapeHtml(task.title)}</span>
            <span class="tb-time">${timeRange}</span>
          </div>
          ${sub && height >= 46 ? `<div class="tb-sub">↳ ${escapeHtml(sub.name)}</div>` : ''}
          <div class="resize-handle-bottom" data-resize-bottom="${task.id}" title="Unten ziehen: Dauer anpassen">
            <div class="resize-pill"></div>
          </div>
        </div>
      `;
    }).join('');

    let nowLineHtml = '';
    if (selDate === today) {
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      if (nowMins >= startBaseMins && nowMins <= TIMELINE_END_HOUR * 60) {
        const nowTop = 8 + (nowMins - startBaseMins) * pxPerMin;
        nowLineHtml = `<div class="now-line" style="top:${nowTop}px"></div>`;
      }
    }

    els.calTimeline.innerHTML = `
      <div class="day-timeline-grid">
        ${slotsHtml}
        ${nowLineHtml}
        <div class="timeline-blocks-layer"><div id="dayDropHighlight" class="day-drop-highlight hidden"></div>${blocksHtml}</div>
      </div>
    `;
  }

  function scrollTimelineToDefault() {
    const now = new Date();
    const targetHour = Math.max(TIMELINE_START_HOUR, Math.min(now.getHours() - 1, 18));
    const pxPerHour = state.ui.calMode === 'week' ? WEEK_HOUR_HEIGHT_PX : SLOT_HEIGHT_PX * 2;
    const offset = Math.max(0, (targetHour - TIMELINE_START_HOUR) * pxPerHour);
    els.calDayScroll.scrollTop = offset;
  }

  function renderBottomSheet() {
    const sf = state.ui.calSheetFilter;
    const today = getLocalDateStr();
    const activeMainId = (sf.type === 'main' || sf.type === 'sub') ? sf.listId : null;

    const pills = [
      { type: 'myday', listId: null, label: '☀️ Mein Tag' },
      { type: 'planned', listId: null, label: '📅 Geplant' },
      { type: 'all', listId: null, label: '📋 Alle' }
    ];
    state.lists.forEach((l) => {
      pills.push({ type: 'main', listId: l.id, label: l.name, color: l.color });
    });

    els.sheetFilterBar.innerHTML = pills.map((p) => {
      const active = p.type === 'main' ? activeMainId === p.listId : sf.type === p.type;
      return `
        <button type="button" class="sheet-filter-pill ${active ? 'active' : ''}"
                data-sheet-filter="${p.type}|${p.listId || ''}">
          ${p.color ? `<span class="origin-dot" style="background:${p.color}"></span>` : ''}
          ${escapeHtml(p.label)}
        </button>
      `;
    }).join('');

    const activeMainList = activeMainId ? getListById(activeMainId) : null;
    if (activeMainList && activeMainList.sublists && activeMainList.sublists.length > 0) {
      els.sheetSubfilterBar.classList.remove('hidden');
      els.sheetSubfilterBar.innerHTML =
        `<button type="button" class="sheet-subfilter-pill ${sf.type === 'main' ? 'active' : ''}"
                 data-sheet-sub="${activeMainList.id}|">Alle</button>` +
        activeMainList.sublists.map((sub) => {
          const subColor = getSublistColor(activeMainList, sub.id);
          return `
            <button type="button" class="sheet-subfilter-pill ${sf.type === 'sub' && sf.sublistId === sub.id ? 'active' : ''}"
                    data-sheet-sub="${activeMainList.id}|${sub.id}"><span class="origin-dot" style="background:${subColor}"></span> ${escapeHtml(sub.name)}</button>
          `;
        }).join('');
    } else {
      els.sheetSubfilterBar.classList.add('hidden');
    }

    const tasks = getTasksForFilter(
      { type: sf.type, listId: sf.listId, sublistId: sf.sublistId || null },
      false
    );
    els.sheetTaskCount.textContent = tasks.length;

    if (!tasks.length) {
      els.sheetTasksList.innerHTML = `<div class="day-strip-empty" style="padding:12px 4px;">Keine offenen Aufgaben in dieser Ansicht.</div>`;
      return;
    }

    function renderSheetTaskItemHtml(task, badgeMode = 'default') {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const accentColor = getSublistColor(list, task.sublistId);
      const badges = [];

      if (badgeMode === 'default') {
        if (sf.type === 'main') {
          if (sub) badges.push(`<span class="sublist-label">↳ ${escapeHtml(sub.name)}</span>`);
        } else if (sf.type !== 'sub' && list) {
          const originText = sub ? `${list.name} › ${sub.name}` : list.name;
          badges.push(`
            <span class="list-origin-label">
              <span class="origin-dot" style="background:${accentColor}"></span>
              ${escapeHtml(originText)}
            </span>
          `);
        }
      }

      if (task.dueDate) {
        const cls = task.dueDate < today ? 'is-overdue' : (task.dueDate === today ? 'is-today' : '');
        badges.push(`<span class="due-chip ${cls}">📅 ${escapeHtml(formatShortDateDE(task.dueDate))}</span>`);
      }

      if (task.scheduledDate && task.startMinutes !== null) {
        badges.push(`<span class="time-chip">⏱ ${minutesToTimeStr(task.startMinutes)}</span>`);
      }

      return `
        <div class="sheet-task-item draggable-task" data-drag-source="sheet" data-task-id="${task.id}" style="border-left-color:${accentColor}">
          <button type="button" class="cal-check-btn is-sheet-check ${task.completed ? 'checked' : ''}"
                  data-cal-check="${task.id}" aria-label="Aufgabe abhaken">${task.completed ? '✓' : ''}</button>
          <div class="task-content">
            <div class="task-title">${escapeHtml(task.title)}</div>
            ${badges.length ? `<div class="task-meta">${badges.join('')}</div>` : ''}
          </div>
          <span class="drag-grip" data-drag-grip="${task.id}" title="In Kalender ziehen">⋮⋮</span>
        </div>
      `;
    }

    const collapsedMap = state.ui.collapsedSublists || {};

    if (sf.type === 'main' && activeMainList) {
      const sublists = Array.isArray(activeMainList.sublists) ? activeMainList.sublists : [];
      const validSubIds = new Set(sublists.map((s) => s.id));
      const directTasks = tasks.filter((t) => !t.sublistId || !validSubIds.has(t.sublistId));

      let html = directTasks.map((t) => renderSheetTaskItemHtml(t, 'default')).join('');

      sublists.forEach((sub) => {
        const subTasks = tasks.filter((t) => t.sublistId === sub.id);
        if (!subTasks.length) return;
        const key = `cal|main|${activeMainList.id}|${sub.id}`;
        const isCollapsed = Boolean(collapsedMap[key]);
        const subColor = getSublistColor(activeMainList, sub.id);

        html += `
          <div class="sublist-group ${isCollapsed ? 'is-collapsed' : ''}" data-sublist-group="${key}">
            <button type="button" class="sublist-group-header" data-toggle-sublist="${key}" aria-expanded="${String(!isCollapsed)}">
              <span class="sublist-group-chevron" aria-hidden="true">▾</span>
              <span class="origin-dot" style="background:${subColor}"></span>
              <span class="sublist-group-title">${escapeHtml(sub.name)}</span>
              <span class="sublist-group-count">${subTasks.length}</span>
            </button>
            <div class="sublist-group-items">
              ${subTasks.map((t) => renderSheetTaskItemHtml(t, 'hideOrigin')).join('')}
            </div>
          </div>
        `;
      });

      els.sheetTasksList.innerHTML = html;
      return;
    }

    if (sf.type === 'all' || sf.type === 'planned') {
      const validListIds = new Set(state.lists.map((l) => l.id));
      let html = '';

      state.lists.forEach((list) => {
        const listTasks = tasks.filter((t) => t.listId === list.id);
        if (!listTasks.length) return;

        const sublists = Array.isArray(list.sublists) ? list.sublists : [];
        const validSubIds = new Set(sublists.map((s) => s.id));
        const directTasks = listTasks.filter((t) => !t.sublistId || !validSubIds.has(t.sublistId));
        const mainKey = `cal|${sf.type}|main|${list.id}`;
        const isMainCollapsed = Boolean(collapsedMap[mainKey]);

        let innerHtml = directTasks.map((t) => renderSheetTaskItemHtml(t, 'hideOrigin')).join('');

        sublists.forEach((sub) => {
          const subTasks = listTasks.filter((t) => t.sublistId === sub.id);
          if (!subTasks.length) return;
          const subKey = `cal|${sf.type}|sub|${list.id}|${sub.id}`;
          const isSubCollapsed = Boolean(collapsedMap[subKey]);
          const subColor = getSublistColor(list, sub.id);

          innerHtml += `
            <div class="sublist-group ${isSubCollapsed ? 'is-collapsed' : ''}" data-sublist-group="${subKey}">
              <button type="button" class="sublist-group-header" data-toggle-sublist="${subKey}" aria-expanded="${String(!isSubCollapsed)}">
                <span class="sublist-group-chevron" aria-hidden="true">▾</span>
                <span class="origin-dot" style="background:${subColor}"></span>
                <span class="sublist-group-title">${escapeHtml(sub.name)}</span>
                <span class="sublist-group-count">${subTasks.length}</span>
              </button>
              <div class="sublist-group-items">
                ${subTasks.map((t) => renderSheetTaskItemHtml(t, 'hideOrigin')).join('')}
              </div>
            </div>
          `;
        });

        html += `
          <div class="sublist-group is-mainlist-group ${isMainCollapsed ? 'is-collapsed' : ''}" data-sublist-group="${mainKey}">
            <button type="button" class="sublist-group-header is-mainlist-header" data-toggle-sublist="${mainKey}" aria-expanded="${String(!isMainCollapsed)}">
              <span class="sublist-group-chevron" aria-hidden="true">▾</span>
              <span class="origin-dot" style="background:${list.color}"></span>
              <span class="sublist-group-title">${escapeHtml(list.name)}</span>
              <span class="sublist-group-count">${listTasks.length}</span>
            </button>
            <div class="sublist-group-items">
              ${innerHtml}
            </div>
          </div>
        `;
      });

      const orphanTasks = tasks.filter((t) => !t.listId || !validListIds.has(t.listId));
      if (orphanTasks.length) {
        html += orphanTasks.map((t) => renderSheetTaskItemHtml(t, 'default')).join('');
      }

      els.sheetTasksList.innerHTML = html;
      return;
    }

    els.sheetTasksList.innerHTML = tasks.map((t) => renderSheetTaskItemHtml(t, 'default')).join('');
  }

  // =========================================================================
  // Touch-Resizable & Collapsible Bottom Sheet
  // =========================================================================

  const SHEET_MIN_HEIGHT = 54;

  function getSheetMaxHeight() {
    const containerH = els.calendarView.clientHeight || window.innerHeight - 54;
    return Math.max(160, Math.floor(containerH * 0.82));
  }

  function applyBottomSheetHeight(animate = true) {
    if (!animate) {
      els.calBottomSheet.classList.add('is-resizing');
    } else {
      els.calBottomSheet.classList.remove('is-resizing');
    }

    const maxH = getSheetMaxHeight();
    if (state.ui.sheetCollapsed) {
      els.calBottomSheet.style.height = `${SHEET_MIN_HEIGHT}px`;
      els.sheetToggleIcon.textContent = '▴';
    } else {
      const clamped = Math.max(110, Math.min(state.ui.sheetHeight || 230, maxH));
      els.calBottomSheet.style.height = `${clamped}px`;
      els.sheetToggleIcon.textContent = '▾';
    }

    if (!animate) {
      void els.calBottomSheet.offsetHeight;
      els.calBottomSheet.classList.remove('is-resizing');
    }
  }

  function initBottomSheetResize() {
    let startY = 0;
    let startHeight = 0;
    let moved = false;
    let activePointerId = null;

    function onStart(clientY, pointerId) {
      isSheetResizing = true;
      moved = false;
      startY = clientY;
      startHeight = els.calBottomSheet.getBoundingClientRect().height;
      activePointerId = pointerId;
      els.calBottomSheet.classList.add('is-resizing');
    }

    function onMove(clientY) {
      if (!isSheetResizing) return;
      const dy = startY - clientY;
      if (Math.abs(dy) > 4) moved = true;
      const maxH = getSheetMaxHeight();
      const nextH = Math.max(SHEET_MIN_HEIGHT, Math.min(maxH, startHeight + dy));
      els.calBottomSheet.style.height = `${Math.round(nextH)}px`;
      els.sheetToggleIcon.textContent = nextH <= SHEET_MIN_HEIGHT + 24 ? '▴' : '▾';
    }

    function onEnd() {
      if (!isSheetResizing) return;
      isSheetResizing = false;
      els.calBottomSheet.classList.remove('is-resizing');

      const finalH = els.calBottomSheet.getBoundingClientRect().height;
      if (!moved) {
        if (state.ui.sheetCollapsed) {
          state.ui.sheetCollapsed = false;
          applyBottomSheetHeight(true);
          saveState();
        }
        return;
      }

      if (finalH <= SHEET_MIN_HEIGHT + 28) {
        state.ui.sheetCollapsed = true;
      } else {
        state.ui.sheetCollapsed = false;
        state.ui.sheetHeight = Math.round(finalH);
      }
      applyBottomSheetHeight(true);
      saveState();
    }

    els.sheetHandleBar.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#sheetToggleBtn') || e.target.closest('#calQuickAddBtn')) return;
      e.preventDefault();
      try { els.sheetHandleBar.setPointerCapture(e.pointerId); } catch (_) {}
      onStart(e.clientY, e.pointerId);
    });

    els.sheetHandleBar.addEventListener('pointermove', (e) => {
      if (!isSheetResizing || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      e.preventDefault();
      onMove(e.clientY);
    });

    els.sheetHandleBar.addEventListener('pointerup', (e) => {
      if (!isSheetResizing) return;
      try { els.sheetHandleBar.releasePointerCapture(e.pointerId); } catch (_) {}
      onEnd();
    });

    els.sheetHandleBar.addEventListener('pointercancel', onEnd);
    els.sheetHandleBar.addEventListener('touchmove', (e) => {
      if (isSheetResizing) e.preventDefault();
    }, { passive: false });

    els.sheetToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.ui.sheetCollapsed = !state.ui.sheetCollapsed;
      if (!state.ui.sheetCollapsed && (!state.ui.sheetHeight || state.ui.sheetHeight < 140)) {
        state.ui.sheetHeight = Math.round(getSheetMaxHeight() * 0.48);
      }
      applyBottomSheetHeight(true);
      saveState();
    });

    window.addEventListener('resize', () => {
      if (state.ui.activeView === 'calendar') applyBottomSheetHeight(false);
    });
  }

  // =========================================================================
  // Resize Engine für Timebox-Kacheln (oben & unten ziehen in Woche & Tag)
  // =========================================================================

  function positionDragGhost(x, y, isTouch) {
    const anchorY = isTouch ? Math.max(58, y + TOUCH_DROP_OFFSET_Y) : Math.max(58, y);
    const clampedX = Math.max(96, Math.min(window.innerWidth - 96, x));
    els.dragGhost.style.left = `${clampedX}px`;
    els.dragGhost.style.top = `${anchorY}px`;
  }

  const resizeState = {
    active: false,
    edge: null, // 'top' | 'bottom'
    taskId: null,
    blockEl: null,
    isTouch: false,
    startY: 0,
    initialStart: 0,
    fixedEnd: 0,
    initialDuration: 0,
    currentStart: 0,
    currentDuration: 0,
    pxPerMin: 1,
    lastSnapped: null
  };

  function startTileResize(edge, taskId, blockEl, clientX, clientY, isTouch = false) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || task.startMinutes === null) return;

    const isWeek = state.ui.calMode === 'week';
    const pxPerMin = isWeek ? (WEEK_HOUR_HEIGHT_PX / 60) : (SLOT_HEIGHT_PX / SLOT_MINUTES);
    const dur = task.duration || 30;

    resizeState.active = true;
    resizeState.edge = edge;
    resizeState.taskId = taskId;
    resizeState.blockEl = blockEl;
    resizeState.isTouch = isTouch;
    resizeState.startY = clientY;
    resizeState.initialStart = task.startMinutes;
    resizeState.fixedEnd = task.startMinutes + dur;
    resizeState.initialDuration = dur;
    resizeState.currentStart = task.startMinutes;
    resizeState.currentDuration = dur;
    resizeState.pxPerMin = pxPerMin;
    resizeState.lastSnapped = edge === 'top' ? task.startMinutes : dur;

    drag.suppressNextClick = true;
    blockEl.classList.add('is-resizing-tile');
    if (navigator.vibrate) navigator.vibrate(12);

    const sStr = minutesToTimeStr(task.startMinutes);
    const eStr = minutesToTimeStr(task.startMinutes + dur);
    els.dragGhost.innerHTML = `
      <div class="drag-ghost-title">${escapeHtml(task.title)}</div>
      <div class="drag-ghost-target" id="dragGhostTarget">${sStr} – ${eStr} (${formatDurationLabel(dur)})</div>
    `;
    positionDragGhost(clientX, clientY, isTouch);
    els.dragGhost.classList.remove('hidden');
  }

  function updateTileResize(clientX, clientY) {
    if (!resizeState.active) return;

    const dy = clientY - resizeState.startY;
    const rawDeltaMins = dy / resizeState.pxPerMin;
    const snappedDelta = Math.round(rawDeltaMins / 15) * 15;
    const startBaseMins = TIMELINE_START_HOUR * 60;
    const endBaseMins = TIMELINE_END_HOUR * 60;

    if (resizeState.edge === 'top') {
      const minStart = startBaseMins;
      const maxStart = resizeState.fixedEnd - 15;
      const nextStart = Math.max(minStart, Math.min(maxStart, resizeState.initialStart + snappedDelta));
      const nextDur = resizeState.fixedEnd - nextStart;

      if (nextStart !== resizeState.lastSnapped) {
        if (navigator.vibrate) navigator.vibrate(6);
        resizeState.lastSnapped = nextStart;
      }

      resizeState.currentStart = nextStart;
      resizeState.currentDuration = nextDur;

      const topPx = (nextStart - startBaseMins) * resizeState.pxPerMin;
      const heightPx = Math.max(22, nextDur * resizeState.pxPerMin - 2);
      resizeState.blockEl.style.top = `${topPx}px`;
      resizeState.blockEl.style.height = `${heightPx}px`;
    } else {
      const maxDur = endBaseMins - resizeState.initialStart;
      const nextDur = Math.max(15, Math.min(maxDur, resizeState.initialDuration + snappedDelta));

      if (nextDur !== resizeState.lastSnapped) {
        if (navigator.vibrate) navigator.vibrate(6);
        resizeState.lastSnapped = nextDur;
      }

      resizeState.currentDuration = nextDur;
      const heightPx = Math.max(22, nextDur * resizeState.pxPerMin - 2);
      resizeState.blockEl.style.height = `${heightPx}px`;
    }

    const sStr = minutesToTimeStr(resizeState.currentStart);
    const eStr = minutesToTimeStr(resizeState.currentStart + resizeState.currentDuration);
    const label = `${sStr} – ${eStr} (${formatDurationLabel(resizeState.currentDuration)})`;

    const timeEl = resizeState.blockEl.querySelector('.tb-time');
    if (timeEl) {
      timeEl.textContent = state.ui.calMode === 'week' ? sStr : `${sStr}–${eStr}`;
    }

    positionDragGhost(clientX, clientY, resizeState.isTouch);
    const targetEl = document.getElementById('dragGhostTarget');
    if (targetEl) targetEl.textContent = label;
  }

  function finishTileResize() {
    if (!resizeState.active) return;

    const task = state.tasks.find((t) => t.id === resizeState.taskId);
    if (task) {
      task.startMinutes = resizeState.currentStart;
      task.duration = resizeState.currentDuration;
      saveState();
      const sStr = minutesToTimeStr(task.startMinutes);
      const eStr = minutesToTimeStr(task.startMinutes + task.duration);
      showToast(`${sStr} – ${eStr} (${formatDurationLabel(task.duration)})`);
    }

    if (resizeState.blockEl) {
      resizeState.blockEl.classList.remove('is-resizing-tile');
    }
    els.dragGhost.classList.add('hidden');
    resizeState.active = false;
    resizeState.blockEl = null;
    resizeState.taskId = null;

    renderAll();
    setTimeout(() => { drag.suppressNextClick = false; }, 120);
  }

  // =========================================================================
  // Drag & Drop Engine (Monat, Woche, Tag + Ziehen nach unten zum Entfernen)
  // =========================================================================

  const drag = {
    pending: false,
    active: false,
    isTouch: false,
    taskId: null,
    dragSource: 'sheet', // 'calendar' | 'sheet'
    sourceEl: null,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    targetY: 0,
    holdTimer: null,
    monthOpenHoverTimer: null,
    autoScrollRaf: null,
    suppressNextClick: false,
    hoveredMonthCell: null,
    hoveredSlot: null,
    hoveredDayDrop: null,  // { startMinutes }
    hoveredWeekDrop: null, // { dateStr, startMinutes }
    hoveredSheetReorder: null, // { el, taskId, after }
    hoveredBottomSheetRemove: false
  };

  function clearDropHighlights() {
    if (drag.hoveredMonthCell) {
      drag.hoveredMonthCell.classList.remove('is-drop-target');
      drag.hoveredMonthCell = null;
    }
    if (drag.hoveredSlot) {
      drag.hoveredSlot.classList.remove('is-drop-target');
      drag.hoveredSlot = null;
    }
    const dayHighlight = document.getElementById('dayDropHighlight');
    if (dayHighlight) {
      dayHighlight.classList.add('hidden');
      dayHighlight.innerHTML = '';
    }
    drag.hoveredDayDrop = null;

    document.querySelectorAll('.week-drop-highlight').forEach((el) => {
      el.classList.add('hidden');
      el.innerHTML = '';
    });
    drag.hoveredWeekDrop = null;

    if (drag.hoveredSheetReorder) {
      drag.hoveredSheetReorder.el.classList.remove('drop-before', 'drop-after');
      drag.hoveredSheetReorder = null;
    }

    if (drag.hoveredBottomSheetRemove) {
      els.calBottomSheet.classList.remove('is-drop-target');
      els.sheetRemoveDropBanner.classList.add('hidden');
      drag.hoveredBottomSheetRemove = false;
    }

    clearTimeout(drag.monthOpenHoverTimer);
    drag.monthOpenHoverTimer = null;
  }

  function startTaskDrag(taskId, dragSource, x, y) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    drag.pending = false;
    drag.active = true;
    drag.taskId = taskId;
    drag.dragSource = dragSource || 'sheet';
    drag.suppressNextClick = true;
    if (drag.sourceEl) drag.sourceEl.classList.add('is-dragging-source');
    if (navigator.vibrate) navigator.vibrate(15);

    els.dragGhost.innerHTML = `
      <div class="drag-ghost-title">${escapeHtml(task.title)}</div>
      <div class="drag-ghost-target" id="dragGhostTarget">Auf Tag oder Uhrzeit ziehen</div>
    `;
    els.dragGhost.classList.remove('hidden');
    updateDragPosition(x, y);
    runAutoScrollLoop();
  }

  function updateDragPosition(x, y) {
    drag.currentX = x;
    drag.currentY = y;
    const targetY = drag.isTouch ? Math.max(8, y + TOUCH_DROP_OFFSET_Y) : y;
    drag.targetY = targetY;

    positionDragGhost(x, y, drag.isTouch);

    const elUnder = document.elementFromPoint(x, targetY);
    const elUnderFinger = drag.isTouch ? document.elementFromPoint(x, y) : elUnder;
    const targetLabelEl = document.getElementById('dragGhostTarget');

    const monthCell = elUnder ? elUnder.closest('.month-day-cell[data-month-date]') : null;
    const dayGridEl = elUnder ? elUnder.closest('.day-timeline-grid') : null;
    const slotEl = elUnder ? elUnder.closest('.timeline-slot[data-slot-minutes]') : null;
    const weekColEl = elUnder ? elUnder.closest('.week-day-col[data-week-date]') : null;
    const monthToggleEl = elUnder ? elUnder.closest('#calMonthToggleBtn') : null;
    const bottomSheetEl = (elUnder && elUnder.closest('#calBottomSheet')) ||
                          (elUnderFinger && elUnderFinger.closest('#calBottomSheet'));

    if (drag.hoveredMonthCell && drag.hoveredMonthCell !== monthCell) {
      drag.hoveredMonthCell.classList.remove('is-drop-target');
      drag.hoveredMonthCell = null;
    }
    if (drag.hoveredSlot && drag.hoveredSlot !== slotEl) {
      drag.hoveredSlot.classList.remove('is-drop-target');
      drag.hoveredSlot = null;
    }
    const dayHighlight = document.getElementById('dayDropHighlight');
    if (dayHighlight) {
      dayHighlight.classList.add('hidden');
      dayHighlight.innerHTML = '';
    }
    drag.hoveredDayDrop = null;

    document.querySelectorAll('.week-drop-highlight').forEach((el) => {
      el.classList.add('hidden');
      el.innerHTML = '';
    });
    drag.hoveredWeekDrop = null;

    if (drag.hoveredSheetReorder) {
      drag.hoveredSheetReorder.el.classList.remove('drop-before', 'drop-after');
      drag.hoveredSheetReorder = null;
    }

    // 0. Umsortieren innerhalb der Kalender-Aufgabenliste (Sheet) mit Lücken-Toleranz
    if (drag.dragSource === 'sheet' && els.sheetTasksList) {
      const listRect = els.sheetTasksList.getBoundingClientRect();
      const probeSheetY = (targetY >= listRect.top - 10 && targetY <= listRect.bottom + 10) ? targetY : y;
      const inSheetList = probeSheetY >= listRect.top - 10 && probeSheetY <= listRect.bottom + 10 &&
                          x >= listRect.left - 12 && x <= listRect.right + 12;
      if (inSheetList) {
        const match = findReorderTarget(
          els.sheetTasksList,
          '.sheet-task-item[data-task-id]',
          drag.taskId,
          probeSheetY,
          26
        );
        if (match) {
          match.el.classList.add(match.after ? 'drop-after' : 'drop-before');
          drag.hoveredSheetReorder = {
            el: match.el,
            taskId: match.taskId,
            after: match.after
          };
          if (targetLabelEl) targetLabelEl.textContent = '↕ Reihenfolge ändern';
          return;
        }
      }
    }

    // 1. Ziehen aus dem Kalender nach unten in den Aufgabenbereich (#calBottomSheet) -> ohne Dialog entfernen!
    if (bottomSheetEl && drag.dragSource === 'calendar') {
      if (!drag.hoveredBottomSheetRemove) {
        drag.hoveredBottomSheetRemove = true;
        els.calBottomSheet.classList.add('is-drop-target');
        els.sheetRemoveDropBanner.classList.remove('hidden');
      }
      if (targetLabelEl) {
        targetLabelEl.textContent = '→ Aus Kalender entfernen (in Aufgaben legen)';
      }
      return;
    } else if (drag.hoveredBottomSheetRemove) {
      drag.hoveredBottomSheetRemove = false;
      els.calBottomSheet.classList.remove('is-drop-target');
      els.sheetRemoveDropBanner.classList.add('hidden');
    }

    // 2. Schweben über Monat-Button öffnet Monatsansicht
    if (monthToggleEl && !state.ui.calMonthOpen) {
      if (!drag.monthOpenHoverTimer) {
        drag.monthOpenHoverTimer = setTimeout(() => {
          state.ui.calMonthOpen = true;
          renderCalendar();
        }, 280);
      }
      if (targetLabelEl) targetLabelEl.textContent = 'Monatsansicht wird geöffnet…';
      return;
    } else {
      clearTimeout(drag.monthOpenHoverTimer);
      drag.monthOpenHoverTimer = null;
    }

    // 3. Monatstag als Ziel
    if (monthCell) {
      monthCell.classList.add('is-drop-target');
      drag.hoveredMonthCell = monthCell;
      const dStr = monthCell.getAttribute('data-month-date');
      if (targetLabelEl) {
        targetLabelEl.textContent = `→ ${formatShortDateDE(dStr)} (Mein Tag & Kalender)`;
      }
      return;
    }

    // 4. Wochenansicht-Spalte als Ziel (15-Minuten-Raster, oberhalb der Fingerspitze)
    if (weekColEl) {
      const rect = weekColEl.getBoundingClientRect();
      const relY = Math.max(0, Math.min(rect.height - 8, targetY - rect.top));
      const pxPerMin = WEEK_HOUR_HEIGHT_PX / 60;
      const task = state.tasks.find((t) => t.id === drag.taskId);
      const dur = task ? (task.duration || 30) : 30;
      const rawMins = TIMELINE_START_HOUR * 60 + relY / pxPerMin;
      const maxStart = TIMELINE_END_HOUR * 60 - dur;
      const snappedMins = Math.max(TIMELINE_START_HOUR * 60, Math.min(maxStart, Math.round(rawMins / 15) * 15));
      const dateStr = weekColEl.getAttribute('data-week-date');

      drag.hoveredWeekDrop = { dateStr, startMinutes: snappedMins };
      const highlight = weekColEl.querySelector('.week-drop-highlight');
      if (highlight) {
        highlight.style.top = `${(snappedMins - TIMELINE_START_HOUR * 60) * pxPerMin}px`;
        highlight.style.height = `${Math.max(20, dur * pxPerMin - 2)}px`;
        highlight.innerHTML = `<span class="drop-preview-time">${minutesToTimeStr(snappedMins)}</span>`;
        highlight.classList.remove('hidden');
      }
      if (targetLabelEl) {
        targetLabelEl.textContent = `→ ${formatShortDateDE(dateStr)}, ${minutesToTimeStr(snappedMins)} Uhr`;
      }
      return;
    }

    // 5. Tagesansicht-Stundenplan als Ziel (15-Minuten-Raster + klare Vorschau-Kachel oberhalb des Fingers)
    if (dayGridEl || slotEl) {
      if (slotEl) {
        slotEl.classList.add('is-drop-target');
        drag.hoveredSlot = slotEl;
      }
      const grid = dayGridEl || slotEl.closest('.day-timeline-grid');
      const task = state.tasks.find((t) => t.id === drag.taskId);
      const dur = task ? (task.duration || 30) : 30;
      const pxPerMin = SLOT_HEIGHT_PX / SLOT_MINUTES;
      let snappedMins = slotEl ? Number(slotEl.getAttribute('data-slot-minutes')) : TIMELINE_START_HOUR * 60;

      if (grid) {
        const rect = grid.getBoundingClientRect();
        const relY = Math.max(0, targetY - rect.top - 8);
        const rawMins = TIMELINE_START_HOUR * 60 + relY / pxPerMin;
        const maxStart = TIMELINE_END_HOUR * 60 - dur;
        snappedMins = Math.max(TIMELINE_START_HOUR * 60, Math.min(maxStart, Math.round(rawMins / 15) * 15));
      }

      drag.hoveredDayDrop = { startMinutes: snappedMins };
      if (dayHighlight) {
        dayHighlight.style.top = `${(snappedMins - TIMELINE_START_HOUR * 60) * pxPerMin}px`;
        dayHighlight.style.height = `${Math.max(28, dur * pxPerMin - 2)}px`;
        dayHighlight.innerHTML = `<span class="drop-preview-time">${minutesToTimeStr(snappedMins)}–${minutesToTimeStr(snappedMins + dur)}</span>`;
        dayHighlight.classList.remove('hidden');
      }
      if (targetLabelEl) {
        targetLabelEl.textContent = `→ ${minutesToTimeStr(snappedMins)} Uhr einplanen`;
      }
      return;
    }

    if (targetLabelEl) {
      targetLabelEl.textContent = drag.dragSource === 'calendar'
        ? 'Auf Tag/Uhrzeit ziehen oder nach unten zum Entfernen'
        : 'Auf Monatstag, Wochentag oder Uhrzeit ziehen';
    }
  }

  function runAutoScrollLoop() {
    if (!drag.active) return;
    const rect = els.calDayScroll.getBoundingClientRect();
    const edge = 52;
    const probeY = drag.targetY || drag.currentY;
    if (probeY > rect.top && probeY < rect.top + edge) {
      els.calDayScroll.scrollTop -= 8;
    } else if (probeY < rect.bottom && probeY > rect.bottom - edge) {
      els.calDayScroll.scrollTop += 8;
    }
    drag.autoScrollRaf = requestAnimationFrame(runAutoScrollLoop);
  }

  function finishTaskDrag() {
    clearTimeout(drag.holdTimer);
    drag.holdTimer = null;
    cancelAnimationFrame(drag.autoScrollRaf);

    if (drag.sourceEl) {
      drag.sourceEl.classList.remove('is-dragging-source');
      drag.sourceEl = null;
    }

    if (drag.active && drag.taskId) {
      const task = state.tasks.find((t) => t.id === drag.taskId);
      if (task) {
        if (drag.hoveredSheetReorder && drag.dragSource === 'sheet') {
          if (reorderTask(drag.taskId, drag.hoveredSheetReorder.taskId, drag.hoveredSheetReorder.after, state.ui.calSheetFilter.type)) {
            saveState();
            renderAll();
          }
        } else if (drag.hoveredBottomSheetRemove && drag.dragSource === 'calendar') {
          // Direkt ohne Dialog aus dem Kalender herausnehmen!
          const selDate = state.ui.selectedCalDate;
          task.scheduledDate = null;
          task.startMinutes = null;
          task.dueDate = null;
          if (task.manualMyDayDate === selDate) {
            task.manualMyDayDate = null;
          }
          saveState();
          renderAll();
          showToast(`„${task.title}“ aus Kalender entfernt`);
        } else if (drag.hoveredMonthCell) {
          const targetDate = drag.hoveredMonthCell.getAttribute('data-month-date');
          task.dueDate = targetDate;
          if (task.scheduledDate && task.scheduledDate !== targetDate) {
            task.scheduledDate = targetDate;
          }
          saveState();
          renderAll();
          showToast(`„${task.title}“ auf ${formatShortDateDE(targetDate)} geplant`);
        } else if (drag.hoveredWeekDrop) {
          const { dateStr, startMinutes } = drag.hoveredWeekDrop;
          task.scheduledDate = dateStr;
          task.startMinutes = startMinutes;
          task.dueDate = dateStr;
          saveState();
          renderAll();
          showToast(`„${task.title}“ am ${formatShortDateDE(dateStr)} um ${minutesToTimeStr(startMinutes)} Uhr eingeplant`);
        } else if (drag.hoveredDayDrop) {
          const slotMins = drag.hoveredDayDrop.startMinutes;
          task.scheduledDate = state.ui.selectedCalDate;
          task.startMinutes = slotMins;
          task.dueDate = state.ui.selectedCalDate;
          saveState();
          renderAll();
          showToast(`„${task.title}“ um ${minutesToTimeStr(slotMins)} Uhr eingeplant`);
        }
      }
    }

    clearDropHighlights();
    els.dragGhost.classList.add('hidden');
    drag.pending = false;
    drag.active = false;
    drag.taskId = null;

    setTimeout(() => {
      drag.suppressNextClick = false;
    }, 120);
  }

  function initDragAndDrop() {
    let pendingResize = null;

    function clearPendingResize() {
      if (pendingResize) {
        clearTimeout(pendingResize.longPressTimer);
        pendingResize = null;
      }
    }

    els.calendarView.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('[data-cal-check]') || e.target.closest('[data-toggle-day-strip]') || e.target.closest('[data-toggle-sublist]')) return;

      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      clearPendingResize();

      // 1. Prüfe Resize-Handles oben/unten:
      //    - Sofortiges vertikales Ziehen -> Dauer/Startzeit anpassen (Resize)
      //    - Langes Gedrückthalten (~420 ms) -> Kachel verschieben (Drag & Drop), ideal für kleine Kacheln!
      const resizeTop = e.target.closest('[data-resize-top]');
      const resizeBottom = !resizeTop ? e.target.closest('[data-resize-bottom]') : null;
      const resizeEl = resizeTop || resizeBottom;
      if (resizeEl) {
        e.preventDefault();
        e.stopPropagation();
        const edge = resizeTop ? 'top' : 'bottom';
        const taskId = resizeEl.getAttribute(resizeTop ? 'data-resize-top' : 'data-resize-bottom');
        const blockEl = resizeEl.closest('.timebox-block');
        const sx = e.clientX;
        const sy = e.clientY;

        pendingResize = {
          edge,
          taskId,
          blockEl,
          startX: sx,
          startY: sy,
          isTouch,
          longPressTimer: setTimeout(() => {
            if (!pendingResize || pendingResize.taskId !== taskId) return;
            const pr = pendingResize;
            pendingResize = null;
            drag.isTouch = pr.isTouch;
            drag.startX = pr.startX;
            drag.startY = pr.startY;
            drag.taskId = pr.taskId;
            drag.dragSource = 'calendar';
            drag.sourceEl = pr.blockEl;
            if (navigator.vibrate) navigator.vibrate(24);
            startTaskDrag(pr.taskId, 'calendar', pr.startX, pr.startY);
          }, 420)
        };
        return;
      }

      // 2. Prüfe Task-Drag (Griff oder gesamte Aufgabenkarte / Kalender-Kachel)
      const grip = e.target.closest('[data-drag-grip]');
      const draggable = e.target.closest('.draggable-task[data-task-id]');
      if (!draggable) return;

      const taskId = draggable.getAttribute('data-task-id');
      const dragSource = draggable.getAttribute('data-drag-source') || 'sheet';
      const isCalendarTile = draggable.classList.contains('timebox-block');
      drag.isTouch = isTouch;
      drag.startX = e.clientX;
      drag.startY = e.clientY;
      drag.taskId = taskId;
      drag.dragSource = dragSource;
      drag.sourceEl = draggable;
      clearTimeout(drag.holdTimer);

      if (grip || e.pointerType === 'mouse') {
        if (grip) e.preventDefault();
        drag.pending = true;
      } else {
        drag.pending = false;
        const holdMs = isCalendarTile ? 260 : 160;
        drag.holdTimer = setTimeout(() => {
          startTaskDrag(taskId, dragSource, drag.startX, drag.startY);
        }, holdMs);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (resizeState.active) {
        e.preventDefault();
        updateTileResize(e.clientX, e.clientY);
        return;
      }

      if (drag.active) {
        e.preventDefault();
        updateDragPosition(e.clientX, e.clientY);
        return;
      }

      if (pendingResize) {
        const dx = Math.abs(e.clientX - pendingResize.startX);
        const dy = Math.abs(e.clientY - pendingResize.startY);
        const threshold = pendingResize.isTouch ? 8 : 4;
        if (dy >= threshold && dy >= dx) {
          const pr = pendingResize;
          clearPendingResize();
          startTileResize(pr.edge, pr.taskId, pr.blockEl, e.clientX, e.clientY, pr.isTouch);
          updateTileResize(e.clientX, e.clientY);
        } else if (dx > 14 && dx > dy * 1.4) {
          // Horizontales Wegziehen von einer kleinen Kachel startet direkt Drag & Drop
          const pr = pendingResize;
          clearPendingResize();
          drag.isTouch = pr.isTouch;
          drag.startX = pr.startX;
          drag.startY = pr.startY;
          drag.taskId = pr.taskId;
          drag.dragSource = 'calendar';
          drag.sourceEl = pr.blockEl;
          startTaskDrag(pr.taskId, 'calendar', e.clientX, e.clientY);
        }
        return;
      }

      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (drag.pending && dist > 5) {
        startTaskDrag(drag.taskId, drag.dragSource, e.clientX, e.clientY);
      } else if (drag.holdTimer && dist > 12) {
        clearTimeout(drag.holdTimer);
        drag.holdTimer = null;
      }
    });

    window.addEventListener('pointerup', () => {
      if (pendingResize) {
        // Kurzes Antippen auf schmaler Kachel öffnet weiterhin den Bearbeiten-Dialog
        const pr = pendingResize;
        clearPendingResize();
        if (pr.taskId && !drag.suppressNextClick) {
          openTaskModal(pr.taskId);
        }
        return;
      }
      if (resizeState.active) finishTileResize();
      if (drag.active || drag.pending || drag.holdTimer) finishTaskDrag();
    });

    window.addEventListener('pointercancel', () => {
      clearPendingResize();
      if (resizeState.active) finishTileResize();
      if (drag.active || drag.pending || drag.holdTimer) finishTaskDrag();
    });

    window.addEventListener('touchmove', (e) => {
      if (drag.active || resizeState.active || pendingResize) e.preventDefault();
    }, { passive: false });
  }

  // =========================================================================
  // Pomodoro Timer Engine
  // =========================================================================

  const POMO_RING_CIRCUMFERENCE = 2 * Math.PI * 96; // ~603.19
  const pomoRuntime = {
    running: false,
    remainingSec: (state.ui.pomo.focusMins || 25) * 60,
    totalSec: (state.ui.pomo.focusMins || 25) * 60,
    endTimestamp: null,
    intervalId: null
  };

  function getPomoModeDurationSec(mode) {
    const p = state.ui.pomo;
    if (mode === 'short') return (Math.max(1, Number(p.shortMins) || 5)) * 60;
    if (mode === 'long') return (Math.max(1, Number(p.longMins) || 15)) * 60;
    return (Math.max(1, Number(p.focusMins) || 25)) * 60;
  }

  function formatCountdown(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function playPomoChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.16;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      });
    } catch (_) {}
  }

  function setPomoMode(mode, autoReset = true) {
    state.ui.pomo.mode = mode;
    saveState();
    if (autoReset) {
      pausePomoTimer();
      const dur = getPomoModeDurationSec(mode);
      pomoRuntime.totalSec = dur;
      pomoRuntime.remainingSec = dur;
    }
    renderPomodoroView();
  }

  function startPomoTimer() {
    if (pomoRuntime.running) return;
    pomoRuntime.running = true;
    pomoRuntime.endTimestamp = Date.now() + pomoRuntime.remainingSec * 1000;
    pomoRuntime.intervalId = setInterval(tickPomoTimer, 250);
    renderPomodoroView();
  }

  function pausePomoTimer() {
    if (pomoRuntime.running && pomoRuntime.endTimestamp) {
      pomoRuntime.remainingSec = Math.max(0, Math.ceil((pomoRuntime.endTimestamp - Date.now()) / 1000));
    }
    pomoRuntime.running = false;
    pomoRuntime.endTimestamp = null;
    clearInterval(pomoRuntime.intervalId);
    pomoRuntime.intervalId = null;
    renderPomodoroView();
  }

  function resetPomoTimer() {
    pausePomoTimer();
    const dur = getPomoModeDurationSec(state.ui.pomo.mode);
    pomoRuntime.totalSec = dur;
    pomoRuntime.remainingSec = dur;
    renderPomodoroView();
  }

  function handlePomoPhaseComplete(skipped = false) {
    pausePomoTimer();
    const today = getLocalDateStr();
    if (state.ui.pomo.completedTodayDate !== today) {
      state.ui.pomo.completedTodayDate = today;
      state.ui.pomo.completedRoundsToday = 0;
    }

    if (!skipped) {
      playPomoChime();
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    }

    const curMode = state.ui.pomo.mode;
    if (curMode === 'focus') {
      if (!skipped) {
        state.ui.pomo.completedRoundsToday += 1;
        saveState();
      }
      const nextMode = (state.ui.pomo.completedRoundsToday > 0 && state.ui.pomo.completedRoundsToday % 4 === 0)
        ? 'long'
        : 'short';
      showToast(skipped ? 'Wechsel zur Pause' : '🍅 Fokus-Runde geschafft! Zeit für eine Pause.');
      setPomoMode(nextMode, true);
    } else {
      showToast(skipped ? 'Wechsel zur Fokuszeit' : 'Pause beendet — bereit für die nächste Fokus-Runde!');
      setPomoMode('focus', true);
    }
  }

  function tickPomoTimer() {
    if (!pomoRuntime.running || !pomoRuntime.endTimestamp) return;
    const leftSec = Math.ceil((pomoRuntime.endTimestamp - Date.now()) / 1000);
    if (leftSec <= 0) {
      pomoRuntime.remainingSec = 0;
      handlePomoPhaseComplete(false);
      return;
    }
    pomoRuntime.remainingSec = leftSec;
    updatePomoClockUI();
  }

  function updatePomoClockUI() {
    const timeStr = formatCountdown(pomoRuntime.remainingSec);
    els.pomoTimeDisplay.textContent = timeStr;
    els.pomoTabBadge.textContent = timeStr;
    els.pomoTabBadge.classList.toggle('hidden', !pomoRuntime.running);

    const ratio = pomoRuntime.totalSec > 0
      ? Math.max(0, Math.min(1, pomoRuntime.remainingSec / pomoRuntime.totalSec))
      : 1;
    const offset = POMO_RING_CIRCUMFERENCE * (1 - ratio);
    els.pomoRingProgress.style.strokeDashoffset = String(offset);
  }

  const pomoPicker = {
    open: false,
    filter: { type: 'all', listId: null, sublistId: null }
  };

  function setPomoPickerOpen(open) {
    pomoPicker.open = Boolean(open);
    els.pomoTaskPickerPanel.classList.toggle('hidden', !pomoPicker.open);
    els.pomoTaskPickerBtn.classList.toggle('open', pomoPicker.open);
    els.pomoTaskPickerBtn.setAttribute('aria-expanded', String(pomoPicker.open));
    if (pomoPicker.open) {
      renderPomoTaskPicker();
    }
  }

  function renderPomoTaskPicker() {
    const p = state.ui.pomo;
    const pf = pomoPicker.filter;
    const activeMainId = (pf.type === 'main' || pf.type === 'sub') ? pf.listId : null;

    // 1. Hauptlisten-Filter
    const filterPills = [
      { type: 'all', listId: null, label: 'Alle' },
      { type: 'myday', listId: null, label: '☀️ Mein Tag' }
    ];
    state.lists.forEach((l) => {
      filterPills.push({ type: 'main', listId: l.id, label: l.name, color: l.color });
    });

    els.pomoPickerFilterBar.innerHTML = filterPills.map((item) => {
      const isActive = item.type === 'main' ? activeMainId === item.listId : pf.type === item.type;
      return `
        <button type="button" class="pomo-filter-pill ${isActive ? 'active' : ''}"
                data-pomo-filter="${item.type}|${item.listId || ''}">
          ${item.color ? `<span class="origin-dot" style="background:${item.color}"></span>` : ''}
          <span>${escapeHtml(item.label)}</span>
        </button>
      `;
    }).join('');

    // 2. Unterlisten-Filter (wenn eine Hauptliste mit Unterlisten aktiv ist)
    const activeMainList = activeMainId ? getListById(activeMainId) : null;
    if (activeMainList && activeMainList.sublists && activeMainList.sublists.length > 0) {
      els.pomoPickerSubfilterBar.classList.remove('hidden');
      els.pomoPickerSubfilterBar.innerHTML =
        `<button type="button" class="pomo-subfilter-pill ${pf.type === 'main' ? 'active' : ''}"
                 data-pomo-sub="${activeMainList.id}|">Alle</button>` +
        activeMainList.sublists.map((sub) => `
          <button type="button" class="pomo-subfilter-pill ${pf.type === 'sub' && pf.sublistId === sub.id ? 'active' : ''}"
                  data-pomo-sub="${activeMainList.id}|${sub.id}">↳ ${escapeHtml(sub.name)}</button>
        `).join('');
    } else {
      els.pomoPickerSubfilterBar.classList.add('hidden');
    }

    // 3. Offene Aufgaben hierarchisch nach Hauptliste & Unterliste darstellen
    const filteredTasks = getTasksForFilter(
      { type: pf.type, listId: pf.listId, sublistId: pf.sublistId || null },
      false
    );

    let listHtml = '';
    if (p.taskId) {
      listHtml += `
        <button type="button" class="pomo-task-option pomo-task-option-clear" data-pomo-pick="">
          <span>✕ Auswahl aufheben</span>
        </button>
      `;
    }

    if (!filteredTasks.length) {
      listHtml += `<div class="pomo-picker-empty">Keine offenen Aufgaben in dieser Liste.</div>`;
      els.pomoPickerList.innerHTML = listHtml;
      return;
    }

    function renderOptionRow(task, indented) {
      const isSelected = p.taskId === task.id;
      const metaParts = [];
      if (task.dueDate) metaParts.push(formatShortDateDE(task.dueDate));
      if (task.scheduledDate && task.startMinutes !== null) metaParts.push(minutesToTimeStr(task.startMinutes));
      const metaStr = metaParts.join(' · ');

      return `
        <button type="button" class="pomo-task-option ${indented ? 'is-indented' : ''} ${isSelected ? 'selected' : ''}"
                data-pomo-pick="${task.id}">
          <span class="pomo-task-option-title">${escapeHtml(task.title)}</span>
          ${metaStr ? `<span class="pomo-task-option-meta">${escapeHtml(metaStr)}</span>` : ''}
          ${isSelected ? `<span class="pomo-task-option-check" aria-hidden="true">✓</span>` : ''}
        </button>
      `;
    }

    if (pf.type === 'sub') {
      listHtml += filteredTasks.map((t) => renderOptionRow(t, false)).join('');
    } else {
      const listsToRender = pf.type === 'main' && activeMainList
        ? [activeMainList]
        : state.lists;

      const handledIds = new Set();

      listsToRender.forEach((list) => {
        const tasksInList = filteredTasks.filter((t) => t.listId === list.id);
        if (!tasksInList.length) return;

        if (pf.type !== 'main') {
          listHtml += `
            <div class="pomo-group-header">
              <span class="origin-dot" style="background:${list.color}"></span>
              <span>${escapeHtml(list.name)}</span>
            </div>
          `;
        }

        const directTasks = tasksInList.filter((t) => !t.sublistId);
        directTasks.forEach((t) => {
          handledIds.add(t.id);
          listHtml += renderOptionRow(t, false);
        });

        (list.sublists || []).forEach((sub) => {
          const subTasks = tasksInList.filter((t) => t.sublistId === sub.id);
          if (!subTasks.length) return;
          const subColor = getSublistColor(list, sub.id);
          listHtml += `<div class="pomo-subgroup-header"><span class="origin-dot" style="background:${subColor}"></span> ↳ ${escapeHtml(sub.name)}</div>`;
          subTasks.forEach((t) => {
            handledIds.add(t.id);
            listHtml += renderOptionRow(t, true);
          });
        });

        tasksInList.forEach((t) => {
          if (!handledIds.has(t.id)) {
            handledIds.add(t.id);
            listHtml += renderOptionRow(t, false);
          }
        });
      });

      const orphans = filteredTasks.filter((t) => !handledIds.has(t.id));
      if (orphans.length) {
        listHtml += `<div class="pomo-group-header"><span>Sonstige</span></div>`;
        orphans.forEach((t) => { listHtml += renderOptionRow(t, false); });
      }
    }

    els.pomoPickerList.innerHTML = listHtml;
  }

  function renderPomodoroView() {
    const p = state.ui.pomo;
    const today = getLocalDateStr();
    if (p.completedTodayDate !== today) {
      p.completedTodayDate = today;
      p.completedRoundsToday = 0;
    }

    document.querySelectorAll('.pomo-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-pomo-mode') === p.mode);
    });

    const isBreak = p.mode === 'short' || p.mode === 'long';
    els.pomoRingProgress.classList.toggle('is-break', isBreak);
    els.pomoPhaseLabel.textContent =
      p.mode === 'short' ? 'Kurze Pause' : (p.mode === 'long' ? 'Lange Pause' : 'Fokuszeit');
    els.pomoRoundLabel.textContent = `🍅 Heute: ${p.completedRoundsToday} Runde${p.completedRoundsToday === 1 ? '' : 'n'}`;
    els.pomoStartPauseBtn.textContent = pomoRuntime.running ? 'Pause' : 'Start';

    els.pomoFocusMins.value = p.focusMins || 25;
    els.pomoShortMins.value = p.shortMins || 5;
    els.pomoLongMins.value = p.longMins || 15;

    const openTasks = state.tasks.filter((t) => !t.completed);
    const selectedTask = p.taskId ? openTasks.find((t) => t.id === p.taskId) : null;

    if (selectedTask) {
      const list = getListById(selectedTask.listId);
      const sub = getSublistInfo(selectedTask.listId, selectedTask.sublistId);
      const pathText = list ? (sub ? `${list.name} › ${sub.name}` : list.name) : '';
      els.pomoPickerSelected.innerHTML = `
        <span class="pomo-picker-sel-title">${escapeHtml(selectedTask.title)}</span>
        ${pathText ? `
          <span class="pomo-picker-sel-path">
            <span class="origin-dot" style="background:${list.color}"></span>
            <span>${escapeHtml(pathText)}</span>
          </span>
        ` : ''}
      `;
      els.pomoCompleteTaskBtn.classList.remove('hidden');
    } else {
      p.taskId = '';
      els.pomoPickerSelected.innerHTML = `<span class="pomo-picker-placeholder">Aufgabe aus Listen wählen…</span>`;
      els.pomoCompleteTaskBtn.classList.add('hidden');
    }

    if (pomoPicker.open) {
      renderPomoTaskPicker();
    }

    updatePomoClockUI();
  }

  // =========================================================================
  // Modals: Task Details, List/Sublist, Settings
  // =========================================================================

  function openTaskModal(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    els.editTaskId.value = task.id;
    els.editTaskTitle.value = task.title;
    els.editTaskNotes.value = task.notes || '';
    els.editTaskDueDate.value = task.dueDate || '';
    els.editTaskDuration.value = String(task.duration || 30);
    els.editTaskStartTime.value = task.startMinutes !== null ? minutesToTimeStr(task.startMinutes) : '';
    els.clearTimeboxWrap.classList.toggle('hidden', task.startMinutes === null);

    let optionsHtml = '';
    state.lists.forEach((list) => {
      optionsHtml += `<option value="${list.id}|">${escapeHtml(list.name)} (Hauptliste)</option>`;
      (list.sublists || []).forEach((sub) => {
        optionsHtml += `<option value="${list.id}|${sub.id}">&nbsp;&nbsp;↳ ${escapeHtml(list.name)} › ${escapeHtml(sub.name)}</option>`;
      });
    });
    els.editTaskListTarget.innerHTML = optionsHtml;
    els.editTaskListTarget.value = `${task.listId}|${task.sublistId || ''}`;

    syncMyDayCheckboxUI(task);
    els.taskModal.classList.remove('hidden');
  }

  function syncMyDayCheckboxUI(task) {
    const today = getLocalDateStr();
    const isAutoToday = els.editTaskDueDate.value === today;
    els.autoMyDayNote.classList.toggle('hidden', !isAutoToday);
    if (isAutoToday) {
      els.editTaskMyDay.checked = true;
    } else if (task) {
      els.editTaskMyDay.checked = task.manualMyDayDate === today;
    }
  }

  function closeTaskModal() {
    els.taskModal.classList.add('hidden');
  }

  let selectedListColor = LIST_COLORS[0];

  function openListModal({ mode, listId = null, parentId = null }) {
    els.editListId.value = listId || '';
    els.editListParentId.value = parentId || '';

    const isSub = mode === 'add-sub' || mode === 'edit-sub';
    els.listColorGroup.classList.toggle('hidden', isSub);

    if (mode === 'add-main') {
      els.listModalHeading.textContent = 'Neue Hauptliste';
      els.editListName.value = '';
      selectedListColor = LIST_COLORS[state.lists.length % LIST_COLORS.length];
      els.deleteListBtn.classList.add('hidden');
    } else if (mode === 'edit-main') {
      const list = getListById(listId);
      if (!list) return;
      els.listModalHeading.textContent = 'Hauptliste bearbeiten';
      els.editListName.value = list.name;
      selectedListColor = list.color || LIST_COLORS[0];
      els.deleteListBtn.classList.toggle('hidden', state.lists.length <= 1);
    } else if (mode === 'add-sub') {
      const parent = getListById(parentId);
      els.listModalHeading.textContent = `Neue Unterliste (${parent ? parent.name : ''})`;
      els.editListName.value = '';
      els.deleteListBtn.classList.add('hidden');
    } else if (mode === 'edit-sub') {
      const sub = getSublistInfo(parentId, listId);
      if (!sub) return;
      els.listModalHeading.textContent = 'Unterliste bearbeiten';
      els.editListName.value = sub.name;
      els.deleteListBtn.classList.remove('hidden');
    }

    renderColorSwatches();
    els.listModal.classList.remove('hidden');
    setTimeout(() => els.editListName.focus(), 40);
  }

  function renderColorSwatches() {
    els.colorSwatches.innerHTML = LIST_COLORS.map((c) => `
      <button type="button" class="color-swatch ${c === selectedListColor ? 'selected' : ''}"
              style="background:${c}" data-swatch-color="${c}" aria-label="Farbe ${c}"></button>
    `).join('');
  }

  function closeListModal() {
    els.listModal.classList.add('hidden');
  }

  function renderAll() {
    renderTasksView();
    renderCalendar();
    renderPomodoroView();
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================

  function bindEvents() {
    els.tabTasks.addEventListener('click', () => setActiveView('tasks'));
    els.tabCalendar.addEventListener('click', () => setActiveView('calendar'));
    els.tabPomodoro.addEventListener('click', () => setActiveView('pomodoro'));

    els.themeToggleBtn.addEventListener('click', () => {
      state.ui.theme = state.ui.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyTheme();
    });

    // Desktop Sidebar Smart-Listen
    document.querySelectorAll('.smart-lists .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ui.taskFilter = {
          type: btn.getAttribute('data-filter-type'),
          listId: null,
          sublistId: null
        };
        saveState();
        renderTasksView();
      });
    });

    // 3-teiliges System: Ebene 1 (Systemische Listen)
    els.topSystemListsBar.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-top-key]');
      if (!chip) return;
      state.ui.taskFilter = { type: chip.getAttribute('data-top-key'), listId: null, sublistId: null };
      saveState();
      renderTasksView();
    });

    // 3-teiliges System: Ebene 2 (Eigene Hauptlisten)
    els.topCustomListsBar.addEventListener('click', (e) => {
      const addBtn = e.target.closest('[data-top-action="add-main"]');
      if (addBtn) {
        openListModal({ mode: 'add-main' });
        return;
      }

      const chip = e.target.closest('[data-top-key]');
      if (!chip) return;
      const key = chip.getAttribute('data-top-key');
      if (key.startsWith('main:')) {
        state.ui.taskFilter = { type: 'main', listId: key.slice(5), sublistId: null };
        saveState();
        renderTasksView();
      }
    });

    // 3-teiliges System: Ebene 3 (Unterlisten)
    els.topSublistsBar.addEventListener('click', (e) => {
      const addSubBtn = e.target.closest('[data-top-add-sub]');
      if (addSubBtn) {
        openListModal({ mode: 'add-sub', parentId: addSubBtn.getAttribute('data-top-add-sub') });
        return;
      }

      const mainChip = e.target.closest('[data-top-key]');
      if (mainChip) {
        const key = mainChip.getAttribute('data-top-key');
        state.ui.taskFilter = { type: 'main', listId: key.slice(5), sublistId: null };
        saveState();
        renderTasksView();
        return;
      }

      const subChip = e.target.closest('[data-top-sub]');
      if (subChip) {
        const [listId, sublistId] = subChip.getAttribute('data-top-sub').split('|');
        state.ui.taskFilter = { type: 'sub', listId, sublistId };
        saveState();
        renderTasksView();
      }
    });

    els.editActiveListBtn.addEventListener('click', () => {
      const f = state.ui.taskFilter;
      if (f.type === 'main' && f.listId) {
        openListModal({ mode: 'edit-main', listId: f.listId });
      } else if (f.type === 'sub' && f.listId && f.sublistId) {
        openListModal({ mode: 'edit-sub', parentId: f.listId, listId: f.sublistId });
      }
    });

    // Desktop Sidebar Baum
    els.mainListsTree.addEventListener('click', (e) => {
      const addSubBtn = e.target.closest('[data-add-sub]');
      if (addSubBtn) {
        e.stopPropagation();
        openListModal({ mode: 'add-sub', parentId: addSubBtn.getAttribute('data-add-sub') });
        return;
      }

      const editMainBtn = e.target.closest('[data-edit-main]');
      if (editMainBtn) {
        e.stopPropagation();
        openListModal({ mode: 'edit-main', listId: editMainBtn.getAttribute('data-edit-main') });
        return;
      }

      const editSubBtn = e.target.closest('[data-edit-sub]');
      if (editSubBtn) {
        e.stopPropagation();
        const [parentId, subId] = editSubBtn.getAttribute('data-edit-sub').split('|');
        openListModal({ mode: 'edit-sub', parentId, listId: subId });
        return;
      }

      const selectMainBtn = e.target.closest('[data-select-main]');
      if (selectMainBtn) {
        state.ui.taskFilter = { type: 'main', listId: selectMainBtn.getAttribute('data-select-main'), sublistId: null };
        saveState();
        renderTasksView();
        return;
      }

      const selectSubBtn = e.target.closest('[data-select-sub]');
      if (selectSubBtn) {
        const [listId, sublistId] = selectSubBtn.getAttribute('data-select-sub').split('|');
        state.ui.taskFilter = { type: 'sub', listId, sublistId };
        saveState();
        renderTasksView();
      }
    });

    els.addMainListBtn.addEventListener('click', () => openListModal({ mode: 'add-main' }));

    els.showCompletedToggle.addEventListener('change', () => {
      state.ui.showCompleted = els.showCompletedToggle.checked;
      saveState();
      renderTasksView();
    });

    // Aufgabe schnell hinzufügen
    els.quickAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els.quickAddInput.value.trim();
      if (!title) return;

      const filter = state.ui.taskFilter;
      const defaultListId = state.lists[0] ? state.lists[0].id : null;
      let listId = defaultListId;
      let sublistId = null;
      let manualMyDayDate = null;

      if (filter.type === 'main') {
        listId = filter.listId;
        sublistId = els.quickAddSublistSelect.classList.contains('hidden')
          ? null
          : (els.quickAddSublistSelect.value || null);
      } else if (filter.type === 'sub') {
        listId = filter.listId;
        sublistId = filter.sublistId;
      } else if (filter.type === 'myday') {
        manualMyDayDate = getLocalDateStr();
      }

      state.tasks.unshift({
        id: uid(),
        title,
        notes: '',
        completed: false,
        listId,
        sublistId,
        dueDate: null,
        manualMyDayDate,
        scheduledDate: null,
        startMinutes: null,
        duration: 30,
        createdAt: Date.now()
      });

      els.quickAddInput.value = '';
      saveState();
      renderAll();
    });

    // Aufgabenliste Klicks
    els.tasksListContainer.addEventListener('click', (e) => {
      if (suppressTaskCardClick || e.target.closest('[data-task-reorder-grip]')) return;

      const subToggle = e.target.closest('[data-toggle-sublist]');
      if (subToggle) {
        e.stopPropagation();
        const key = subToggle.getAttribute('data-toggle-sublist');
        if (!state.ui.collapsedSublists) state.ui.collapsedSublists = {};
        state.ui.collapsedSublists[key] = !state.ui.collapsedSublists[key];
        saveState();
        renderTasksView();
        return;
      }

      const checkBtn = e.target.closest('[data-toggle-check]');
      if (checkBtn) {
        e.stopPropagation();
        const id = checkBtn.getAttribute('data-toggle-check');
        const task = state.tasks.find((t) => t.id === id);
        if (task) {
          task.completed = !task.completed;
          saveState();
          renderAll();
        }
        return;
      }

      const card = e.target.closest('.task-card[data-task-id]');
      if (card) openTaskModal(card.getAttribute('data-task-id'));
    });

    // Kalender Navigation (Woche / Tag)
    els.calPrevBtn.addEventListener('click', () => {
      const step = state.ui.calMode === 'week' ? -7 : -1;
      state.ui.selectedCalDate = addDays(state.ui.selectedCalDate, step);
      const d = parseLocalDate(state.ui.selectedCalDate);
      state.ui.calMonthYear = { year: d.getFullYear(), month: d.getMonth() };
      saveState();
      renderCalendar();
    });

    els.calNextBtn.addEventListener('click', () => {
      const step = state.ui.calMode === 'week' ? 7 : 1;
      state.ui.selectedCalDate = addDays(state.ui.selectedCalDate, step);
      const d = parseLocalDate(state.ui.selectedCalDate);
      state.ui.calMonthYear = { year: d.getFullYear(), month: d.getMonth() };
      saveState();
      renderCalendar();
    });

    els.calModeWeekBtn.addEventListener('click', () => {
      state.ui.calMode = 'week';
      saveState();
      renderCalendar();
      scrollTimelineToDefault();
    });

    els.calModeDayBtn.addEventListener('click', () => {
      state.ui.calMode = 'day';
      saveState();
      renderCalendar();
      scrollTimelineToDefault();
    });

    els.calTodayBtn.addEventListener('click', () => {
      const today = getLocalDateStr();
      state.ui.selectedCalDate = today;
      const d = parseLocalDate(today);
      state.ui.calMonthYear = { year: d.getFullYear(), month: d.getMonth() };
      saveState();
      renderCalendar();
      scrollTimelineToDefault();
    });

    els.calMonthToggleBtn.addEventListener('click', () => {
      state.ui.calMonthOpen = !state.ui.calMonthOpen;
      saveState();
      renderCalendar();
    });

    els.monthPrevBtn.addEventListener('click', () => {
      let { year, month } = state.ui.calMonthYear;
      month -= 1;
      if (month < 0) { month = 11; year -= 1; }
      state.ui.calMonthYear = { year, month };
      saveState();
      renderMonthGrid();
    });

    els.monthNextBtn.addEventListener('click', () => {
      let { year, month } = state.ui.calMonthYear;
      month += 1;
      if (month > 11) { month = 0; year += 1; }
      state.ui.calMonthYear = { year, month };
      saveState();
      renderMonthGrid();
    });

    els.monthGrid.addEventListener('click', (e) => {
      const cell = e.target.closest('.month-day-cell[data-month-date]');
      if (!cell) return;
      const dateStr = cell.getAttribute('data-month-date');
      state.ui.selectedCalDate = dateStr;
      const d = parseLocalDate(dateStr);
      state.ui.calMonthYear = { year: d.getFullYear(), month: d.getMonth() };
      saveState();
      renderCalendar();
    });

    els.calWeekDaysHeader.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-week-jump]');
      if (!btn) return;
      state.ui.selectedCalDate = btn.getAttribute('data-week-jump');
      state.ui.calMode = 'day';
      saveState();
      renderCalendar();
      scrollTimelineToDefault();
    });

    // Kalender-Aufgabenfenster: '+' Schnell-Eingabe
    function setCalQuickAddOpen(open) {
      if (open && state.ui.sheetCollapsed) {
        state.ui.sheetCollapsed = false;
        if (!state.ui.sheetHeight || state.ui.sheetHeight < 160) {
          state.ui.sheetHeight = Math.round(getSheetMaxHeight() * 0.48);
        }
        applyBottomSheetHeight(true);
        saveState();
      }
      els.calQuickAddBar.classList.toggle('hidden', !open);
      els.calQuickAddBtn.classList.toggle('active', open);
      els.calQuickAddBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        setTimeout(() => els.calQuickAddInput.focus(), 40);
      } else {
        els.calQuickAddInput.value = '';
      }
    }

    els.calQuickAddBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !els.calQuickAddBar.classList.contains('hidden');
      setCalQuickAddOpen(!isOpen);
    });

    els.calQuickAddCloseBtn.addEventListener('click', () => setCalQuickAddOpen(false));

    els.calQuickAddInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setCalQuickAddOpen(false);
    });

    els.calQuickAddBar.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els.calQuickAddInput.value.trim();
      if (!title) return;

      const today = getLocalDateStr();
      const sf = state.ui.calSheetFilter || { type: 'myday', listId: null, sublistId: null };
      const defaultListId = state.lists[0] ? state.lists[0].id : null;

      let listId = defaultListId;
      let sublistId = null;
      let dueDate = null;
      let manualMyDayDate = today;

      if (sf.type === 'main' && sf.listId) {
        listId = sf.listId;
        manualMyDayDate = null;
      } else if (sf.type === 'sub' && sf.listId) {
        listId = sf.listId;
        sublistId = sf.sublistId || null;
        manualMyDayDate = null;
      } else if (sf.type === 'planned') {
        dueDate = state.ui.selectedCalDate || today;
        manualMyDayDate = null;
      }

      state.tasks.unshift({
        id: uid(),
        title,
        notes: '',
        completed: false,
        listId,
        sublistId,
        dueDate,
        manualMyDayDate,
        scheduledDate: null,
        startMinutes: null,
        duration: 30,
        createdAt: Date.now()
      });

      saveState();
      setCalQuickAddOpen(false);
      renderAll();
    });

    els.calendarView.addEventListener('click', (e) => {
      // Auf-/Zuklappen von Haupt- und Unterlisten im Kalender-Aufgabenfenster
      const subToggle = e.target.closest('[data-toggle-sublist]');
      if (subToggle) {
        e.stopPropagation();
        const key = subToggle.getAttribute('data-toggle-sublist');
        if (!state.ui.collapsedSublists) state.ui.collapsedSublists = {};
        state.ui.collapsedSublists[key] = !state.ui.collapsedSublists[key];
        saveState();
        renderBottomSheet();
        return;
      }

      // Kleiner Pfeil zum Ein-/Ausblenden der Tagesaufgaben-Leiste
      const stripToggle = e.target.closest('[data-toggle-day-strip]');
      if (stripToggle) {
        e.stopPropagation();
        state.ui.calDayStripCollapsed = !state.ui.calDayStripCollapsed;
        saveState();
        renderCalDayStrip();
        return;
      }

      // Aufgabe direkt im Kalender abhaken (Leiste, Zeitblock oder Aufgaben-Sheet)
      const checkBtn = e.target.closest('[data-cal-check]');
      if (checkBtn) {
        e.stopPropagation();
        const id = checkBtn.getAttribute('data-cal-check');
        const task = state.tasks.find((t) => t.id === id);
        if (task) {
          task.completed = !task.completed;
          if (navigator.vibrate) navigator.vibrate(10);
          saveState();
          renderAll();
          showToast(task.completed ? `✓ „${task.title}“ erledigt` : `„${task.title}“ wieder offen`);
        }
        return;
      }

      if (drag.suppressNextClick) return;
      if (e.target.closest('[data-drag-grip]') || e.target.closest('.resize-handle-top') || e.target.closest('.resize-handle-bottom')) return;
      const taskEl = e.target.closest('.draggable-task[data-task-id]');
      if (taskEl) openTaskModal(taskEl.getAttribute('data-task-id'));
    });

    // Bottom Sheet Filter
    els.sheetFilterBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-sheet-filter]');
      if (!pill) return;
      const [type, listId] = pill.getAttribute('data-sheet-filter').split('|');
      state.ui.calSheetFilter = { type, listId: listId || null, sublistId: null };
      saveState();
      renderBottomSheet();
    });

    els.sheetSubfilterBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-sheet-sub]');
      if (!pill) return;
      const [listId, sublistId] = pill.getAttribute('data-sheet-sub').split('|');
      if (sublistId) {
        state.ui.calSheetFilter = { type: 'sub', listId, sublistId };
      } else {
        state.ui.calSheetFilter = { type: 'main', listId, sublistId: null };
      }
      saveState();
      renderBottomSheet();
    });

    // Pomodoro Events
    document.querySelectorAll('.pomo-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPomoMode(btn.getAttribute('data-pomo-mode'), true);
      });
    });

    els.pomoStartPauseBtn.addEventListener('click', () => {
      if (pomoRuntime.running) pausePomoTimer();
      else startPomoTimer();
    });

    els.pomoResetBtn.addEventListener('click', resetPomoTimer);
    els.pomoSkipBtn.addEventListener('click', () => handlePomoPhaseComplete(true));

    els.pomoTaskPickerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setPomoPickerOpen(!pomoPicker.open);
    });

    els.pomoPickerFilterBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-pomo-filter]');
      if (!pill) return;
      const [type, listId] = pill.getAttribute('data-pomo-filter').split('|');
      pomoPicker.filter = { type, listId: listId || null, sublistId: null };
      renderPomoTaskPicker();
    });

    els.pomoPickerSubfilterBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-pomo-sub]');
      if (!pill) return;
      const [listId, sublistId] = pill.getAttribute('data-pomo-sub').split('|');
      if (sublistId) {
        pomoPicker.filter = { type: 'sub', listId, sublistId };
      } else {
        pomoPicker.filter = { type: 'main', listId, sublistId: null };
      }
      renderPomoTaskPicker();
    });

    els.pomoPickerList.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-pomo-pick]');
      if (!opt) return;
      state.ui.pomo.taskId = opt.getAttribute('data-pomo-pick') || '';
      saveState();
      setPomoPickerOpen(false);
      renderPomodoroView();
    });

    document.addEventListener('click', (e) => {
      if (pomoPicker.open && !e.target.closest('.pomo-task-box')) {
        setPomoPickerOpen(false);
      }
    });

    els.pomoCompleteTaskBtn.addEventListener('click', () => {
      const tid = state.ui.pomo.taskId;
      if (!tid) return;
      const task = state.tasks.find((t) => t.id === tid);
      if (task) {
        task.completed = true;
        state.ui.pomo.taskId = '';
        saveState();
        renderAll();
        showToast(`✓ „${task.title}“ abgehakt`);
      }
    });

    function onPomoDurationChange() {
      state.ui.pomo.focusMins = Math.max(1, Math.min(120, Number(els.pomoFocusMins.value) || 25));
      state.ui.pomo.shortMins = Math.max(1, Math.min(45, Number(els.pomoShortMins.value) || 5));
      state.ui.pomo.longMins = Math.max(1, Math.min(60, Number(els.pomoLongMins.value) || 15));
      saveState();
      if (!pomoRuntime.running) {
        const dur = getPomoModeDurationSec(state.ui.pomo.mode);
        pomoRuntime.totalSec = dur;
        pomoRuntime.remainingSec = dur;
        updatePomoClockUI();
      }
    }

    els.pomoFocusMins.addEventListener('change', onPomoDurationChange);
    els.pomoShortMins.addEventListener('change', onPomoDurationChange);
    els.pomoLongMins.addEventListener('change', onPomoDurationChange);

    // Task Detail Modal
    els.closeTaskModalBtn.addEventListener('click', closeTaskModal);
    els.cancelTaskModalBtn.addEventListener('click', closeTaskModal);
    els.taskModal.addEventListener('click', (e) => {
      if (e.target === els.taskModal) closeTaskModal();
    });

    els.editTaskDueDate.addEventListener('change', () => syncMyDayCheckboxUI(null));

    els.taskDetailForm.querySelectorAll('[data-quick-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-quick-date');
        const today = getLocalDateStr();
        if (mode === 'today') els.editTaskDueDate.value = today;
        else if (mode === 'tomorrow') els.editTaskDueDate.value = addDays(today, 1);
        else if (mode === 'nextweek') els.editTaskDueDate.value = addDays(today, 7);
        else els.editTaskDueDate.value = '';
        syncMyDayCheckboxUI(null);
      });
    });

    els.clearTimeboxBtn.addEventListener('click', () => {
      els.editTaskStartTime.value = '';
      els.clearTimeboxWrap.classList.add('hidden');
    });

    els.taskDetailForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = els.editTaskId.value;
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;

      const title = els.editTaskTitle.value.trim();
      if (!title) return;

      const [listId, sublistId] = els.editTaskListTarget.value.split('|');
      const dueDate = els.editTaskDueDate.value || null;
      const startMins = timeStrToMinutes(els.editTaskStartTime.value);
      const duration = Number(els.editTaskDuration.value) || 30;
      const today = getLocalDateStr();

      task.title = title;
      task.notes = els.editTaskNotes.value.trim();
      task.listId = listId;
      task.sublistId = sublistId || null;
      task.dueDate = dueDate;
      task.duration = duration;

      if (startMins !== null) {
        task.startMinutes = startMins;
        task.scheduledDate = dueDate || task.scheduledDate || state.ui.selectedCalDate || today;
      } else {
        task.startMinutes = null;
        task.scheduledDate = null;
      }

      if (els.editTaskMyDay.checked && dueDate !== today) {
        task.manualMyDayDate = today;
      } else if (!els.editTaskMyDay.checked) {
        task.manualMyDayDate = null;
      }

      saveState();
      closeTaskModal();
      renderAll();
      showToast('Aufgabe gespeichert');
    });

    els.deleteTaskBtn.addEventListener('click', () => {
      const id = els.editTaskId.value;
      state.tasks = state.tasks.filter((t) => t.id !== id);
      saveState();
      closeTaskModal();
      renderAll();
      showToast('Aufgabe gelöscht');
    });

    // List Modal
    els.closeListModalBtn.addEventListener('click', closeListModal);
    els.cancelListModalBtn.addEventListener('click', closeListModal);
    els.listModal.addEventListener('click', (e) => {
      if (e.target === els.listModal) closeListModal();
    });

    els.colorSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-swatch-color]');
      if (!btn) return;
      selectedListColor = btn.getAttribute('data-swatch-color');
      renderColorSwatches();
    });

    els.listForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.editListName.value.trim();
      if (!name) return;

      const listId = els.editListId.value;
      const parentId = els.editListParentId.value;

      if (parentId) {
        const parent = getListById(parentId);
        if (!parent) return;
        parent.sublists = parent.sublists || [];
        if (listId) {
          const sub = parent.sublists.find((s) => s.id === listId);
          if (sub) sub.name = name;
        } else {
          parent.sublists.push({ id: uid(), name });
        }
      } else if (listId) {
        const list = getListById(listId);
        if (list) {
          list.name = name;
          list.color = selectedListColor;
        }
      } else {
        const newId = uid();
        state.lists.push({ id: newId, name, color: selectedListColor, sublists: [] });
        state.ui.taskFilter = { type: 'main', listId: newId, sublistId: null };
      }

      saveState();
      closeListModal();
      renderAll();
    });

    els.deleteListBtn.addEventListener('click', () => {
      const listId = els.editListId.value;
      const parentId = els.editListParentId.value;

      if (parentId) {
        const parent = getListById(parentId);
        if (parent) {
          parent.sublists = (parent.sublists || []).filter((s) => s.id !== listId);
          state.tasks.forEach((t) => {
            if (t.listId === parentId && t.sublistId === listId) t.sublistId = null;
          });
          if (state.ui.taskFilter.type === 'sub' && state.ui.taskFilter.sublistId === listId) {
            state.ui.taskFilter = { type: 'main', listId: parentId, sublistId: null };
          }
        }
      } else if (state.lists.length > 1) {
        state.lists = state.lists.filter((l) => l.id !== listId);
        state.tasks = state.tasks.filter((t) => t.listId !== listId);
        if (state.ui.taskFilter.listId === listId) {
          state.ui.taskFilter = { type: 'myday', listId: null, sublistId: null };
        }
      }

      saveState();
      closeListModal();
      renderAll();
      showToast('Liste gelöscht');
    });

    // Settings Modal
    els.settingsBtn.addEventListener('click', () => {
      updateOnlineStatus();
      els.settingsModal.classList.remove('hidden');
    });
    els.closeSettingsModalBtn.addEventListener('click', () => els.settingsModal.classList.add('hidden'));
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) els.settingsModal.classList.add('hidden');
    });

    els.exportDataBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `timebox-backup-${getLocalDateStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup heruntergeladen');
    });

    els.importDataInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result));
          if (!Array.isArray(imported.lists) || !Array.isArray(imported.tasks)) {
            throw new Error('Ungültiges Format');
          }
          state.lists = imported.lists;
          state.tasks = imported.tasks;
          saveState();
          els.settingsModal.classList.add('hidden');
          renderAll();
          showToast('Backup erfolgreich importiert');
        } catch {
          showToast('Fehler beim Import: Ungültige Backup-Datei');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);

    setInterval(() => {
      if (state.ui.activeView === 'calendar') renderCalTimeline();
    }, 60000);
  }

  // =========================================================================
  // PWA Service Worker & Install Prompt
  // =========================================================================

  let deferredInstallPrompt = null;

  function initPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      els.installAppBtn.classList.remove('hidden');
      els.modalInstallBtn.classList.remove('hidden');
    });

    async function triggerInstall() {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        showToast('Timebox-App wird installiert!');
        els.installAppBtn.classList.add('hidden');
        els.modalInstallBtn.classList.add('hidden');
      }
      deferredInstallPrompt = null;
    }

    els.installAppBtn.addEventListener('click', triggerInstall);
    els.modalInstallBtn.addEventListener('click', triggerInstall);

    window.addEventListener('appinstalled', () => {
      els.installAppBtn.classList.add('hidden');
      els.modalInstallBtn.classList.add('hidden');
      showToast('App erfolgreich installiert');
    });

    if ('serviceWorker' in navigator) {
      let swReloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swReloading) return;
        swReloading = true;
        window.location.reload();
      });
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          els.swStatusText.textContent = reg.active ? 'Aktiv · Offline bereit' : 'Wird eingerichtet…';
          if (typeof reg.update === 'function') reg.update().catch(() => {});
          reg.addEventListener('updatefound', () => {
            els.swStatusText.textContent = 'Aktualisiert · Offline bereit';
          });
        })
        .catch(() => {
          els.swStatusText.textContent = 'Nur über HTTPS / GitHub Pages aktiv';
        });
    } else {
      els.swStatusText.textContent = 'Vom Browser nicht unterstützt';
    }
  }

  // =========================================================================
  // Boot
  // =========================================================================

  applyTheme();
  updateOnlineStatus();
  bindEvents();
  initViewSwipe();
  initTaskCardSwipe();
  initTasksListReorder();
  initBottomSheetResize();
  initDragAndDrop();
  initPWA();

  const initialDur = getPomoModeDurationSec(state.ui.pomo.mode || 'focus');
  pomoRuntime.totalSec = initialDur;
  pomoRuntime.remainingSec = initialDur;

  renderAll();
  applyBottomSheetHeight(false);
  scrollTimelineToDefault();
  setActiveView(state.ui.activeView || 'tasks', { animate: false });
})();
