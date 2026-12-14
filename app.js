/* ==========================================================================
   Timebox Planer — Offline-First PWA Logic (v3)
   Neu in v3:
   - Horizontales Wischen zwischen Aufgaben <-> Kalender
   - Direkte Hauptlisten- & Unterlisten-Auswahl oben (ohne Burger-Menü)
   - Drag & Drop: Großer Griff auf der rechten Seite + ganze Karte ziehbar
   - Unterlisten-Filter zusätzlich im Kalender-Aufgabenfenster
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
  const SLOT_HEIGHT_PX = 28;

  // =========================================================================
  // Date Helpers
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
          duration: 45,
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
          notes: 'Ziehe mich im Kalender auf einen Monatstag oder in den Stundenplan.',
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
          scheduledDate: null,
          startMinutes: null,
          duration: 30,
          createdAt: Date.now() - 1000
        }
      ],
      ui: {
        activeView: 'tasks',
        taskFilter: { type: 'myday', listId: null, sublistId: null },
        showCompleted: false,
        selectedCalDate: today,
        calMonthYear: { year: now.getFullYear(), month: now.getMonth() },
        calMonthOpen: false,
        calSheetFilter: { type: 'all', listId: null, sublistId: null },
        sheetHeight: 240,
        sheetCollapsed: false,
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
      return {
        lists: Array.isArray(parsed.lists) && parsed.lists.length ? parsed.lists : def.lists,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        ui: {
          ...def.ui,
          ...(parsed.ui || {}),
          calSheetFilter: { ...def.ui.calSheetFilter, ...((parsed.ui && parsed.ui.calSheetFilter) || {}) }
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

  function isTaskInMyDayForDate(task, dateStr) {
    return task.dueDate === dateStr || task.manualMyDayDate === dateStr || task.scheduledDate === dateStr;
  }

  function getTasksForFilter(filter, includeCompleted) {
    const today = getLocalDateStr();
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

    if (filter.type === 'planned') {
      result.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    } else {
      result.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    }
    return result;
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

  // =========================================================================
  // DOM References
  // =========================================================================

  const els = {
    app: document.getElementById('app'),
    mainSwipeArea: document.getElementById('mainSwipeArea'),
    offlineBadge: document.getElementById('offlineBadge'),
    tabTasks: document.getElementById('tabTasks'),
    tabCalendar: document.getElementById('tabCalendar'),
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
    topMainListsBar: document.getElementById('topMainListsBar'),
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
    calPrevDayBtn: document.getElementById('calPrevDayBtn'),
    calNextDayBtn: document.getElementById('calNextDayBtn'),
    calMonthToggleBtn: document.getElementById('calMonthToggleBtn'),
    calSelectedDateLabel: document.getElementById('calSelectedDateLabel'),
    calTodayBtn: document.getElementById('calTodayBtn'),
    calMonthDrawer: document.getElementById('calMonthDrawer'),
    monthPrevBtn: document.getElementById('monthPrevBtn'),
    monthNextBtn: document.getElementById('monthNextBtn'),
    monthLabel: document.getElementById('monthLabel'),
    monthGrid: document.getElementById('monthGrid'),
    calDayScroll: document.getElementById('calDayScroll'),
    calDayTasksStrip: document.getElementById('calDayTasksStrip'),
    calTimeline: document.getElementById('calTimeline'),

    // Bottom Sheet
    calBottomSheet: document.getElementById('calBottomSheet'),
    sheetHandleBar: document.getElementById('sheetHandleBar'),
    sheetTaskCount: document.getElementById('sheetTaskCount'),
    sheetToggleBtn: document.getElementById('sheetToggleBtn'),
    sheetToggleIcon: document.getElementById('sheetToggleIcon'),
    sheetFilterBar: document.getElementById('sheetFilterBar'),
    sheetSubfilterBar: document.getElementById('sheetSubfilterBar'),
    sheetTasksList: document.getElementById('sheetTasksList'),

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
    els.themeIconSun.classList.toggle('hidden', !isDark);
    els.themeIconMoon.classList.toggle('hidden', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', isDark ? '#111827' : '#4f46e5');
  }

  function updateOnlineStatus() {
    const online = navigator.onLine;
    els.offlineBadge.classList.toggle('hidden', online);
    els.netStatusText.textContent = online ? 'Online' : 'Offline (lokal aktiv)';
  }

  // =========================================================================
  // View Switching + Horizontale Wischfunktion (Aufgaben <-> Kalender)
  // =========================================================================

  let isSheetResizing = false;

  function setActiveView(view, swipeDir = null) {
    state.ui.activeView = view;
    saveState();

    const isTasks = view === 'tasks';
    els.tasksView.classList.remove('anim-slide-left', 'anim-slide-right');
    els.calendarView.classList.remove('anim-slide-left', 'anim-slide-right');

    els.tasksView.classList.toggle('active', isTasks);
    els.calendarView.classList.toggle('active', !isTasks);
    els.tabTasks.classList.toggle('active', isTasks);
    els.tabCalendar.classList.toggle('active', !isTasks);
    els.tabTasks.setAttribute('aria-selected', String(isTasks));
    els.tabCalendar.setAttribute('aria-selected', String(!isTasks));

    if (swipeDir === 'left' && !isTasks) {
      void els.calendarView.offsetWidth;
      els.calendarView.classList.add('anim-slide-right');
    } else if (swipeDir === 'right' && isTasks) {
      void els.tasksView.offsetWidth;
      els.tasksView.classList.add('anim-slide-left');
    }

    if (!isTasks) {
      applyBottomSheetHeight(false);
      renderCalendar();
      scrollTimelineToDefault();
    } else {
      renderTasksView();
    }
  }

  function initViewSwipe() {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let tracking = false;

    els.mainSwipeArea.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      if (drag.active || drag.pending || isSheetResizing) return;

      const t = e.target;
      if (
        t.closest('.no-swipe') ||
        t.closest('[data-drag-grip]') ||
        t.closest('.modal-overlay:not(.hidden)') ||
        t.closest('input, textarea, select')
      ) {
        tracking = false;
        return;
      }

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
      tracking = true;
    }, { passive: true });

    els.mainSwipeArea.addEventListener('touchmove', () => {
      if (drag.active || isSheetResizing) {
        tracking = false;
      }
    }, { passive: true });

    els.mainSwipeArea.addEventListener('touchend', (e) => {
      if (!tracking || drag.active || isSheetResizing) {
        tracking = false;
        return;
      }
      tracking = false;

      const touch = e.changedTouches && e.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const dt = Date.now() - startTime;

      // Klare horizontale Wischbewegung
      if (dt < 650 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.45) {
        if (dx < 0 && state.ui.activeView === 'tasks') {
          setActiveView('calendar', 'left');
        } else if (dx > 0 && state.ui.activeView === 'calendar') {
          setActiveView('tasks', 'right');
        }
      }
    }, { passive: true });
  }

  // =========================================================================
  // Render: Desktop Sidebar + Direkte Haupt-/Unterlisten-Auswahl oben
  // =========================================================================

  function renderListsNavigation() {
    const today = getLocalDateStr();
    const openTasks = state.tasks.filter((t) => !t.completed);
    const filter = state.ui.taskFilter;

    const myDayCount = openTasks.filter((t) => isTaskInMyDayForDate(t, today)).length;
    const plannedCount = openTasks.filter((t) => Boolean(t.dueDate)).length;
    const allCount = openTasks.length;

    // 1. Desktop Sidebar aktualisieren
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
        const isSubActive =
          filter.type === 'sub' &&
          filter.listId === list.id &&
          filter.sublistId === sub.id;

        return `
          <div class="list-row">
            <button class="nav-item sublist-item ${isSubActive ? 'active' : ''}"
                    data-select-sub="${list.id}|${sub.id}">
              <span class="sublist-branch">↳</span>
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

    // 2. Direkte Hauptlisten-Leiste oben (Zeile 1)
    const activeMainId = (filter.type === 'main' || filter.type === 'sub') ? filter.listId : null;
    const topChips = [
      { key: 'myday', label: '☀️ Mein Tag', count: myDayCount, active: filter.type === 'myday' },
      { key: 'planned', label: '📅 Geplant', count: plannedCount, active: filter.type === 'planned' },
      { key: 'all', label: '📋 Alle', count: allCount, active: filter.type === 'all' }
    ];

    state.lists.forEach((l) => {
      const cnt = openTasks.filter((t) => t.listId === l.id).length;
      topChips.push({
        key: `main:${l.id}`,
        label: l.name,
        color: l.color,
        count: cnt,
        active: activeMainId === l.id
      });
    });

    els.topMainListsBar.innerHTML =
      topChips.map((c) => `
        <button type="button" class="list-chip ${c.active ? 'active' : ''}" data-top-key="${c.key}">
          ${c.color ? `<span class="origin-dot" style="background:${c.color}"></span>` : ''}
          <span>${escapeHtml(c.label)}</span>
          <span class="chip-count">${c.count}</span>
        </button>
      `).join('') +
      `<button type="button" class="list-chip list-chip-add" data-top-action="add-main">+ Liste</button>`;

    // 3. Direkte Unterlisten-Leiste oben (Zeile 2 — erscheint bei jeder gewählten Haupt- oder Unterliste)
    if (activeMainId) {
      const activeMain = getListById(activeMainId);
      if (activeMain) {
        const allMainCount = openTasks.filter((t) => t.listId === activeMain.id).length;
        const isAllMainActive = filter.type === 'main';
        const subItemsHtml = (activeMain.sublists || []).map((sub) => {
          const subCount = openTasks.filter((t) => t.listId === activeMain.id && t.sublistId === sub.id).length;
          const isSubActive = filter.type === 'sub' && filter.sublistId === sub.id;
          return `
            <button type="button" class="sublist-chip ${isSubActive ? 'active' : ''}"
                    data-top-sub="${activeMain.id}|${sub.id}">
              <span>↳ ${escapeHtml(sub.name)}</span>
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
    let subtitle = formatFullDateDE(today) + ' · Aufgaben mit heutigem Fälligkeitsdatum erscheinen automatisch';
    let canEditList = false;

    if (filter.type === 'planned') {
      title = 'Geplant';
      subtitle = 'Alle Aufgaben mit Fälligkeitsdatum';
    } else if (filter.type === 'all') {
      title = 'Alle Aufgaben';
      subtitle = 'Übersicht über alle Haupt- und Unterlisten';
    } else if (filter.type === 'main') {
      const list = getListById(filter.listId);
      title = list ? list.name : 'Liste';
      const subCount = list && list.sublists ? list.sublists.length : 0;
      subtitle = subCount > 0
        ? `Alle Aufgaben dieser Hauptliste inkl. ${subCount} Unterliste${subCount === 1 ? '' : 'n'}`
        : 'Hauptliste';
      canEditList = Boolean(list);
    } else if (filter.type === 'sub') {
      const list = getListById(filter.listId);
      const sub = getSublistInfo(filter.listId, filter.sublistId);
      title = sub ? sub.name : 'Unterliste';
      subtitle = list ? `Unterliste von ${list.name}` : 'Unterliste';
      canEditList = Boolean(sub);
    }

    els.activeListTitle.textContent = title;
    els.activeListSubtitle.textContent = subtitle;
    els.editActiveListBtn.classList.toggle('hidden', !canEditList);

    // Unterlisten-Auswahl beim Hinzufügen, wenn eine Hauptliste aktiv ist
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
          Tippe oben eine neue Aufgabe ein. Klicke danach auf eine Aufgabe, um ein Fälligkeitsdatum oder Notizen hinzuzufügen.
        </div>
      `;
      return;
    }

    els.tasksListContainer.innerHTML = tasks.map((task) => {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const metaBadges = [];

      // Bei ausgewählter Hauptliste: kleiner Schriftzug der Unterliste
      if (filter.type === 'main') {
        if (sub) {
          metaBadges.push(`<span class="sublist-label">↳ ${escapeHtml(sub.name)}</span>`);
        }
      } else if (filter.type !== 'sub') {
        if (list) {
          const originText = sub ? `${list.name} › ${sub.name}` : list.name;
          metaBadges.push(`
            <span class="list-origin-label">
              <span class="origin-dot" style="background:${list.color}"></span>
              ${escapeHtml(originText)}
            </span>
          `);
        }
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

      return `
        <div class="task-card ${task.completed ? 'completed' : ''}" data-task-id="${task.id}">
          <button type="button" class="task-check ${task.completed ? 'checked' : ''}"
                  data-toggle-check="${task.id}" aria-label="Aufgabe abhaken">
            ${task.completed ? '✓' : ''}
          </button>
          <div class="task-content">
            <div class="task-title">${escapeHtml(task.title)}</div>
            ${metaBadges.length ? `<div class="task-meta">${metaBadges.join('')}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // Render: Calendar View (Monatsansicht, Tagesleiste, Stundenplan, Bottom Sheet)
  // =========================================================================

  function renderCalendar() {
    const selDate = state.ui.selectedCalDate;
    els.calSelectedDateLabel.textContent = formatFullDateDE(selDate);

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

    const label = selDate === today
      ? `Mein Tag & Fällig heute (${dayTasks.length})`
      : `Aufgaben am ${formatShortDateDE(selDate)} (${dayTasks.length})`;

    if (!dayTasks.length) {
      els.calDayTasksStrip.innerHTML = `
        <div class="day-strip-header"><span>${escapeHtml(label)}</span></div>
        <div class="day-strip-empty">Noch keine Aufgaben für diesen Tag — ziehe eine Aufgabe auf den Stundenplan oder auf einen Monatstag.</div>
      `;
      return;
    }

    const pillsHtml = dayTasks.map((task) => {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const borderColor = list ? list.color : '#4f46e5';
      const hasTime = task.scheduledDate === selDate && task.startMinutes !== null;
      return `
        <div class="day-strip-pill draggable-task ${task.completed ? 'completed' : ''}"
             style="border-left-color:${borderColor}"
             data-task-id="${task.id}">
          <span>${escapeHtml(task.title)}</span>
          ${sub ? `<span class="pill-sub">↳ ${escapeHtml(sub.name)}</span>` : ''}
          ${hasTime ? `<span class="time-chip">⏱ ${minutesToTimeStr(task.startMinutes)}</span>` : ''}
          <span class="drag-grip drag-grip-compact" data-drag-grip="${task.id}" title="Ziehen">⋮⋮</span>
        </div>
      `;
    }).join('');

    els.calDayTasksStrip.innerHTML = `
      <div class="day-strip-header">
        <span>${escapeHtml(label)}</span>
      </div>
      <div class="day-strip-list">${pillsHtml}</div>
    `;
  }

  function renderCalTimeline() {
    const selDate = state.ui.selectedCalDate;
    const today = getLocalDateStr();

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

    const startBaseMins = TIMELINE_START_HOUR * 60;
    const pxPerMin = SLOT_HEIGHT_PX / SLOT_MINUTES;

    const blocksHtml = scheduled.map((task) => {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const color = list ? list.color : '#4f46e5';
      const dur = task.duration || 30;
      const top = Math.max(0, (task.startMinutes - startBaseMins) * pxPerMin);
      const height = Math.max(28, dur * pxPerMin - 2);
      const timeRange = `${minutesToTimeStr(task.startMinutes)}–${minutesToTimeStr(task.startMinutes + dur)}`;

      return `
        <div class="timebox-block draggable-task ${task.completed ? 'completed' : ''}"
             data-task-id="${task.id}"
             style="top:${top}px; height:${height}px; border-left-color:${color};">
          <div class="tb-row">
            <span class="tb-title">${escapeHtml(task.title)}</span>
            <span class="tb-time">${timeRange}</span>
            <span class="drag-grip drag-grip-compact" data-drag-grip="${task.id}" title="Verschieben">⋮⋮</span>
          </div>
          ${sub && height >= 44 ? `<div class="tb-sub">↳ ${escapeHtml(sub.name)}</div>` : ''}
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
      ${slotsHtml}
      ${nowLineHtml}
      <div class="timeline-blocks-layer">${blocksHtml}</div>
    `;
  }

  function scrollTimelineToDefault() {
    const now = new Date();
    const targetHour = Math.max(TIMELINE_START_HOUR, Math.min(now.getHours() - 1, 18));
    const pxPerHour = SLOT_HEIGHT_PX * 2;
    const offset = Math.max(0, (targetHour - TIMELINE_START_HOUR) * pxPerHour);
    els.calDayScroll.scrollTop = offset;
  }

  function renderBottomSheet() {
    const sf = state.ui.calSheetFilter;
    const today = getLocalDateStr();
    const activeMainId = (sf.type === 'main' || sf.type === 'sub') ? sf.listId : null;

    // Zeile 1: Hauptfilter
    const pills = [
      { type: 'myday', listId: null, label: '☀️ Mein Tag' },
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

    // Zeile 2: Unterlisten-Filter im Bottom Sheet, falls Hauptliste mit Unterlisten aktiv
    const activeMainList = activeMainId ? getListById(activeMainId) : null;
    if (activeMainList && activeMainList.sublists && activeMainList.sublists.length > 0) {
      els.sheetSubfilterBar.classList.remove('hidden');
      els.sheetSubfilterBar.innerHTML =
        `<button type="button" class="sheet-subfilter-pill ${sf.type === 'main' ? 'active' : ''}"
                 data-sheet-sub="${activeMainList.id}|">Alle</button>` +
        activeMainList.sublists.map((sub) => `
          <button type="button" class="sheet-subfilter-pill ${sf.type === 'sub' && sf.sublistId === sub.id ? 'active' : ''}"
                  data-sheet-sub="${activeMainList.id}|${sub.id}">↳ ${escapeHtml(sub.name)}</button>
        `).join('');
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

    els.sheetTasksList.innerHTML = tasks.map((task) => {
      const list = getListById(task.listId);
      const sub = getSublistInfo(task.listId, task.sublistId);
      const badges = [];

      if (sf.type === 'main') {
        if (sub) badges.push(`<span class="sublist-label">↳ ${escapeHtml(sub.name)}</span>`);
      } else if (sf.type !== 'sub' && list) {
        const originText = sub ? `${list.name} › ${sub.name}` : list.name;
        badges.push(`
          <span class="list-origin-label">
            <span class="origin-dot" style="background:${list.color}"></span>
            ${escapeHtml(originText)}
          </span>
        `);
      }

      if (task.dueDate) {
        const cls = task.dueDate < today ? 'is-overdue' : (task.dueDate === today ? 'is-today' : '');
        badges.push(`<span class="due-chip ${cls}">📅 ${escapeHtml(formatShortDateDE(task.dueDate))}</span>`);
      }

      if (task.scheduledDate && task.startMinutes !== null) {
        badges.push(`<span class="time-chip">⏱ ${minutesToTimeStr(task.startMinutes)}</span>`);
      }

      return `
        <div class="sheet-task-item draggable-task" data-task-id="${task.id}">
          <div class="task-content">
            <div class="task-title">${escapeHtml(task.title)}</div>
            ${badges.length ? `<div class="task-meta">${badges.join('')}</div>` : ''}
          </div>
          <span class="drag-grip" data-drag-grip="${task.id}" title="Ziehen auf Monatstag oder Stundenplan">⋮⋮</span>
        </div>
      `;
    }).join('');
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
      const clamped = Math.max(110, Math.min(state.ui.sheetHeight || 240, maxH));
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
      if (e.target.closest('#sheetToggleBtn')) return;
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
  // Drag & Drop Engine (Rechter großer Griff + gesamte Aufgabenkarte!)
  // =========================================================================

  const drag = {
    pending: false,
    active: false,
    taskId: null,
    sourceEl: null,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    holdTimer: null,
    monthOpenHoverTimer: null,
    autoScrollRaf: null,
    suppressNextClick: false,
    hoveredMonthCell: null,
    hoveredSlot: null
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
    clearTimeout(drag.monthOpenHoverTimer);
    drag.monthOpenHoverTimer = null;
  }

  function startTaskDrag(taskId, x, y) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    drag.pending = false;
    drag.active = true;
    drag.taskId = taskId;
    drag.suppressNextClick = true;
    if (drag.sourceEl) drag.sourceEl.classList.add('is-dragging-source');
    if (navigator.vibrate) navigator.vibrate(15);

    els.dragGhost.innerHTML = `
      <div class="drag-ghost-title">${escapeHtml(task.title)}</div>
      <div class="drag-ghost-target" id="dragGhostTarget">Auf Monatstag oder Uhrzeit ziehen</div>
    `;
    els.dragGhost.classList.remove('hidden');
    updateDragPosition(x, y);
    runAutoScrollLoop();
  }

  function updateDragPosition(x, y) {
    drag.currentX = x;
    drag.currentY = y;
    els.dragGhost.style.left = `${x}px`;
    els.dragGhost.style.top = `${y}px`;

    const elUnder = document.elementFromPoint(x, y);
    const targetLabelEl = document.getElementById('dragGhostTarget');

    const monthCell = elUnder ? elUnder.closest('.month-day-cell[data-month-date]') : null;
    const slotEl = elUnder ? elUnder.closest('.timeline-slot[data-slot-minutes]') : null;
    const monthToggleEl = elUnder ? elUnder.closest('#calMonthToggleBtn') : null;

    if (drag.hoveredMonthCell && drag.hoveredMonthCell !== monthCell) {
      drag.hoveredMonthCell.classList.remove('is-drop-target');
      drag.hoveredMonthCell = null;
    }
    if (drag.hoveredSlot && drag.hoveredSlot !== slotEl) {
      drag.hoveredSlot.classList.remove('is-drop-target');
      drag.hoveredSlot = null;
    }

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

    if (monthCell) {
      monthCell.classList.add('is-drop-target');
      drag.hoveredMonthCell = monthCell;
      const dStr = monthCell.getAttribute('data-month-date');
      if (targetLabelEl) {
        targetLabelEl.textContent = `→ ${formatShortDateDE(dStr)} (Mein Tag & Kalender)`;
      }
    } else if (slotEl) {
      slotEl.classList.add('is-drop-target');
      drag.hoveredSlot = slotEl;
      const mins = Number(slotEl.getAttribute('data-slot-minutes'));
      if (targetLabelEl) {
        targetLabelEl.textContent = `→ ${minutesToTimeStr(mins)} Uhr einplanen`;
      }
    } else if (targetLabelEl) {
      targetLabelEl.textContent = 'Auf Monatstag oder Uhrzeit ziehen';
    }
  }

  function runAutoScrollLoop() {
    if (!drag.active) return;
    const rect = els.calDayScroll.getBoundingClientRect();
    const edge = 44;
    if (drag.currentY > rect.top && drag.currentY < rect.top + edge) {
      els.calDayScroll.scrollTop -= 8;
    } else if (drag.currentY < rect.bottom && drag.currentY > rect.bottom - edge) {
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
        if (drag.hoveredMonthCell) {
          const targetDate = drag.hoveredMonthCell.getAttribute('data-month-date');
          task.dueDate = targetDate;
          if (task.scheduledDate && task.scheduledDate !== targetDate) {
            task.scheduledDate = targetDate;
          }
          saveState();
          renderCalendar();
          showToast(`„${task.title}“ auf ${formatShortDateDE(targetDate)} geplant`);
        } else if (drag.hoveredSlot) {
          const slotMins = Number(drag.hoveredSlot.getAttribute('data-slot-minutes'));
          task.scheduledDate = state.ui.selectedCalDate;
          task.startMinutes = slotMins;
          task.dueDate = state.ui.selectedCalDate;
          saveState();
          renderCalendar();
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
    els.calendarView.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;

      const grip = e.target.closest('[data-drag-grip]');
      const draggable = e.target.closest('.draggable-task[data-task-id]');
      if (!draggable) return;

      const taskId = draggable.getAttribute('data-task-id');
      drag.startX = e.clientX;
      drag.startY = e.clientY;
      drag.taskId = taskId;
      drag.sourceEl = draggable;
      clearTimeout(drag.holdTimer);

      if (grip || e.pointerType === 'mouse') {
        // Rechter Griff (Touch & Maus) ODER gesamte Karte per Maus -> sofortiges Ziehen!
        if (grip) e.preventDefault();
        drag.pending = true;
      } else {
        // Gesamte Aufgabenkarte per Touch -> sehr kurzes Halten (160ms) hebt die Karte an,
        // schnelles Scrollen und normales Tippen funktionieren weiter einwandfrei.
        drag.pending = false;
        drag.holdTimer = setTimeout(() => {
          startTaskDrag(taskId, drag.startX, drag.startY);
        }, 160);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (drag.active) {
        e.preventDefault();
        updateDragPosition(e.clientX, e.clientY);
        return;
      }

      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (drag.pending && dist > 5) {
        startTaskDrag(drag.taskId, e.clientX, e.clientY);
      } else if (drag.holdTimer && dist > 10) {
        clearTimeout(drag.holdTimer);
        drag.holdTimer = null;
      }
    });

    window.addEventListener('pointerup', () => {
      if (drag.active || drag.pending || drag.holdTimer) finishTaskDrag();
    });

    window.addEventListener('pointercancel', () => {
      if (drag.active || drag.pending || drag.holdTimer) finishTaskDrag();
    });

    window.addEventListener('touchmove', (e) => {
      if (drag.active) e.preventDefault();
    }, { passive: false });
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
    if (state.ui.activeView === 'tasks') {
      renderTasksView();
    } else {
      renderCalendar();
    }
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================

  function bindEvents() {
    els.tabTasks.addEventListener('click', () => setActiveView('tasks'));
    els.tabCalendar.addEventListener('click', () => setActiveView('calendar'));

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

    // Direkte Hauptlisten-Leiste oben
    els.topMainListsBar.addEventListener('click', (e) => {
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
      } else {
        state.ui.taskFilter = { type: key, listId: null, sublistId: null };
      }
      saveState();
      renderTasksView();
    });

    // Direkte Unterlisten-Leiste oben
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

    // Aktive Haupt- oder Unterliste über Stift-Button bearbeiten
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

    // Aufgabe schnell hinzufügen (ohne Datum)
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
      renderTasksView();
    });

    // Aufgabenliste Klicks
    els.tasksListContainer.addEventListener('click', (e) => {
      const checkBtn = e.target.closest('[data-toggle-check]');
      if (checkBtn) {
        e.stopPropagation();
        const id = checkBtn.getAttribute('data-toggle-check');
        const task = state.tasks.find((t) => t.id === id);
        if (task) {
          task.completed = !task.completed;
          saveState();
          renderTasksView();
        }
        return;
      }

      const card = e.target.closest('.task-card[data-task-id]');
      if (card) openTaskModal(card.getAttribute('data-task-id'));
    });

    // Kalender Navigation
    els.calPrevDayBtn.addEventListener('click', () => {
      state.ui.selectedCalDate = addDays(state.ui.selectedCalDate, -1);
      const d = parseLocalDate(state.ui.selectedCalDate);
      state.ui.calMonthYear = { year: d.getFullYear(), month: d.getMonth() };
      saveState();
      renderCalendar();
    });

    els.calNextDayBtn.addEventListener('click', () => {
      state.ui.selectedCalDate = addDays(state.ui.selectedCalDate, 1);
      const d = parseLocalDate(state.ui.selectedCalDate);
      state.ui.calMonthYear = { year: d.getFullYear(), month: d.getMonth() };
      saveState();
      renderCalendar();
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

    els.calendarView.addEventListener('click', (e) => {
      if (drag.suppressNextClick) return;
      if (e.target.closest('[data-drag-grip]')) return;
      const taskEl = e.target.closest('.draggable-task[data-task-id]');
      if (taskEl) openTaskModal(taskEl.getAttribute('data-task-id'));
    });

    // Bottom Sheet Filter (Hauptlisten & Unterlisten)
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
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => {
          els.swStatusText.textContent = reg.active ? 'Aktiv · Offline bereit' : 'Wird eingerichtet…';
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
  initBottomSheetResize();
  initDragAndDrop();
  initPWA();
  setActiveView(state.ui.activeView || 'tasks');
})();
