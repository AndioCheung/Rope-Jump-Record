(() => {
  "use strict";

  const STORAGE_KEY = "jump_rope_coach_v1";
  const IDB_NAME = "jump_rope_coach_db_v1";
  const IDB_STORE = "app_state";
  const IDB_MAIN_KEY = "main";
  const IDB_ONLY_FLAG_KEY = "jump_rope_idb_only_v1";
  const LAST_SYNC_KEY = "jump_rope_last_sync_v1";
  const THEME_KEY = "jump_rope_theme_v1";
  const WEEKDAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"];
  let idbReady = false;
  let idbDbPromise = null;
  let idbWriteQueue = Promise.resolve();
  let lastSavedDataBytes = 0;

  const DEFAULT_EVENTS = [
    { id: "evt_30s_bike", name: "30秒單車步", createdAt: 1 },
    { id: "evt_30s_double", name: "30秒二重跳", createdAt: 2 },
    { id: "evt_3m_bike", name: "3分鐘單車步", createdAt: 3 },
    { id: "evt_30s_forward", name: "30秒前跳", createdAt: 4 },
  ];

  const AVATAR_COLORS = [
    "#0f766e",
    "#0284c7",
    "#7c3aed",
    "#db2777",
    "#d97706",
    "#059669",
    "#2563eb",
    "#dc2626",
  ];

  const AVATAR_EMOJIS = ["🏃", "⚡", "🏆", "🔥", "⭐", "🏅", "🎯", "🦁", "🐼", "🦊", "🚀", "💪", "🐰"];

  const GROUP_PALETTE = [
    { bg: "#ccfbf1", text: "#0f766e", border: "#99f6e4", accent: "#0d9488" },
    { bg: "#e0f2fe", text: "#0369a1", border: "#bae6fd", accent: "#0284c7" },
    { bg: "#ede9fe", text: "#6d28d9", border: "#ddd6fe", accent: "#7c3aed" },
    { bg: "#fef3c7", text: "#b45309", border: "#fde68a", accent: "#d97706" },
    { bg: "#ffe4e6", text: "#be123c", border: "#fecdd3", accent: "#e11d48" },
    { bg: "#dcfce7", text: "#15803d", border: "#bbf7d0", accent: "#16a34a" },
    { bg: "#e0e7ff", text: "#4338ca", border: "#c7d2fe", accent: "#4f46e5" },
    { bg: "#ffedd5", text: "#c2410c", border: "#fed7aa", accent: "#ea580c" },
  ];

  const ACHIEVEMENT_CATEGORIES = [
    {
      id: "hkrsa_age_ind_top3",
      label: "HKRSA 全港分齡賽 — 個人賽總成績首三名",
      shortLabel: "HKRSA 全港分齡賽（個人總成績首三）",
      effect: "challenge",
      validAddYears: 3, // e.g. 2023–2025 -> active in 2026 (2023+3=2026)
      ruleDesc: "自動套用個人挑戰組（3年滾動期）",
    },
    {
      id: "hkrsa_team_member",
      label: "HKRSA 中國香港代表隊 — 團體賽／表演盃成員",
      shortLabel: "HKRSA 香港代表隊（團體／表演盃）",
      effect: "challenge",
      validAddYears: 2, // e.g. 2024–2026 -> active in 2026 (2024+2=2026)
      ruleDesc: "自動套用個人挑戰組（3年滾動期）",
    },
    {
      id: "hkrsa_elite_team_top3",
      label: "HKRSA 全港精英賽（港隊選拔賽）— 團體賽總成績首三名",
      shortLabel: "HKRSA 全港精英賽（團體總成績首三）",
      effect: "challenge",
      validAddYears: 2,
      ruleDesc: "自動套用個人挑戰組（3年滾動期）",
    },
    {
      id: "hkrsa_ind_member",
      label: "HKRSA 中國香港代表隊 — 個人賽成員",
      shortLabel: "HKRSA 香港代表隊（個人賽成員）",
      effect: "elite",
      validAddYears: 2,
      ruleDesc: "港隊個人級別（不可報分齡個人／挑戰賽）",
    },
    {
      id: "hkrsa_elite_ind_top3",
      label: "HKRSA 全港精英賽（港隊選拔賽）— 個人賽總成績首三名",
      shortLabel: "HKRSA 全港精英賽（個人總成績首三）",
      effect: "elite",
      validAddYears: 2,
      ruleDesc: "精英個人級別（不可報分齡個人／挑戰賽）",
    },
    {
      id: "hkrsa_age_team_top3",
      label: "HKRSA 全港分齡賽 — 團體賽總成績首三名",
      shortLabel: "HKRSA 全港分齡賽（團體總成績首三）",
      effect: "none",
      validAddYears: 0,
      ruleDesc: "僅作參賽履歷（按章程仍可報普通個人賽）",
    },
    {
      id: "other",
      label: "其他比賽（繩會賽／地區賽／校際賽／單項獎項）",
      shortLabel: "其他比賽",
      effect: "none",
      validAddYears: 0,
      ruleDesc: "純作參賽履歷，不影響 HKRSA 分齡資格",
    },
  ];

  // App state
  let state = loadState();
  let nav = {
    view: "students", // 'students' | 'events' | 'detail' | 'batch' | 'studentForm' | 'settings' | 'manageEvents' | 'manageTags' | 'benchmarks' | 'data'
    studentId: null,
    eventId: null,
    range: "all", // 'all' | '10' | '30d'
    selectedTags: [],
    historyStack: [],
    forwardStack: [],
  };
  let studentFormContext = null;

  let batchState = {
    eventId: null,
    selectedTags: [],
    isTimeEdited: false,
    drafts: new Map(), // studentId -> { raw: string, falseStart: boolean }
    savedInSession: new Map(), // studentId -> { count, delta, isPb, falseStart }
  };

  let isTimeManuallyEdited = false;
  let falseStartActive = false;
  let clockInterval = null;
  let toastTimer = null;
  let editContext = null;
  let editingBenchmarkId = null;
  let pendingImportPlan = null;
  let pendingBmImportPlan = null;
  let swRegistered = false;
  const undoStack = [];
  const MAX_UNDO = 20;
  const expandedRankCards = new Set();
  const expandedBenchmarkComps = new Set();
  const expandedBenchmarkEvents = new Set();
  const expandedBenchmarkDivs = new Set();
  let oppTeamsExpanded = false;
  let activeOpponentProfileCtx = null;

  // DOM Elements
  const el = {
    appTopbar: document.getElementById("appTopbar"),
    topbarBrandGroup: document.getElementById("topbarBrandGroup"),
    backBtn: document.getElementById("backBtn"),
    breadcrumbText: document.getElementById("breadcrumbText"),
    undoBtn: document.getElementById("undoBtn"),
    topbarBatchBtn: document.getElementById("topbarBatchBtn"),
    topbarStudentsBtn: document.getElementById("topbarStudentsBtn"),
    opponentsBtn: document.getElementById("opponentsBtn"),
    benchmarksBtn: document.getElementById("benchmarksBtn"),
    settingsBtn: document.getElementById("settingsBtn"),
    topbarBackupDot: document.getElementById("topbarBackupDot"),
    bottomNavBackupDot: document.getElementById("bottomNavBackupDot"),
    settingsDataBackupDot: document.getElementById("settingsDataBackupDot"),
    mobileBottomNav: document.getElementById("mobileBottomNav"),
    themeColorMeta: document.getElementById("themeColorMeta"),
    pbCelebrationBurst: document.getElementById("pbCelebrationBurst"),

    themeSegmented: document.getElementById("themeSegmented"),
    ageModeSegmented: document.getElementById("ageModeSegmented"),
    ageModeHint: document.getElementById("ageModeHint"),

    viewStudents: document.getElementById("viewStudents"),
    viewEvents: document.getElementById("viewEvents"),
    viewEventDetail: document.getElementById("viewEventDetail"),
    viewBatch: document.getElementById("viewBatch"),
    viewStudentForm: document.getElementById("viewStudentForm"),
    viewSettings: document.getElementById("viewSettings"),
    viewManageEvents: document.getElementById("viewManageEvents"),
    viewManageTags: document.getElementById("viewManageTags"),
    viewBenchmarks: document.getElementById("viewBenchmarks"),
    viewBenchmarkEditor: document.getElementById("viewBenchmarkEditor"),
    openAddBenchmarkBtn: document.getElementById("openAddBenchmarkBtn"),
    benchmarkEditorTitle: document.getElementById("benchmarkEditorTitle"),
    bmImportSection: document.getElementById("bmImportSection"),
    viewData: document.getElementById("viewData"),
    viewOpponents: document.getElementById("viewOpponents"),

    settingsManageEventsBtn: document.getElementById("settingsManageEventsBtn"),
    settingsManageTagsBtn: document.getElementById("settingsManageTagsBtn"),
    settingsDataBtn: document.getElementById("settingsDataBtn"),
    settingsEventsSummary: document.getElementById("settingsEventsSummary"),
    settingsTagsSummary: document.getElementById("settingsTagsSummary"),
    settingsDataSummary: document.getElementById("settingsDataSummary"),

    manageTagsList: document.getElementById("manageTagsList"),
    manageTagsEmpty: document.getElementById("manageTagsEmpty"),

    studentFormTitle: document.getElementById("studentFormTitle"),
    studentFormSubtitle: document.getElementById("studentFormSubtitle"),
    studentForm: document.getElementById("studentForm"),
    studentFormFields: document.getElementById("studentFormFields"),
    cancelStudentFormBtn: document.getElementById("cancelStudentFormBtn"),
    submitStudentFormBtn: document.getElementById("submitStudentFormBtn"),

    openAddStudentBtn: document.getElementById("openAddStudentBtn"),
    emptyAddStudentBtn: document.getElementById("emptyAddStudentBtn"),
    studentSearchInput: document.getElementById("studentSearchInput"),
    studentSortSelect: document.getElementById("studentSortSelect"),
    studentCountPill: document.getElementById("studentCountPill"),
    tagFilterBar: document.getElementById("tagFilterBar"),
    studentsGrid: document.getElementById("studentsGrid"),
    studentsEmpty: document.getElementById("studentsEmpty"),
    loadDemoBtn: document.getElementById("loadDemoBtn"),

    activeStudentAvatarBtn: document.getElementById("activeStudentAvatarBtn"),
    activeStudentAvatar: document.getElementById("activeStudentAvatar"),
    activeStudentName: document.getElementById("activeStudentName"),
    activeStudentBio: document.getElementById("activeStudentBio"),
    activeStudentEligibility: document.getElementById("activeStudentEligibility"),
    activeStudentTags: document.getElementById("activeStudentTags"),
    copyStudentReportBtn: document.getElementById("copyStudentReportBtn"),
    editStudentBtn: document.getElementById("editStudentBtn"),
    deleteStudentBtn: document.getElementById("deleteStudentBtn"),
    studentRecommendCard: document.getElementById("studentRecommendCard"),
    studentAchievementsCard: document.getElementById("studentAchievementsCard"),
    quickAddEventBtn: document.getElementById("quickAddEventBtn"),
    eventsGrid: document.getElementById("eventsGrid"),

    detailStudentLabel: document.getElementById("detailStudentLabel"),
    detailEventName: document.getElementById("detailEventName"),
    quickSwitchStudent: document.getElementById("quickSwitchStudent"),
    quickSwitchEvent: document.getElementById("quickSwitchEvent"),
    recordForm: document.getElementById("recordForm"),
    scoreInput: document.getElementById("scoreInput"),
    falseStartBtn: document.getElementById("falseStartBtn"),
    falseStartPreview: document.getElementById("falseStartPreview"),
    recordDateTime: document.getElementById("recordDateTime"),
    resetNowBtn: document.getElementById("resetNowBtn"),
    recordNote: document.getElementById("recordNote"),
    lastSaveFeedback: document.getElementById("lastSaveFeedback"),

    statLatest: document.getElementById("statLatest"),
    statLatestDate: document.getElementById("statLatestDate"),
    statDelta: document.getElementById("statDelta"),
    statDeltaLabel: document.getElementById("statDeltaLabel"),
    statBest: document.getElementById("statBest"),
    statBestDate: document.getElementById("statBestDate"),
    statAvg: document.getElementById("statAvg"),
    statCount: document.getElementById("statCount"),

    showBenchmarkLines: document.getElementById("showBenchmarkLines"),
    chartRefToggleWrap: document.getElementById("chartRefToggleWrap"),
    chartContainer: document.getElementById("chartContainer"),
    chartTooltip: document.getElementById("chartTooltip"),
    trendChartSvg: document.getElementById("trendChartSvg"),
    chartEmpty: document.getElementById("chartEmpty"),

    compareSubtitle: document.getElementById("compareSubtitle"),
    showAllBenchmarksToggle: document.getElementById("showAllBenchmarksToggle"),
    compareSummaryBanner: document.getElementById("compareSummaryBanner"),
    compareList: document.getElementById("compareList"),

    historyTableWrap: document.getElementById("historyTableWrap"),
    historyTableBody: document.getElementById("historyTableBody"),
    historyEmpty: document.getElementById("historyEmpty"),
    exportStudentCsvBtn: document.getElementById("exportStudentCsvBtn"),

    // Batch view
    batchSessionCounter: document.getElementById("batchSessionCounter"),
    batchEventSelect: document.getElementById("batchEventSelect"),
    batchTagFilterBar: document.getElementById("batchTagFilterBar"),
    batchReportCard: document.getElementById("batchReportCard"),
    batchStudentsList: document.getElementById("batchStudentsList"),
    batchEmpty: document.getElementById("batchEmpty"),
    batchPendingHint: document.getElementById("batchPendingHint"),
    batchClearInputsBtn: document.getElementById("batchClearInputsBtn"),
    batchSaveAllBtn: document.getElementById("batchSaveAllBtn"),

    // Benchmarks page
    bmImportFileInput: document.getElementById("bmImportFileInput"),
    copyAiPromptBtn: document.getElementById("copyAiPromptBtn"),
    bmImportPreviewCard: document.getElementById("bmImportPreviewCard"),
    cancelBmImportBtn: document.getElementById("cancelBmImportBtn"),
    bmImportSummaryText: document.getElementById("bmImportSummaryText"),
    bmImportSelectBar: document.getElementById("bmImportSelectBar"),
    bmImportSelectAllBtn: document.getElementById("bmImportSelectAllBtn"),
    bmImportDeselectAllBtn: document.getElementById("bmImportDeselectAllBtn"),
    bmImportPreviewList: document.getElementById("bmImportPreviewList"),
    confirmBmImportBtn: document.getElementById("confirmBmImportBtn"),
    benchmarkForm: document.getElementById("benchmarkForm"),
    bmYear: document.getElementById("bmYear"),
    bmName: document.getElementById("bmName"),
    bmEvent: document.getElementById("bmEvent"),
    bmGender: document.getElementById("bmGender"),
    bmTier: document.getElementById("bmTier"),
    bmDivisionLabel: document.getElementById("bmDivisionLabel"),
    bmAgeMin: document.getElementById("bmAgeMin"),
    bmAgeMax: document.getElementById("bmAgeMax"),
    bmQuickPaste: document.getElementById("bmQuickPaste"),
    bmApplyQuickPasteBtn: document.getElementById("bmApplyQuickPasteBtn"),
    bmAddRankBtn: document.getElementById("bmAddRankBtn"),
    bmRanksGrid: document.getElementById("bmRanksGrid"),
    bmCancelEditBtn: document.getElementById("bmCancelEditBtn"),
    bmSubmitBtn: document.getElementById("bmSubmitBtn"),
    bmFilterEvent: document.getElementById("bmFilterEvent"),
    benchmarksList: document.getElementById("benchmarksList"),

    // Opponents & Clubs Scout page
    oppSearchInput: document.getElementById("oppSearchInput"),
    oppFilterAge: document.getElementById("oppFilterAge"),
    oppFilterGender: document.getElementById("oppFilterGender"),
    oppFilterCompetition: document.getElementById("oppFilterCompetition"),
    oppFilterTeam: document.getElementById("oppFilterTeam"),
    oppFilterEvent: document.getElementById("oppFilterEvent"),
    oppFilterTop3: document.getElementById("oppFilterTop3"),
    oppClearSearchBtn: document.getElementById("oppClearSearchBtn"),
    oppTeamsDirectory: document.getElementById("oppTeamsDirectory"),
    oppResultsMeta: document.getElementById("oppResultsMeta"),
    oppResultsList: document.getElementById("oppResultsList"),

    addEventForm: document.getElementById("addEventForm"),
    newEventName: document.getElementById("newEventName"),
    manageEventsList: document.getElementById("manageEventsList"),

    backupReminderBanner: document.getElementById("backupReminderBanner"),
    offlineStatusBox: document.getElementById("offlineStatusBox"),
    offlineStatusTitle: document.getElementById("offlineStatusTitle"),
    lastSyncInfo: document.getElementById("lastSyncInfo"),
    storageUsageInfo: document.getElementById("storageUsageInfo"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    exportAllCsvBtn: document.getElementById("exportAllCsvBtn"),
    checkAppUpdateBtn: document.getElementById("checkAppUpdateBtn"),
    importJsonInput: document.getElementById("importJsonInput"),
    demoOrResetBtn: document.getElementById("demoOrResetBtn"),
    clearAllDataBtn: document.getElementById("clearAllDataBtn"),

    mergePreviewCard: document.getElementById("mergePreviewCard"),
    closeMergePreviewBtn: document.getElementById("closeMergePreviewBtn"),
    mergeFileDesc: document.getElementById("mergeFileDesc"),
    mergePreviewBox: document.getElementById("mergePreviewBox"),
    confirmSmartMergeBtn: document.getElementById("confirmSmartMergeBtn"),
    confirmOverwriteImportBtn: document.getElementById("confirmOverwriteImportBtn"),

    editModal: document.getElementById("editModal"),
    editModalTitle: document.getElementById("editModalTitle"),
    editModalForm: document.getElementById("editModalForm"),
    editModalFields: document.getElementById("editModalFields"),
    editModalSubmitBtn: document.getElementById("editModalSubmitBtn"),

    cropModal: document.getElementById("cropModal"),
    cropStage: document.getElementById("cropStage"),
    cropCanvas: document.getElementById("cropCanvas"),
    cropZoomSlider: document.getElementById("cropZoomSlider"),
    cropZoomOutBtn: document.getElementById("cropZoomOutBtn"),
    cropZoomInBtn: document.getElementById("cropZoomInBtn"),
    cropResetBtn: document.getElementById("cropResetBtn"),
    closeCropModalBtn: document.getElementById("closeCropModalBtn"),
    cancelCropBtn: document.getElementById("cancelCropBtn"),
    applyCropBtn: document.getElementById("applyCropBtn"),

    opponentModal: document.getElementById("opponentModal"),
    opponentModalTitle: document.getElementById("opponentModalTitle"),
    opponentModalBody: document.getElementById("opponentModalBody"),
    batchSummaryModal: document.getElementById("batchSummaryModal"),
    batchSummaryModalTitle: document.getElementById("batchSummaryModalTitle"),
    batchSummaryModalBody: document.getElementById("batchSummaryModalBody"),
    batchSummaryCopyBtn: document.getElementById("batchSummaryCopyBtn"),

    avatarLightboxModal: document.getElementById("avatarLightboxModal"),
    avatarLightboxImg: document.getElementById("avatarLightboxImg"),
    avatarLightboxName: document.getElementById("avatarLightboxName"),
    avatarLightboxCropBtn: document.getElementById("avatarLightboxCropBtn"),
    avatarLightboxEditBtn: document.getElementById("avatarLightboxEditBtn"),
    studentLayoutSegmented: document.getElementById("studentLayoutSegmented"),
    scrollToTopBtn: document.getElementById("scrollToTopBtn"),

    toast: document.getElementById("toast"),
    toastText: document.getElementById("toastText"),
    toastUndoBtn: document.getElementById("toastUndoBtn"),
  };

  // --- Utilities ---
  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pickColor(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function initials(name) {
    const clean = (name || "").trim();
    if (!clean) return "?";
    const chars = Array.from(clean);
    const cjkChars = chars.filter((ch) => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch));
    if (cjkChars.length > 0) {
      return cjkChars[cjkChars.length - 1];
    }
    return chars[0].toUpperCase();
  }

  function roundHalf(n) {
    return Math.round(Number(n) * 10) / 10;
  }

  function isValidHalfStep(n) {
    return Number.isFinite(n) && n >= 0 && Math.abs(n * 2 - Math.round(n * 2)) < 1e-6;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toDatetimeLocalValue(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function formatDate(ts) {
    const d = new Date(ts);
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function formatShortDate(ts) {
    const d = new Date(ts);
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }

  function formatBirthdayDisplay(birthdayStr) {
    if (!birthdayStr || typeof birthdayStr !== "string") return "";
    const parts = birthdayStr.split("-");
    if (parts.length === 3) {
      return `${pad2(Number(parts[2]))}/${pad2(Number(parts[1]))}/${parts[0]}`;
    }
    return birthdayStr;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function formatDateTimeFull(ts) {
    const d = new Date(ts);
    return `${formatDate(ts)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function calculateAge(birthdayStr, refDate = new Date()) {
    if (!birthdayStr || typeof birthdayStr !== "string") return null;
    const parts = birthdayStr.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const [y, m, d] = parts;
    if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const ageMode = (typeof state !== "undefined" && state && state.settings && state.settings.ageMode) || "exact";
    let age = refDate.getFullYear() - y;
    if (ageMode !== "birthYear") {
      const monthDiff = refDate.getMonth() + 1 - m;
      if (monthDiff < 0 || (monthDiff === 0 && refDate.getDate() < d)) {
        age--;
      }
    }
    return age >= 0 ? age : null;
  }

  function isBirthYearAgeMode() {
    return Boolean(state && state.settings && state.settings.ageMode === "birthYear");
  }

  function formatTagScheduleText(tagName) {
    const sched = state.tagSchedules && state.tagSchedules[tagName];
    if (!sched || !Array.isArray(sched.days) || sched.days.length === 0) return "";
    const sortedDays = Array.from(new Set(sched.days.map(Number).filter((d) => d >= 0 && d <= 6))).sort((a, b) => {
      const orderA = a === 0 ? 7 : a;
      const orderB = b === 0 ? 7 : b;
      return orderA - orderB;
    });
    const daysText = sortedDays.map((d) => WEEKDAY_LABELS[d]).join("、");
    return `逢星期${daysText}${sched.time ? ` ${sched.time}` : ""}`;
  }

  function getStudentTodayClassInfo(student, todayWeekday = new Date().getDay()) {
    const tags = student.tags || [];
    const matched = [];
    for (const tag of tags) {
      const sched = state.tagSchedules && state.tagSchedules[tag];
      if (sched && Array.isArray(sched.days) && sched.days.includes(todayWeekday)) {
        matched.push({ tag, time: (sched.time || "").trim() });
      }
    }
    if (matched.length === 0) return null;
    matched.sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
    return {
      isToday: true,
      earliestTime: matched[0].time || "",
      tags: matched.map((m) => m.tag),
    };
  }

  function resolveEffectiveTheme(choice) {
    if (choice === "dark") return "dark";
    if (choice === "light") return "light";
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return "light";
  }

  function applyTheme(choice) {
    const validChoice = choice === "dark" || choice === "light" || choice === "auto" ? choice : "auto";
    const resolved = resolveEffectiveTheme(validChoice);
    if (document && document.documentElement) {
      document.documentElement.dataset.theme = resolved;
    }
    if (el.themeColorMeta) {
      el.themeColorMeta.setAttribute("content", resolved === "dark" ? "#0b1220" : "#0f766e");
    }
    try {
      localStorage.setItem(THEME_KEY, validChoice);
    } catch (e) {}
    if (el.themeSegmented) {
      el.themeSegmented.querySelectorAll("[data-theme-choice]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-theme-choice") === validChoice);
      });
    }
    if (nav && nav.view === "detail") {
      const s = getStudent(nav.studentId);
      const ev = getEvent(nav.eventId);
      if (s && ev) {
        const allRecs = getRecordsChronological(s.id, ev.id);
        renderLineChart(filterRecordsByRange(allRecs, nav.range), allRecs, s, ev);
      }
    }
  }

  function syncSettingsPreferencesUI() {
    const themeChoice = (state.settings && state.settings.theme) || "auto";
    const ageMode = (state.settings && state.settings.ageMode) || "exact";
    const studentLayout = (state.settings && state.settings.studentLayout) || "list";
    if (el.themeSegmented) {
      el.themeSegmented.querySelectorAll("[data-theme-choice]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-theme-choice") === themeChoice);
      });
    }
    if (el.studentLayoutSegmented) {
      el.studentLayoutSegmented.querySelectorAll("[data-student-layout]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-student-layout") === studentLayout);
      });
    }
    if (el.studentLayoutSegmented) {
    el.studentLayoutSegmented.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-student-layout]");
      if (!btn) return;
      const mode = btn.getAttribute("data-student-layout");
      if (!state.settings) state.settings = normalizeSettings(null);
      state.settings.studentLayout = mode === "grid" ? "grid" : "list";
      saveState();
      syncSettingsPreferencesUI();
      showToast(mode === "grid" ? "已切換為「卡片模式」" : "已切換為「列表模式」");
    });
  }

  function updateScrollToTopVisibility() {
    if (!el.scrollToTopBtn) return;
    const y = getCurrentScrollY();
    el.scrollToTopBtn.classList.toggle("hidden", y < 240);
  }

  if (el.scrollToTopBtn) {
    el.scrollToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("scroll", updateScrollToTopVisibility, { passive: true });
  }

  if (el.ageModeSegmented) {
      el.ageModeSegmented.querySelectorAll("[data-age-mode]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-age-mode") === ageMode);
      });
    }
    if (el.ageModeHint) {
      const curYear = new Date().getFullYear();
      el.ageModeHint.textContent =
        ageMode === "birthYear"
          ? `按出生年份計齡（例：${curYear - 14}年出生一律計 14 歲，貼合香港分齡賽制）`
          : "按今日實歲計算學生年紀（未過生日不進位）";
    }
  }

  function triggerPbCelebration() {
    if (!el.pbCelebrationBurst) return;
    const colors = ["#facc15", "#14b8a6", "#38bdf8", "#f97316", "#4ade80", "#ec4899"];
    const pieces = [];
    for (let i = 0; i < 26; i++) {
      const angle = (Math.PI * 2 * i) / 26 + (Math.random() - 0.5) * 0.35;
      const dist = 70 + Math.random() * 140;
      const dx = Math.round(Math.cos(angle) * dist);
      const dy = Math.round(Math.sin(angle) * dist - 40);
      const rot = Math.round((Math.random() - 0.5) * 540);
      const left = 46 + (Math.random() - 0.5) * 14;
      const color = colors[i % colors.length];
      pieces.push(
        `<span class="pb-confetti-piece" style="left:${left}%;background:${color};--dx:${dx}px;--dy:${dy}px;--rot:${rot}deg;"></span>`
      );
    }
    el.pbCelebrationBurst.innerHTML = pieces.join("");
    setTimeout(() => {
      if (el.pbCelebrationBurst) el.pbCelebrationBurst.innerHTML = "";
    }, 1300);
  }

  async function copyTextToClipboard(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        showToast(successMsg);
        return true;
      }
    } catch (e) {}
    prompt("請長按全選複製以下戰報文字：", text);
    return false;
  }

  function buildStudentWhatsAppReport(student) {
    const age = calculateAge(student.birthday);
    const gLabel = formatGender(student.gender);
    const bioBits = [gLabel, age !== null ? `${age}歲${isBirthYearAgeMode() ? "（賽年）" : ""}` : ""].filter(Boolean).join("・");
    const tagText = (student.tags || []).length ? `｜${student.tags.join(" / ")}` : "";
    const lines = [
      `🏃【跳繩訓練進度戰報】${student.name}${bioBits ? `（${bioBits}）` : ""}${tagText}`,
      `📅 更新日期：${formatDate(Date.now())}`,
      "",
    ];

    let hasAnyRec = false;
    const podiumLines = [];

    for (const ev of state.events) {
      const recs = getRecordsChronological(student.id, ev.id);
      if (recs.length === 0) continue;
      hasAnyRec = true;
      const latest = recs[recs.length - 1];
      const prev = recs.length > 1 ? recs[recs.length - 2] : null;
      const pb = Math.max(...recs.map((r) => r.count));
      const delta = prev ? roundHalf(latest.count - prev.count) : null;
      const deltaStr =
        delta === null ? "" : delta > 0 ? `（進步 +${delta} 下）` : delta < 0 ? `（較上次 ${delta} 下）` : "（持平）";

      let benchNote = "";
      if (age !== null && student.gender) {
        const matched = getMatchingBenchmarks(student, ev.id, false);
        if (matched.length > 0) {
          const evRes = evaluateScoreAgainstBenchmark(pb, matched[0]);
          if (evRes) {
            benchNote = `｜對比 ${matched[0].year} ${matched[0].competitionName}：${evRes.shortLabel}`;
          }
          for (const bm of matched) {
            const res = evaluateScoreAgainstBenchmark(pb, bm);
            if (res && res.equivRank <= 3) {
              podiumLines.push(
                `  🏅 ${ev.name} → ${bm.year}年 ${bm.competitionName}（${formatBenchmarkDivisionLabel(
                  bm,
                  true
                )}）預計第 ${res.equivRank} 名`
              );
            }
          }
        }
      }

      lines.push(`• ${ev.name}：最新 ${latest.count} 下${deltaStr}｜個人最佳 PB ${pb} 下${benchNote}`);
    }

    if (!hasAnyRec) {
      lines.push("（暫時未有跳繩紀錄）");
    }

    if (podiumLines.length > 0) {
      lines.push("", "🏆 參賽奪獎推介（PB 達頭三水準）：", ...podiumLines);
    }

    return lines.join("\n");
  }

  function buildBatchWhatsAppReport() {
    const evName = getEvent(batchState.eventId)?.name || "跳繩項目";
    const entries = [];
    for (const [stuId, info] of batchState.savedInSession.entries()) {
      const stu = getStudent(stuId);
      if (!stu) continue;
      entries.push({ stu, ...info });
    }
    entries.sort((a, b) => b.count - a.count);

    const pbEntries = entries.filter((e) => e.isPb);
    const lines = [
      `⚡【課堂跳繩戰報】${evName}`,
      `📅 日期：${formatDate(Date.now())}｜共記錄 ${entries.length} 位同學`,
    ];

    if (pbEntries.length > 0) {
      lines.push("", `🏆 今日刷新個人最佳 PB（${pbEntries.length} 位）：`);
      pbEntries.forEach((e) => {
        const gain = e.pbGain ? `（+${e.pbGain} 下）` : "";
        lines.push(`  🌟 ${e.stu.name}：${e.count} 下${gain}`);
      });
    }

    lines.push("", "📋 課堂成績一覽：");
    entries.forEach((e, idx) => {
      const deltaTxt =
        e.isPb
          ? " 🏆新PB"
          : e.delta !== null
          ? e.delta > 0
            ? ` (+${e.delta})`
            : e.delta < 0
            ? ` (${e.delta})`
            : " (持平)"
          : "";
      const fsTxt = e.falseStart ? " [偷步-10]" : "";
      lines.push(`${idx + 1}. ${e.stu.name}：${e.count} 下${deltaTxt}${fsTxt}`);
    });

    return lines.join("\n");
  }

  function formatGender(g) {
    if (g === "M") return "男";
    if (g === "F") return "女";
    return "";
  }

  function formatDivisionGender(g) {
    if (g === "M") return "男子組";
    if (g === "F") return "女子組";
    return "男女合併組";
  }

  function formatDivisionGenderWithTier(g, tier) {
    const isChallenge = tier === "challenge";
    if (!isChallenge) return formatDivisionGender(g);
    if (g === "M") return "男子挑戰組";
    if (g === "F") return "女子挑戰組";
    return "男女合併挑戰組";
  }

  function normalizeEventAliases(raw) {
    const list = [];
    const seen = new Set();
    const pushOne = (val) => {
      const clean = String(val || "").trim().slice(0, 40);
      if (!clean) return;
      const key = clean.replace(/\s+/g, "").toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    if (Array.isArray(raw)) {
      raw.forEach(pushOne);
    } else if (typeof raw === "string" && raw.trim()) {
      raw.split(/[,，、;\n]+/).forEach(pushOne);
    }
    return list;
  }

  function cleanDivisionLabel(rawLabel) {
    let s = String(rawLabel || "").trim();
    if (!s) return "";
    // Strip trailing gender / combined / challenge suffixes so we never display "小學五年級男子組 男子組"
    s = s
      .replace(/[\s·\-]*((男女合併|男女混合|混合|男子|女子)(挑戰)?組|男女子組|男組|女組)\s*$/i, "")
      .trim();
    return s.slice(0, 30);
  }

  function parseHkGradeToAgeRange(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return null;

    let inferredGender = "";
    if (/男女合併|男女混合|男女子|混合組/.test(text)) inferredGender = "ALL";
    else if (/女子|女組|女生|girls?|female/i.test(text)) inferredGender = "F";
    else if (/男子|男組|男生|boys?|male/i.test(text)) inferredGender = "M";

    const cnNumMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6 };
    const cnLabelMap = { 1: "一", 2: "二", 3: "三", 4: "四", 5: "五", 6: "六" };
    const norm = text.replace(/\s+/g, "");

    // 1. Kindergarten
    if (/幼稚園|幼稚|幼童|幼兒|kindergarten|k[1-3]/i.test(norm)) {
      const kRange = norm.match(/k([1-3])\s*[至\-–~到]\s*k?([1-3])/i);
      if (kRange) {
        const a = Math.min(Number(kRange[1]), Number(kRange[2]));
        const b = Math.max(Number(kRange[1]), Number(kRange[2]));
        return { ageMin: 2 + a, ageMax: 3 + b, divisionLabel: cleanDivisionLabel(text) || `幼稚園K${a}–K${b}`, inferredGender };
      }
      const kSingle = norm.match(/k([1-3])/i);
      if (kSingle) {
        const k = Number(kSingle[1]);
        return { ageMin: 2 + k, ageMax: 3 + k, divisionLabel: cleanDivisionLabel(text) || `幼稚園K${k}`, inferredGender };
      }
      if (/低班|幼兒班/.test(norm)) {
        return { ageMin: 3, ageMax: 4, divisionLabel: cleanDivisionLabel(text) || "幼稚園低班", inferredGender };
      }
      if (/中班/.test(norm)) {
        return { ageMin: 4, ageMax: 5, divisionLabel: cleanDivisionLabel(text) || "幼稚園中班", inferredGender };
      }
      if (/高班/.test(norm)) {
        return { ageMin: 5, ageMax: 6, divisionLabel: cleanDivisionLabel(text) || "幼稚園高班", inferredGender };
      }
      return { ageMin: 3, ageMax: 6, divisionLabel: cleanDivisionLabel(text) || "幼稚園", inferredGender };
    }

    // 2. Primary range (e.g. 小學一至二年級, 小一至小三, P1-P3, 小1-3)
    const priRange =
      norm.match(/小學([一二三四五六1-6])\s*[至\-–~到]\s*(?:小學|小)?([一二三四五六1-6])年?級?/) ||
      norm.match(/小([一二三四五六1-6])\s*[至\-–~到]\s*小?([一二三四五六1-6])/) ||
      norm.match(/p([1-6])\s*[至\-–~到]\s*p?([1-6])/i);
    if (priRange) {
      const a = Math.min(cnNumMap[priRange[1]], cnNumMap[priRange[2]]);
      const b = Math.max(cnNumMap[priRange[1]], cnNumMap[priRange[2]]);
      return {
        ageMin: 5 + a,
        ageMax: 6 + b,
        divisionLabel: cleanDivisionLabel(text) || `小學${cnLabelMap[a]}至${cnLabelMap[b]}年級`,
        inferredGender,
      };
    }

    // 3. Primary single grade (e.g. 小學五年級, 小五, P5)
    const priSingle =
      norm.match(/小學([一二三四五六1-6])年?級?/) ||
      norm.match(/小([一二三四五六1-6])/) ||
      norm.match(/\bp([1-6])\b/i) ||
      norm.match(/^p([1-6])/i);
    if (priSingle) {
      const g = cnNumMap[priSingle[1]];
      return {
        ageMin: 5 + g,
        ageMax: 6 + g,
        divisionLabel: cleanDivisionLabel(text) || `小學${cnLabelMap[g]}年級`,
        inferredGender,
      };
    }

    // 4. Primary broad divisions (初小 / 高小 / 小學組)
    if (/初小/.test(norm)) {
      return { ageMin: 6, ageMax: 9, divisionLabel: cleanDivisionLabel(text) || "初小組", inferredGender };
    }
    if (/高小/.test(norm)) {
      return { ageMin: 9, ageMax: 12, divisionLabel: cleanDivisionLabel(text) || "高小組", inferredGender };
    }
    if (/小學/.test(norm)) {
      return { ageMin: 6, ageMax: 12, divisionLabel: cleanDivisionLabel(text) || "小學組", inferredGender };
    }

    // 5. Secondary range (e.g. 中學一至三年級, 中四至中六, S1-S3, F4-F6)
    const secRange =
      norm.match(/中學([一二三四五六1-6])\s*[至\-–~到]\s*(?:中學|中)?([一二三四五六1-6])年?級?/) ||
      norm.match(/中([一二三四五六1-6])\s*[至\-–~到]\s*中?([一二三四五六1-6])/) ||
      norm.match(/[sf]([1-6])\s*[至\-–~到]\s*[sf]?([1-6])/i);
    if (secRange) {
      const a = Math.min(cnNumMap[secRange[1]], cnNumMap[secRange[2]]);
      const b = Math.max(cnNumMap[secRange[1]], cnNumMap[secRange[2]]);
      return {
        ageMin: 11 + a,
        ageMax: 12 + b,
        divisionLabel: cleanDivisionLabel(text) || `中學${cnLabelMap[a]}至${cnLabelMap[b]}年級`,
        inferredGender,
      };
    }

    // 6. Secondary single grade (e.g. 中學二年級, 中三, S2, F5)
    const secSingle =
      norm.match(/中學([一二三四五六1-6])年?級?/) ||
      norm.match(/中([一二三四五六1-6])/) ||
      norm.match(/\b[sf]([1-6])\b/i) ||
      norm.match(/^[sf]([1-6])/i);
    if (secSingle) {
      const g = cnNumMap[secSingle[1]];
      return {
        ageMin: 11 + g,
        ageMax: 12 + g,
        divisionLabel: cleanDivisionLabel(text) || `中學${cnLabelMap[g]}年級`,
        inferredGender,
      };
    }

    // 7. Secondary broad divisions (初中 / 高中 / 中學組)
    if (/初中/.test(norm)) {
      return { ageMin: 12, ageMax: 15, divisionLabel: cleanDivisionLabel(text) || "初中組", inferredGender };
    }
    if (/高中/.test(norm)) {
      return { ageMin: 15, ageMax: 18, divisionLabel: cleanDivisionLabel(text) || "高中組", inferredGender };
    }
    if (/中學/.test(norm)) {
      return { ageMin: 12, ageMax: 18, divisionLabel: cleanDivisionLabel(text) || "中學組", inferredGender };
    }

    return null;
  }

  function formatBenchmarkAgeRange(bm) {
    const amin = Number(bm && bm.ageMin);
    const amax = Number(bm && bm.ageMax);
    if (amin === amax) return `${amin}歲`;
    if (amax >= 99) return `${amin}歲或以上`;
    return `${amin}–${amax}歲`;
  }

  function formatBenchmarkDivisionLabel(bm, includeTier = true) {
    const ageStr = formatBenchmarkAgeRange(bm);
    const genderStr = includeTier
      ? formatDivisionGenderWithTier(bm.gender, inferBenchmarkTier(bm))
      : formatDivisionGender(bm.gender);
    const divLabel = cleanDivisionLabel(bm && bm.divisionLabel);
    if (divLabel) {
      return `${divLabel} ${genderStr}（${ageStr}）`;
    }
    return `${ageStr} ${genderStr}`;
  }

  function getAchievementCategoryMeta(catId) {
    return ACHIEVEMENT_CATEGORIES.find((c) => c.id === catId) || ACHIEVEMENT_CATEGORIES[ACHIEVEMENT_CATEGORIES.length - 1];
  }

  function normalizeAchievements(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((a) => a && typeof a === "object")
      .map((a) => ({
        id: a.id || uid("ach"),
        year: Math.max(1990, Math.min(2099, parseInt(a.year, 10) || new Date().getFullYear())),
        category: ACHIEVEMENT_CATEGORIES.some((c) => c.id === a.category) ? a.category : "other",
        customName: String(a.customName || "").trim().slice(0, 60),
        note: String(a.note || "").trim().slice(0, 80),
        createdAt: Number(a.createdAt || Date.now()),
        updatedAt: Number(a.updatedAt || a.createdAt || Date.now()),
      }));
  }

  function getAchievementRuleStatus(ach, refYear = new Date().getFullYear()) {
    const meta = getAchievementCategoryMeta(ach.category);
    if (meta.effect === "none") {
      return { effect: "none", active: false, validUntil: null, statusText: "" };
    }
    const validUntil = ach.year + meta.validAddYears;
    const active = refYear >= ach.year && refYear <= validUntil;
    const expired = refYear > validUntil;
    return {
      effect: meta.effect,
      active,
      expired,
      validUntil,
      statusText: active
        ? meta.effect === "elite"
          ? `👑 港隊／精英級別（至${validUntil}）`
          : `⚡ 挑戰組生效中（至${validUntil}）`
        : expired
        ? `已期滿（${validUntil}止）`
        : `${ach.year}起生效`,
    };
  }

  function getStudentHkrsaEligibility(student, refYear = new Date().getFullYear()) {
    if (!student || !Array.isArray(student.achievements) || student.achievements.length === 0) {
      return { tier: "normal", validUntil: null, reasons: [] };
    }
    let bestTier = "normal";
    let eliteUntil = 0;
    let challengeUntil = 0;
    const reasons = [];

    for (const ach of student.achievements) {
      const st = getAchievementRuleStatus(ach, refYear);
      if (!st.active) continue;
      const meta = getAchievementCategoryMeta(ach.category);
      reasons.push(`${ach.year} ${meta.shortLabel}`);
      if (st.effect === "elite") {
        bestTier = "elite";
        eliteUntil = Math.max(eliteUntil, st.validUntil);
      } else if (st.effect === "challenge") {
        if (bestTier !== "elite") bestTier = "challenge";
        challengeUntil = Math.max(challengeUntil, st.validUntil);
      }
    }

    return {
      tier: bestTier,
      validUntil: bestTier === "elite" ? eliteUntil : bestTier === "challenge" ? challengeUntil : null,
      reasons,
    };
  }

  function renderEligibilityPillHtml(student, compact = false) {
    const elig = getStudentHkrsaEligibility(student);
    if (elig.tier === "elite") {
      return `<span class="eligibility-pill tier-elite">👑 港隊／精英${!compact && elig.validUntil ? `（至${elig.validUntil}）` : ""}</span>`;
    }
    if (elig.tier === "challenge") {
      return `<span class="eligibility-pill tier-challenge">⚡ 挑戰組${!compact && elig.validUntil ? `（至${elig.validUntil}）` : ""}</span>`;
    }
    return "";
  }

  function renderBioPillHtml(student) {
    const gLabel = formatGender(student.gender);
    const age = calculateAge(student.birthday);
    if (!gLabel && age === null) return "";
    const parts = [];
    if (gLabel) parts.push(gLabel);
    if (age !== null) parts.push(`${age} 歲`);
    const cls = student.gender === "M" ? "gender-m" : student.gender === "F" ? "gender-f" : "";
    return `<span class="bio-pill ${cls}">${escapeHtml(parts.join(" · "))}</span>`;
  }

  function showToast(msg, opts = {}) {
    clearTimeout(toastTimer);
    if (el.toastText) {
      el.toastText.textContent = msg;
    } else {
      el.toast.textContent = msg;
    }
    const showUndo = Boolean(opts.undoable && undoStack.length > 0);
    if (el.toastUndoBtn) {
      el.toastUndoBtn.classList.toggle("hidden", !showUndo);
    }
    el.toast.classList.remove("hidden");
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, showUndo ? 5000 : 2600);
  }

  // --- Undo Engine (Up to 20 Steps) ---
  function cloneStateSnapshot(s) {
    return JSON.parse(JSON.stringify(s));
  }

  function updateUndoButtonUI() {
    if (!el.undoBtn) return;
    const hasUndo = undoStack.length > 0;
    el.undoBtn.classList.toggle("hidden", !hasUndo);
    if (hasUndo) {
      const top = undoStack[undoStack.length - 1];
      el.undoBtn.title = `復原上一步：${top.label}`;
    }
    updateTopbarMobileVisibility();
  }

  function pushUndo(actionLabel) {
    undoStack.push({
      label: actionLabel,
      state: cloneStateSnapshot(state),
    });
    if (undoStack.length > MAX_UNDO) {
      undoStack.shift();
    }
    updateUndoButtonUI();
  }

  function performUndo() {
    if (undoStack.length === 0) {
      showToast("沒有可復原的動作");
      return;
    }
    const snap = undoStack.pop();
    state = migrateState(snap.state);
    saveState();
    batchState.savedInSession.clear();
    updateUndoButtonUI();

    // Refresh current view safely
    if (nav.view === "detail") {
      if (getStudent(nav.studentId) && getEvent(nav.eventId)) renderDetailView();
      else goTo("students", { fromBack: true });
    } else if (nav.view === "events") {
      if (getStudent(nav.studentId)) renderEventsView();
      else goTo("students", { fromBack: true });
    } else if (nav.view === "batch") {
      renderBatchView();
    } else if (nav.view === "manageEvents") {
      renderManageEventsList();
    } else if (nav.view === "manageTags") {
      renderManageTagsList();
    } else if (nav.view === "benchmarks") {
      renderBenchmarksList();
    } else if (nav.view === "opponents") {
      renderOpponentsPage();
    } else if (nav.view === "settings") {
      renderSettingsHub();
    } else {
      renderStudentsView();
    }
    showToast(`已復原「${snap.label}」`);
  }

  // --- Multi-Tag Helpers ---
  function normalizeTags(rawTags, legacyGroup) {
    const arr = [];
    const pushClean = (val) => {
      const t = String(val || "").trim();
      if (t && !arr.includes(t)) arr.push(t);
    };
    if (Array.isArray(rawTags)) {
      rawTags.forEach(pushClean);
    }
    if (typeof legacyGroup === "string" && legacyGroup.trim()) {
      legacyGroup.split(/[,，、/]+/).forEach(pushClean);
    }
    return arr;
  }

  function getAllUniqueTags() {
    const counts = new Map();
    for (const s of state.students) {
      for (const tag of s.tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }

  function getTagTheme(tagName) {
    const clean = (tagName || "").trim();
    if (!clean) return GROUP_PALETTE[0];

    const uniqueTags = [];
    for (const s of state.students) {
      for (const t of s.tags || []) {
        if (!uniqueTags.includes(t)) uniqueTags.push(t);
      }
    }
    if (!uniqueTags.includes(clean)) uniqueTags.push(clean);

    const used = new Set();
    const assigned = new Map();
    for (const tag of uniqueTags) {
      let hash = 0;
      for (let i = 0; i < tag.length; i++) {
        hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
      }
      let idx = hash % GROUP_PALETTE.length;
      if (used.size < GROUP_PALETTE.length) {
        while (used.has(idx)) {
          idx = (idx + 1) % GROUP_PALETTE.length;
        }
      }
      used.add(idx);
      assigned.set(tag, GROUP_PALETTE[idx]);
    }
    return assigned.get(clean) || GROUP_PALETTE[0];
  }

  function renderTagHtml(tagName, extraStyle = "") {
    const clean = (tagName || "").trim();
    if (!clean) return "";
    const theme = getTagTheme(clean);
    return `<span class="tag" style="background:${theme.bg};color:${theme.text};border-color:${theme.border};${extraStyle}">${escapeHtml(clean)}</span>`;
  }

  function renderTagsListHtml(tags) {
    if (!tags || tags.length === 0) return "";
    return tags.map((t) => renderTagHtml(t)).join("");
  }

  const DARK_TILE_TINTS = [
    { bg: "rgba(20, 184, 166, 0.14)", border: "rgba(45, 212, 191, 0.28)" },
    { bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.28)" },
    { bg: "rgba(167, 139, 250, 0.15)", border: "rgba(167, 139, 250, 0.28)" },
    { bg: "rgba(251, 191, 36, 0.14)", border: "rgba(251, 191, 36, 0.28)" },
    { bg: "rgba(251, 113, 133, 0.14)", border: "rgba(251, 113, 133, 0.28)" },
    { bg: "rgba(74, 222, 128, 0.14)", border: "rgba(74, 222, 128, 0.28)" },
    { bg: "rgba(129, 140, 248, 0.15)", border: "rgba(129, 140, 248, 0.28)" },
    { bg: "rgba(251, 146, 60, 0.14)", border: "rgba(251, 146, 60, 0.28)" },
  ];

  function getStudentAvatarBg(studentOrGender) {
    const g = typeof studentOrGender === "string" ? studentOrGender : studentOrGender && studentOrGender.gender;
    if (g === "M") return "#2563eb";
    if (g === "F") return "#e11d48";
    return "#64748b";
  }

  function getStudentTileTheme(studentOrGender) {
    const g = typeof studentOrGender === "string" ? studentOrGender : studentOrGender && studentOrGender.gender;
    if (g === "M") {
      return {
        bg: "#eff6ff",
        border: "#bfdbfe",
        text: "#1d4ed8",
        darkBg: "rgba(59, 130, 246, 0.16)",
        darkBorder: "rgba(96, 165, 250, 0.34)",
      };
    }
    if (g === "F") {
      return {
        bg: "#fff1f2",
        border: "#fecdd3",
        text: "#be123c",
        darkBg: "rgba(244, 63, 94, 0.16)",
        darkBorder: "rgba(251, 113, 133, 0.34)",
      };
    }
    return {
      bg: "#f8fafc",
      border: "#e2e8f0",
      text: "#475569",
      darkBg: "rgba(148, 163, 184, 0.12)",
      darkBorder: "rgba(148, 163, 184, 0.28)",
    };
  }

  function renderAvatarInner(student) {
    if (student.avatarType === "image" && student.avatarImage) {
      return `<img src="${student.avatarImage}" alt="${escapeHtml(student.name)}" class="avatar-img" />`;
    }
    if (student.avatarType === "emoji" && student.avatarEmoji) {
      return escapeHtml(student.avatarEmoji);
    }
    return escapeHtml(initials(student.name));
  }

  function resizeImageToDataUrl(file, maxSize = 160) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = maxSize;
          canvas.height = maxSize;
          const ctx = canvas.getContext("2d");
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        };
        img.onerror = reject;
        img.src = String(reader.result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function inferBenchmarkTier(bm) {
    if (bm && (bm.tier === "challenge" || bm.tier === "normal")) return bm.tier;
    const comp = String((bm && bm.competitionName) || "");
    if (/挑戰組|挑戰賽|challenge/i.test(comp)) return "challenge";
    const amin = Number(bm && bm.ageMin);
    const amax = Number(bm && bm.ageMax);
    if (/分齡/i.test(comp) && ((amin <= 3 && amax === 15) || (amin === 16 && amax >= 90))) {
      return "challenge";
    }
    return "normal";
  }

  function cleanBenchmarkCompetitionName(name, tier) {
    const trimmed = String(name || "").trim();
    if (tier === "challenge") {
      const stripped = trimmed.replace(/[（(]\s*(個人)?挑戰[組賽]\s*[）)]$/i, "").trim();
      if (stripped) return stripped;
    }
    return trimmed;
  }

  // Built-in underlying HKRSA 2027 HK Team Selection qualifying standards (never permanently displayed; only surfaces when met)
  const HKRSA_2027_TEAM_STANDARDS = [
    { label: "2027 港隊青少年代表隊 (JWC 12–15歲)", ageMin: 12, ageMax: 15, gender: "M", eventName: "30秒單車步", qualifyingScore: 93 },
    { label: "2027 港隊青少年代表隊 (JWC 12–15歲)", ageMin: 12, ageMax: 15, gender: "F", eventName: "30秒單車步", qualifyingScore: 88 },
    { label: "2027 港隊青少年代表隊 (JWC 12–15歲)", ageMin: 12, ageMax: 15, gender: "M", eventName: "3分鐘單車步", qualifyingScore: 462 },
    { label: "2027 港隊青少年代表隊 (JWC 12–15歲)", ageMin: 12, ageMax: 15, gender: "F", eventName: "3分鐘單車步", qualifyingScore: 432 },
    { label: "2027 香港代表隊 (WC 16歲+)", ageMin: 16, ageMax: 99, gender: "M", eventName: "30秒單車步", qualifyingScore: 105 },
    { label: "2027 香港代表隊 (WC 16歲+)", ageMin: 16, ageMax: 99, gender: "F", eventName: "30秒單車步", qualifyingScore: 99 },
    { label: "2027 香港代表隊 (WC 16歲+)", ageMin: 16, ageMax: 99, gender: "M", eventName: "3分鐘單車步", qualifyingScore: 518 },
    { label: "2027 香港代表隊 (WC 16歲+)", ageMin: 16, ageMax: 99, gender: "F", eventName: "3分鐘單車步", qualifyingScore: 492 },
    { label: "2027 香港代表隊 (WC 16歲+)", ageMin: 16, ageMax: 99, gender: "M", eventName: "單人繩三重跳", qualifyingScore: 330 },
    { label: "2027 香港代表隊 (WC 16歲+)", ageMin: 16, ageMax: 99, gender: "F", eventName: "單人繩三重跳", qualifyingScore: 160 },
  ];

  function benchmarkDivisionKey(bm, overrideEventId = null) {
    const evId = overrideEventId || bm.eventId || "";
    const tier = inferBenchmarkTier(bm);
    const name = cleanBenchmarkCompetitionName(bm.competitionName, tier).replace(/\s+/g, "").toLowerCase();
    const divLabel = cleanDivisionLabel(bm.divisionLabel).replace(/\s+/g, "").toLowerCase();
    return `${Number(bm.year)}|${name}|${evId}|${Number(bm.ageMin)}|${Number(bm.ageMax)}|${bm.gender || "ALL"}|${tier}|${divLabel}`;
  }

  function areBenchmarkResultsEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const normSort = (arr) =>
      arr
        .slice()
        .sort(
          (x, y) =>
            y.score - x.score ||
            x.rank - y.rank ||
            String(x.name || "").localeCompare(String(y.name || ""))
        );
    const sa = normSort(a);
    const sb = normSort(b);
    for (let i = 0; i < sa.length; i++) {
      if (
        Number(sa[i].rank) !== Number(sb[i].rank) ||
        Number(sa[i].score) !== Number(sb[i].score) ||
        String(sa[i].name || "") !== String(sb[i].name || "") ||
        String(sa[i].team || "") !== String(sb[i].team || "") ||
        String(sa[i].gender || "") !== String(sb[i].gender || "")
      ) {
        return false;
      }
    }
    return true;
  }

  function mergeOverlappingMixedDivisions(list) {
    // Detect HKRSF-style combined divisions where the exact same named athlete+score
    // appears under BOTH M and F for the same competition/event/age range, merge into gender: "ALL" (男女合併組),
    // and silently record each athlete's individual gender ("M"/"F") for Opponent Profile display.
    const baseKeyOf = (bm) => {
      const tier = inferBenchmarkTier(bm);
      const divLabel = cleanDivisionLabel(bm.divisionLabel).replace(/\s+/g, "").toLowerCase();
      return `${Number(bm.year) || 0}|${cleanBenchmarkCompetitionName(bm.competitionName, tier).toLowerCase()}|${
        bm.eventId || bm.resolvedEventId || `NEW:${bm.resolvedEventName || ""}`
      }|${bm.ageMin}-${bm.ageMax}|${tier}|${divLabel}`;
    };

    const groups = new Map();
    for (const bm of list) {
      const bk = baseKeyOf(bm);
      if (!groups.has(bk)) groups.set(bk, []);
      groups.get(bk).push(bm);
    }

    // First pass: infer known individual genders from non-overlapping M/F divisions or subset M vs superset F
    const knownGenderByName = new Map();
    for (const items of groups.values()) {
      const mItem = items.find((b) => b.gender === "M");
      const fItem = items.find((b) => b.gender === "F");
      if (mItem && fItem) {
        const mNames = new Set((mItem.results || []).map((r) => String(r.name || "").trim()).filter(Boolean));
        const fNames = new Set((fItem.results || []).map((r) => String(r.name || "").trim()).filter(Boolean));
        const mSigs = new Set(
          (mItem.results || []).filter((r) => r && r.name).map((r) => `${String(r.name).trim()}|${roundHalf(r.score)}`)
        );
        const hasOverlap = (fItem.results || []).some(
          (r) => r && r.name && mSigs.has(`${String(r.name).trim()}|${roundHalf(r.score)}`)
        );
        if (hasOverlap) {
          for (const nm of fNames) {
            if (!mNames.has(nm)) knownGenderByName.set(nm, "F");
          }
          if (fNames.size > mNames.size) {
            for (const nm of mNames) knownGenderByName.set(nm, "M");
          }
          if (mNames.size > fNames.size) {
            for (const nm of fNames) knownGenderByName.set(nm, "F");
            for (const nm of mNames) {
              if (!fNames.has(nm)) knownGenderByName.set(nm, "M");
            }
          }
        }
      }
      for (const bm of items) {
        for (const r of bm.results || []) {
          const nm = String(r.name || "").trim();
          if (nm && (r.gender === "M" || r.gender === "F")) {
            knownGenderByName.set(nm, r.gender);
          }
        }
      }
    }

    const out = [];
    for (const items of groups.values()) {
      const mItem = items.find((b) => b.gender === "M");
      const fItem = items.find((b) => b.gender === "F");
      let hasOverlap = false;
      if (mItem && fItem) {
        const mSigs = new Set(
          (mItem.results || [])
            .filter((r) => r && r.name && String(r.name).trim())
            .map((r) => `${String(r.name).trim()}|${roundHalf(r.score)}`)
        );
        hasOverlap = (fItem.results || []).some(
          (r) => r && r.name && String(r.name).trim() && mSigs.has(`${String(r.name).trim()}|${roundHalf(r.score)}`)
        );
      }

      if (hasOverlap) {
        const byAthlete = new Map();
        for (const src of [mItem, fItem]) {
          for (const r of src.results || []) {
            const nm = String(r.name || "").trim();
            const sc = roundHalf(r.score);
            const sig = nm ? `${nm}|${sc}` : `anon|${r.rank}|${sc}`;
            if (!byAthlete.has(sig)) {
              const entry = { score: sc };
              if (nm) entry.name = nm;
              if (r.team && String(r.team).trim()) entry.team = String(r.team).trim();
              const g = r.gender === "M" || r.gender === "F" ? r.gender : nm ? knownGenderByName.get(nm) : "";
              if (g === "M" || g === "F") entry.gender = g;
              byAthlete.set(sig, entry);
            }
          }
        }
        const sorted = Array.from(byAthlete.values()).sort((a, b) => b.score - a.score);
        const mergedResults = [];
        for (let i = 0; i < sorted.length; i++) {
          const rank = i > 0 && sorted[i].score === sorted[i - 1].score ? mergedResults[i - 1].rank : i + 1;
          mergedResults.push({ rank, ...sorted[i] });
        }
        const base = fItem.results.length >= mItem.results.length ? fItem : mItem;
        out.push({
          ...base,
          gender: "ALL",
          results: mergedResults,
        });
        for (const other of items) {
          if (other !== mItem && other !== fItem) out.push(other);
        }
      } else {
        out.push(...items);
      }
    }
    return out;
  }

  function dedupeBenchmarksList(list) {
    const byKey = new Map();
    for (const bm of list || []) {
      if (!bm || !Array.isArray(bm.results)) continue;
      const ageMin = Math.max(3, Math.min(99, parseInt(bm.ageMin, 10) || 3));
      const ageMax = Math.max(ageMin, Math.min(99, parseInt(bm.ageMax, 10) || 99));
      const tier = inferBenchmarkTier(bm);
      const competitionName = cleanBenchmarkCompetitionName(bm.competitionName, tier);
      const divisionLabel = cleanDivisionLabel(bm.divisionLabel);
      const norm = { ...bm, competitionName, tier, ageMin, ageMax };
      if (divisionLabel) norm.divisionLabel = divisionLabel;
      else delete norm.divisionLabel;
      const key = benchmarkDivisionKey(norm);
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, norm);
      } else {
        const prevTs = Number(prev.updatedAt || prev.createdAt || 0);
        const curTs = Number(norm.updatedAt || norm.createdAt || 0);
        if (curTs >= prevTs) byKey.set(key, norm);
      }
    }
    return mergeOverlappingMixedDivisions(Array.from(byKey.values()));
  }

  function normalizeTagSchedules(raw) {
    const clean = {};
    if (!raw || typeof raw !== "object") return clean;
    for (const [tag, val] of Object.entries(raw)) {
      const k = String(tag || "").trim();
      if (!k || !val || typeof val !== "object") continue;
      const days = Array.isArray(val.days)
        ? Array.from(new Set(val.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
        : [];
      const time = String(val.time || "").trim().slice(0, 30);
      if (days.length > 0 || time) {
        clean[k] = { days, time };
      }
    }
    return clean;
  }

  function normalizeSettings(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    let savedTheme = s.theme;
    if (!savedTheme) {
      try {
        savedTheme = localStorage.getItem(THEME_KEY) || "auto";
      } catch (e) {
        savedTheme = "auto";
      }
    }
    return {
      theme: savedTheme === "dark" || savedTheme === "light" || savedTheme === "auto" ? savedTheme : "auto",
      ageMode: s.ageMode === "birthYear" ? "birthYear" : "exact",
      studentSort: ["todayClass", "recent", "name", "age"].includes(s.studentSort) ? s.studentSort : "todayClass",
      studentLayout: s.studentLayout === "grid" ? "grid" : "list",
    };
  }

  // --- Persistence (IndexedDB Primary + Seamless localStorage Migration) ---
  function isIndexedDbAvailable() {
    return typeof indexedDB !== "undefined" && indexedDB !== null && typeof indexedDB.open === "function";
  }

  function openIdb() {
    if (!isIndexedDbAvailable()) return Promise.reject(new Error("IndexedDB unavailable"));
    if (idbDbPromise) return idbDbPromise;
    idbDbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          idbDbPromise = null;
          reject(req.error || new Error("IndexedDB open failed"));
        };
      } catch (err) {
        idbDbPromise = null;
        reject(err);
      }
    });
    return idbDbPromise;
  }

  function idbGet(key) {
    return openIdb().then(
      (db) =>
        new Promise((resolve, reject) => {
          try {
            const tx = db.transaction(IDB_STORE, "readonly");
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error("IndexedDB read failed"));
          } catch (err) {
            reject(err);
          }
        })
    );
  }

  function idbPut(key, value) {
    const task = () =>
      openIdb().then(
        (db) =>
          new Promise((resolve, reject) => {
            try {
              const tx = db.transaction(IDB_STORE, "readwrite");
              const req = tx.objectStore(IDB_STORE).put(value, key);
              req.onsuccess = () => resolve(true);
              req.onerror = () => reject(req.error || new Error("IndexedDB write failed"));
            } catch (err) {
              reject(err);
            }
          })
      );
    idbWriteQueue = idbWriteQueue.then(task, task);
    return idbWriteQueue;
  }

  function estimateStateBytes(serializedStr) {
    try {
      if (typeof Blob !== "undefined") {
        return new Blob([serializedStr]).size;
      }
    } catch (e) {}
    return serializedStr.length * 2;
  }

  function formatStorageBytes(bytes) {
    const kb = Math.max(1, Math.round(bytes / 1024));
    if (kb >= 1024 * 1024) return `${(kb / (1024 * 1024)).toFixed(1)} GB`;
    if (kb >= 1024) return `${(kb / 1024).toFixed(2)} MB`;
    return `${kb.toLocaleString()} KB`;
  }

  function formatStoragePct(usedBytes, quotaBytes) {
    if (!quotaBytes || quotaBytes <= 0) return "0%";
    const raw = (usedBytes / quotaBytes) * 100;
    if (raw > 0 && raw < 1) return "<1%";
    return `${Math.min(100, Math.round(raw))}%`;
  }

  function updateStorageUsageUI() {
    if (!el.storageUsageInfo) return;
    try {
      const dataBytes = lastSavedDataBytes || estimateStateBytes(JSON.stringify(state));
      const usedStr = formatStorageBytes(dataBytes);
      if (idbReady || isIndexedDbAvailable()) {
        if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.estimate === "function") {
          navigator.storage
            .estimate()
            .then((est) => {
              if (!el.storageUsageInfo) return;
              const used = Math.max(dataBytes, Number((est && est.usage) || 0));
              const quota = Number((est && est.quota) || 0);
              if (quota > 0) {
                el.storageUsageInfo.textContent = `${formatStorageBytes(used)} / ${formatStorageBytes(
                  quota
                )} (${formatStoragePct(used, quota)})`;
              } else {
                el.storageUsageInfo.textContent = `${usedStr} / 500 MB (${formatStoragePct(dataBytes, 500 * 1024 * 1024)})`;
              }
            })
            .catch(() => {
              if (el.storageUsageInfo) {
                el.storageUsageInfo.textContent = `${usedStr} / 500 MB (${formatStoragePct(dataBytes, 500 * 1024 * 1024)})`;
              }
            });
          return;
        }
        el.storageUsageInfo.textContent = `${usedStr} / 500 MB (${formatStoragePct(dataBytes, 500 * 1024 * 1024)})`;
      } else {
        const limitBytes = 5000 * 1024;
        el.storageUsageInfo.textContent = `${usedStr} / 5 MB (${formatStoragePct(dataBytes, limitBytes)})`;
      }
    } catch (e) {
      el.storageUsageInfo.textContent = "正常";
    }
  }

  function migrateState(parsed) {
    const students = Array.isArray(parsed.students)
      ? parsed.students.map((s) => ({
          ...s,
          tags: normalizeTags(s.tags, s.group),
          gender: s.gender || "",
          birthday: s.birthday || "",
          achievements: normalizeAchievements(s.achievements),
        }))
      : [];
    const events =
      Array.isArray(parsed.events) && parsed.events.length > 0
        ? parsed.events.map((e) => ({
            ...e,
            aliases: normalizeEventAliases(e.aliases),
          }))
        : DEFAULT_EVENTS.map((e) => ({ ...e, aliases: [] }));
    const records = Array.isArray(parsed.records) ? parsed.records : [];
    const benchmarks = dedupeBenchmarksList(Array.isArray(parsed.benchmarks) ? parsed.benchmarks : []);
    const tagSchedules = normalizeTagSchedules(parsed.tagSchedules);
    const settings = normalizeSettings(parsed.settings);
    return {
      version: 3,
      savedAt: Number(parsed.savedAt || 0),
      students,
      events,
      records,
      benchmarks,
      tagSchedules,
      settings,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return migrateState(parsed);
        }
      }
    } catch (err) {
      console.warn("Failed to load localStorage:", err);
    }
    return {
      version: 3,
      savedAt: 0,
      students: [],
      events: DEFAULT_EVENTS.map((e) => ({ ...e })),
      records: [],
      benchmarks: [],
      tagSchedules: {},
      settings: normalizeSettings(null),
    };
  }

  function saveState() {
    state.savedAt = Date.now();
    let serialized = "";
    try {
      serialized = JSON.stringify(state);
      lastSavedDataBytes = estimateStateBytes(serialized);
    } catch (err) {
      console.error("Failed to serialize state:", err);
      return;
    }

    const canUseIdb = isIndexedDbAvailable();
    if (canUseIdb) {
      try {
        const snapshot = JSON.parse(serialized);
        idbPut(IDB_MAIN_KEY, snapshot)
          .then(() => {
            idbReady = true;
            updateStorageUsageUI();
          })
          .catch((err) => {
            console.warn("IndexedDB write failed:", err);
          });
      } catch (err) {
        console.warn("IndexedDB snapshot error:", err);
      }
    }

    // Best-effort sync mirror to localStorage only while comfortably under quota;
    // once data grows large (e.g. many student photos), cleanly rely on IndexedDB without any error!
    const LOCAL_MIRROR_CHAR_LIMIT = 1500000; // ~3 MB UTF-16
    if (serialized.length < LOCAL_MIRROR_CHAR_LIMIT) {
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
        localStorage.removeItem(IDB_ONLY_FLAG_KEY);
      } catch (err) {
        if (canUseIdb) {
          try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.setItem(IDB_ONLY_FLAG_KEY, "1");
          } catch (e) {}
        } else {
          console.error("Failed to save state:", err);
          showToast("儲存空間不足，建議匯出備份。");
        }
      }
    } else if (canUseIdb) {
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.setItem(IDB_ONLY_FLAG_KEY, "1");
      } catch (e) {}
    }

    updateStorageUsageUI();
    updateBackupReminderUI();
  }

  function rerenderActiveView() {
    if (nav.view === "students") renderStudentsView();
    else if (nav.view === "events") renderEventsView();
    else if (nav.view === "detail") renderDetailView();
    else if (nav.view === "batch") renderBatchView();
    else if (nav.view === "benchmarks") setupBenchmarksPage();
    else if (nav.view === "benchmarkEditor") setupBenchmarkEditorPage();
    else if (nav.view === "opponents") renderOpponentsPage();
    else if (nav.view === "manageEvents") renderManageEventsList();
    else if (nav.view === "manageTags") renderManageTagsList();
    else if (nav.view === "settings") syncSettingsPreferencesUI();
    else if (nav.view === "data") updateOfflineStatusUI();
  }

  function hydrateFromIndexedDb() {
    if (!isIndexedDbAvailable()) return Promise.resolve();
    const idbOnlyFlag = (() => {
      try {
        return localStorage.getItem(IDB_ONLY_FLAG_KEY) === "1";
      } catch (e) {
        return false;
      }
    })();

    return idbGet(IDB_MAIN_KEY)
      .then((idbRaw) => {
        idbReady = true;
        if (idbRaw && typeof idbRaw === "object") {
          const migratedIdb = migrateState(idbRaw);
          const idbHasMoreData =
            state.students.length === 0 &&
            (migratedIdb.students.length > 0 || migratedIdb.benchmarks.length > 0);
          const idbIsNewer = Number(migratedIdb.savedAt || 0) >= Number(state.savedAt || 0);

          if (idbOnlyFlag || idbHasMoreData || idbIsNewer) {
            state = migratedIdb;
            lastSavedDataBytes = estimateStateBytes(JSON.stringify(state));
            applyTheme((state.settings && state.settings.theme) || "auto");
            syncSettingsPreferencesUI();
            updateBackupReminderUI();
            rerenderActiveView();
          } else {
            // Local mirror is somehow newer: sync it into IndexedDB
            idbPut(IDB_MAIN_KEY, JSON.parse(JSON.stringify(state))).catch(() => {});
          }
        } else {
          // Seamless first-time migration from localStorage -> IndexedDB!
          const hasAnyLocalData =
            state.students.length > 0 ||
            state.records.length > 0 ||
            state.benchmarks.length > 0;
          if (hasAnyLocalData || !state.savedAt) {
            state.savedAt = state.savedAt || Date.now();
            idbPut(IDB_MAIN_KEY, JSON.parse(JSON.stringify(state))).catch(() => {});
          }
        }

        if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.persist === "function") {
          navigator.storage.persist().catch(() => {});
        }
        updateStorageUsageUI();
      })
      .catch((err) => {
        console.warn("IndexedDB hydration skipped:", err);
      });
  }

  // --- Data Queries ---
  function getStudent(id) {
    return state.students.find((s) => s.id === id) || null;
  }

  function getEvent(id) {
    return state.events.find((e) => e.id === id) || null;
  }

  function getRecordsChronological(studentId, eventId) {
    return state.records
      .filter((r) => r.studentId === studentId && r.eventId === eventId)
      .slice()
      .sort((a, b) => a.ts - b.ts || a.createdAt - b.createdAt);
  }

  function getStudentTotalRecords(studentId) {
    return state.records.filter((r) => r.studentId === studentId);
  }

  function filterStudentsByQueryAndTags(query, selectedTags) {
    const q = (query || "").trim().toLowerCase();
    return state.students.filter((s) => {
      const tags = s.tags || [];
      if (selectedTags && selectedTags.length > 0) {
        const matchesAllTags = selectedTags.every((t) => tags.includes(t));
        if (!matchesAllTags) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }

  function formatDeltaBadge(delta) {
    if (delta === null || delta === undefined) {
      return `<span class="delta-pill delta-same">首次</span>`;
    }
    if (delta > 0) {
      return `<span class="delta-pill delta-up">▲ +${delta}</span>`;
    }
    if (delta < 0) {
      return `<span class="delta-pill delta-down">▼ ${delta}</span>`;
    }
    return `<span class="delta-pill delta-same">— 持平</span>`;
  }

  // --- Benchmark Comparison Engine ---
  function isHkrsaAgeGroupComp(bm, compsWithChallenge) {
    const compKey = `${Number(bm.year)}|${String(bm.competitionName || "").trim().toLowerCase()}`;
    return compsWithChallenge.has(compKey) || /分齡/i.test(bm.competitionName || "");
  }

  function getMatchingBenchmarks(student, eventId, includeAll = false) {
    const eventBenchmarks = state.benchmarks
      .filter((b) => b.eventId === eventId && Array.isArray(b.results) && b.results.length > 0)
      .slice()
      .sort((a, b) => b.year - a.year || b.createdAt - a.createdAt);

    if (includeAll || !student) return eventBenchmarks;

    const age = calculateAge(student.birthday);
    const gender = student.gender || "";
    const elig = getStudentHkrsaEligibility(student);

    // Track which competitions have a challenge tier across ALL events (e.g. 全港分齡跳繩比賽)
    const compsWithChallenge = new Set();
    for (const b of state.benchmarks) {
      if (inferBenchmarkTier(b) === "challenge") {
        compsWithChallenge.add(`${Number(b.year)}|${String(b.competitionName || "").trim().toLowerCase()}`);
      }
    }

    return eventBenchmarks.filter((bm) => {
      const ageOk = age !== null ? age >= bm.ageMin && age <= bm.ageMax : true;
      const genderOk = gender ? bm.gender === "ALL" || bm.gender === gender : true;
      if (!ageOk || !genderOk) return false;

      const bmTier = inferBenchmarkTier(bm);
      const compKey = `${Number(bm.year)}|${String(bm.competitionName || "").trim().toLowerCase()}`;
      const hasChallengeInComp = compsWithChallenge.has(compKey);

      if (elig.tier === "elite") {
        // HK Team / Elite individual athletes are ineligible for HKRSA age-group individual & challenge divisions
        if (isHkrsaAgeGroupComp(bm, compsWithChallenge)) return false;
        return bmTier === "normal";
      }

      if (elig.tier === "challenge") {
        // For competitions that have a Challenge tier (e.g., HKRSA 分齡賽), match ONLY Challenge tier;
        // for other competitions without a Challenge tier (e.g., 東區錦標賽), match normal tier as usual!
        if (hasChallengeInComp) return bmTier === "challenge";
        return bmTier === "normal";
      }

      // Normal student: never compare against Challenge divisions!
      return bmTier !== "challenge";
    });
  }

  function getMetHkTeamStandards(student, ev, pb) {
    if (!student || !ev || pb === null || pb === undefined) return [];
    const age = calculateAge(student.birthday);
    const gender = student.gender || "";
    if (age === null || !gender) return [];
    const matches = [];
    for (const std of HKRSA_2027_TEAM_STANDARDS) {
      if (age < std.ageMin || age > std.ageMax) continue;
      if (std.gender !== gender) continue;
      const resolved = resolveBenchmarkEvent({ eventName: std.eventName });
      const evMatch =
        resolved.eventId === ev.id ||
        std.eventName.trim().toLowerCase() === ev.name.trim().toLowerCase();
      if (!evMatch) continue;
      if (pb >= std.qualifyingScore) {
        matches.push(std);
      }
    }
    return matches;
  }

  function computeStandardCompetitionRanks(rawEntries) {
    const valid = rawEntries
      .map((entry) => {
        if (entry && typeof entry === "object") {
          const score = parseFloat(String(entry.score ?? "").trim());
          return {
            score,
            name: String(entry.name || "").trim(),
            team: String(entry.team || "").trim(),
            gender: entry.gender === "M" || entry.gender === "F" ? entry.gender : "",
          };
        }
        return { score: parseFloat(String(entry).trim()), name: "", team: "", gender: "" };
      })
      .filter((x) => isValidHalfStep(x.score))
      .map((x) => ({ ...x, score: roundHalf(x.score) }))
      .sort((a, b) => b.score - a.score);

    const results = [];
    for (let i = 0; i < valid.length; i++) {
      const rank = i > 0 && valid[i].score === valid[i - 1].score ? results[i - 1].rank : i + 1;
      const item = { rank, score: valid[i].score };
      if (valid[i].name) item.name = valid[i].name;
      if (valid[i].team) item.team = valid[i].team;
      if (valid[i].gender) item.gender = valid[i].gender;
      results.push(item);
    }
    return results;
  }

  function renderCollapsibleRankChips(cardKey, bmId, sortedResults, pbScore = null, studentName = "") {
    const LIMIT = 8;
    const isLong = sortedResults.length > LIMIT;
    const isExpanded = expandedRankCards.has(cardKey);

    const buildOpponentRow = (r, origIdx) => {
      const beaten = pbScore !== null && pbScore >= r.score;
      const hasInfo = Boolean((r.name && r.name.trim()) || (r.team && r.team.trim()));
      const medal = r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : "";
      const titleAttr = hasInfo
        ? `title="${escapeHtml([r.name, r.team].filter(Boolean).join(" · "))}（點擊查看對手紀錄）"`
        : "";
      const dataAttrs = hasInfo
        ? `data-inspect-bm="${escapeHtml(bmId)}" data-inspect-idx="${origIdx}" role="button" tabindex="0"`
        : "";
      return `<div class="rank-chip ${beaten ? "beaten" : ""} ${hasInfo ? "has-opponent" : ""}" ${titleAttr} ${dataAttrs}>
        <span class="rank-chip-left">${medal ? `<span>${medal}</span>` : ""}<span>第 ${r.rank} 名</span></span>
        <span class="rank-chip-right">
          ${beaten ? `<span class="rank-chip-beaten-tag">✓ 已達</span>` : ""}
          <strong>${r.score} 下</strong>
          ${hasInfo ? `<span class="rank-chip-chevron" aria-hidden="true">›</span>` : ""}
        </span>
      </div>`;
    };

    const insertIdx = pbScore !== null ? sortedResults.filter((r) => r.score > pbScore).length : -1;
    const equivRank = insertIdx + 1;
    const buildStudentRow = () =>
      `<div class="rank-chip rank-chip-student" aria-label="學生目前排位">
        <span class="rank-chip-left"><span>★</span><span>${escapeHtml(studentName || "學生")}（個人最佳 PB）</span></span>
        <span class="rank-chip-right">
          <span style="font-size:0.78rem;opacity:0.9;">預計第 ${equivRank} 名</span>
          <strong>${pbScore} 下</strong>
        </span>
      </div>`;

    let rowsHtml = "";
    if (!isLong || isExpanded) {
      const parts = [];
      for (let i = 0; i < sortedResults.length; i++) {
        if (pbScore !== null && i === insertIdx) parts.push(buildStudentRow());
        parts.push(buildOpponentRow(sortedResults[i], i));
      }
      if (pbScore !== null && insertIdx >= sortedResults.length) {
        parts.push(buildStudentRow());
      }
      rowsHtml = parts.join("");
    } else if (pbScore !== null && insertIdx >= LIMIT) {
      // Collapsed view when student sits below Top 8: show Top 3 + student's immediate neighbors!
      const parts = [];
      for (let i = 0; i < Math.min(3, sortedResults.length); i++) {
        parts.push(buildOpponentRow(sortedResults[i], i));
      }
      const startNeighbor = Math.max(3, insertIdx - 1);
      const skippedCount = startNeighbor - 3;
      if (skippedCount > 0) {
        parts.push(`<div class="rank-ellipsis-row">⋯ 略過中間 ${skippedCount} 位對手 ⋯</div>`);
      }
      if (insertIdx - 1 >= 3 && insertIdx - 1 < sortedResults.length) {
        parts.push(buildOpponentRow(sortedResults[insertIdx - 1], insertIdx - 1));
      }
      parts.push(buildStudentRow());
      if (insertIdx < sortedResults.length) {
        parts.push(buildOpponentRow(sortedResults[insertIdx], insertIdx));
      }
      rowsHtml = parts.join("");
    } else {
      const visibleCount = Math.min(LIMIT, sortedResults.length);
      const parts = [];
      for (let i = 0; i < visibleCount; i++) {
        if (pbScore !== null && i === insertIdx) parts.push(buildStudentRow());
        parts.push(buildOpponentRow(sortedResults[i], i));
      }
      if (pbScore !== null && insertIdx === visibleCount && visibleCount === sortedResults.length) {
        parts.push(buildStudentRow());
      }
      rowsHtml = parts.join("");
    }

    const toggleBtn = isLong
      ? `<button type="button" class="rank-toggle-btn" data-toggle-ranks="${escapeHtml(cardKey)}">${
          isExpanded ? "收起 ▴" : `展開全部 ${sortedResults.length} 人 ▾`
        }</button>`
      : "";

    return rowsHtml + toggleBtn;
  }

  function openOpponentProfile(opponentName, opponentTeam, clickedBm, clickedResult) {
    const cleanName = String(opponentName || "").trim();
    const cleanTeam = String(opponentTeam || "").trim();
    activeOpponentProfileCtx = { name: cleanName, team: cleanTeam };

    // Find all appearances of this athlete across every saved competition & event
    const appearances = [];
    const teamsSet = new Set();
    let detectedGender = clickedResult && (clickedResult.gender === "M" || clickedResult.gender === "F") ? clickedResult.gender : "";
    if (!detectedGender && clickedBm && (clickedBm.gender === "M" || clickedBm.gender === "F")) {
      detectedGender = clickedBm.gender;
    }
    if (cleanTeam) teamsSet.add(cleanTeam);

    if (cleanName) {
      for (const bm of state.benchmarks) {
        const sorted = (bm.results || []).slice().sort((a, b) => b.score - a.score || a.rank - b.rank);
        const total = sorted.length;
        for (const r of sorted) {
          if (String(r.name || "").trim() === cleanName) {
            if (r.team && r.team.trim()) teamsSet.add(r.team.trim());
            if (!detectedGender) {
              if (r.gender === "M" || r.gender === "F") detectedGender = r.gender;
              else if (bm.gender === "M" || bm.gender === "F") detectedGender = bm.gender;
            }
            appearances.push({
              bmId: bm.id,
              compKey: `${bm.year}::${bm.competitionName}`,
              year: bm.year,
              competitionName: bm.competitionName,
              eventName: getEvent(bm.eventId)?.name || "跳繩項目",
              division: formatBenchmarkDivisionLabel(bm, true),
              rank: r.rank,
              score: r.score,
              total,
              team: r.team || "",
            });
          }
        }
      }
      appearances.sort((a, b) => b.year - a.year || a.rank - b.rank);
    } else if (clickedBm && clickedResult) {
      appearances.push({
        bmId: clickedBm.id,
        compKey: `${clickedBm.year}::${clickedBm.competitionName}`,
        year: clickedBm.year,
        competitionName: clickedBm.competitionName,
        eventName: getEvent(clickedBm.eventId)?.name || "跳繩項目",
        division: formatBenchmarkDivisionLabel(clickedBm, true),
        rank: clickedResult.rank,
        score: clickedResult.score,
        total: (clickedBm.results || []).length,
        team: cleanTeam,
      });
    }

    const teams = Array.from(teamsSet);
    const genderPillHtml =
      detectedGender === "M"
        ? `<span class="bio-pill gender-m">男</span>`
        : detectedGender === "F"
        ? `<span class="bio-pill gender-f">女</span>`
        : "";
    el.opponentModalTitle.textContent = cleanName ? "對手參賽檔案" : "隊伍紀錄";

    const historyHtml = appearances
      .map(
        (ap) => `
        <button type="button" class="opponent-history-item is-clickable" data-jump-bm-id="${escapeHtml(
          ap.bmId || ""
        )}" data-jump-comp-key="${escapeHtml(ap.compKey || "")}" title="點擊前往比賽成績庫查看此組別完整名次">
          <div>
            <strong>${ap.year}年 ${escapeHtml(ap.competitionName)}</strong>
            <div class="muted-text">${escapeHtml(ap.eventName)} · ${escapeHtml(ap.division)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <div style="text-align:right;">
              <div class="opponent-history-score">${ap.score} 下</div>
              <div class="muted-text">第 ${ap.rank} 名 / ${ap.total} 人</div>
            </div>
            <span class="rank-chip-chevron" aria-hidden="true">›</span>
          </div>
        </button>
      `
      )
      .join("");

    const teamBtnsHtml = teams
      .map(
        (tm) =>
          `<button type="button" class="secondary-btn" data-search-team="${escapeHtml(tm)}">🔎 查看「${escapeHtml(
            tm
          )}」全部選手</button>`
      )
      .join("");

    el.opponentModalBody.innerHTML = `
      <div class="opponent-profile-head">
        <div class="opponent-profile-name">${escapeHtml(cleanName || cleanTeam || "未知選手")}</div>
        <div class="tags-wrap">
          ${genderPillHtml}
          ${teams.map((tm) => `<span class="bio-pill">${escapeHtml(tm)}</span>`).join("")}
          <span class="percentile-pill">資料庫內共 ${appearances.length} 筆比賽成績</span>
        </div>
      </div>
      <div class="opponent-history-list">${historyHtml}</div>
      ${teamBtnsHtml ? `<div class="stack-gap" style="margin-top:4px;">${teamBtnsHtml}</div>` : ""}
    `;

    el.opponentModal.classList.remove("hidden");
  }

  function inspectRankChipFromElement(chipEl) {
    const bmId = chipEl.getAttribute("data-inspect-bm");
    const idx = Number(chipEl.getAttribute("data-inspect-idx"));
    const bm = state.benchmarks.find((b) => b.id === bmId);
    if (!bm) return;
    const sorted = (bm.results || []).slice().sort((a, b) => b.score - a.score || a.rank - b.rank);
    const rec = sorted[idx];
    if (!rec) return;
    openOpponentProfile(rec.name || "", rec.team || "", bm, rec);
  }

  function setupOpponentsPage(initialTeam = "", initialQuery = "") {
    if (!el.oppFilterEvent) return;

    // 1. Events
    const eventOptions = state.events
      .map((ev) => `<option value="${ev.id}">${escapeHtml(ev.name)}</option>`)
      .join("");
    el.oppFilterEvent.innerHTML = `<option value="ALL">全部項目</option>${eventOptions}`;
    el.oppFilterEvent.value = "ALL";

    // 2. Age ranges & exact ages
    if (el.oppFilterAge) {
      const rangeMap = new Map();
      for (const bm of state.benchmarks) {
        const key = `${bm.ageMin}-${bm.ageMax}`;
        if (!rangeMap.has(key)) {
          const label =
            bm.ageMin === bm.ageMax
              ? `${bm.ageMin}歲組`
              : bm.ageMax >= 90
              ? `${bm.ageMin}歲或以上組`
              : `${bm.ageMin}–${bm.ageMax}歲組`;
          rangeMap.set(key, { min: bm.ageMin, max: bm.ageMax, label });
        }
      }
      const rangeOpts = Array.from(rangeMap.entries())
        .sort((a, b) => a[1].min - b[1].min || a[1].max - b[1].max)
        .map(([k, info]) => `<option value="range:${k}">${escapeHtml(info.label)}</option>`)
        .join("");

      const exactAges = [];
      for (let a = 5; a <= 18; a++) {
        exactAges.push(`<option value="age:${a}">${a} 歲（含跨齡組）</option>`);
      }
      exactAges.push(`<option value="age:19">19 歲或以上</option>`);

      el.oppFilterAge.innerHTML = `<option value="ALL">全部年齡</option>${
        rangeOpts ? `<optgroup label="按比賽年齡組別">${rangeOpts}</optgroup>` : ""
      }<optgroup label="按選手實際年齡配對">${exactAges.join("")}</optgroup>`;
      el.oppFilterAge.value = "ALL";
    }

    // 3. Gender
    if (el.oppFilterGender) {
      el.oppFilterGender.value = "ALL";
    }

    // 4. Competitions
    if (el.oppFilterCompetition) {
      const compMap = new Map();
      for (const bm of state.benchmarks) {
        const compKey = `${bm.year}::${bm.competitionName}`;
        if (!compMap.has(compKey)) {
          compMap.set(compKey, { year: bm.year, name: bm.competitionName });
        }
      }
      const compOpts = Array.from(compMap.entries())
        .sort((a, b) => b[1].year - a[1].year || a[1].name.localeCompare(b[1].name, "zh-Hant"))
        .map(([k, info]) => `<option value="${escapeHtml(k)}">${info.year}年 ${escapeHtml(info.name)}</option>`)
        .join("");
      el.oppFilterCompetition.innerHTML = `<option value="ALL">全部比賽</option>${compOpts}`;
      el.oppFilterCompetition.value = "ALL";
    }

    // 5. Teams / Clubs / Schools
    if (el.oppFilterTeam) {
      const teamCounts = new Map();
      for (const bm of state.benchmarks) {
        for (const r of bm.results || []) {
          const tm = String(r.team || "").trim();
          if (tm) teamCounts.set(tm, (teamCounts.get(tm) || 0) + 1);
        }
      }
      const teamOpts = Array.from(teamCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hant"))
        .map(([tm, cnt]) => `<option value="${escapeHtml(tm)}">${escapeHtml(tm)} (${cnt})</option>`)
        .join("");
      el.oppFilterTeam.innerHTML = `<option value="ALL">全部繩會／學校</option>${teamOpts}`;
      el.oppFilterTeam.value = initialTeam && teamCounts.has(initialTeam) ? initialTeam : "ALL";
    }

    if (el.oppFilterTop3) el.oppFilterTop3.checked = false;
    if (el.oppSearchInput) el.oppSearchInput.value = initialQuery || "";
    renderOpponentsPage();
  }

  function renderOpponentsPage() {
    if (!el.oppSearchInput || !el.oppResultsList || !el.oppTeamsDirectory) return;
    const normSearch = (s) => String(s || "").replace(/[\u2018\u2019]/g, "'").trim().toLowerCase();
    const rawQuery = (el.oppSearchInput.value || "").trim();
    const q = normSearch(rawQuery);
    const filterAge = el.oppFilterAge ? el.oppFilterAge.value : "ALL";
    const filterGender = el.oppFilterGender ? el.oppFilterGender.value : "ALL";
    const filterComp = el.oppFilterCompetition ? el.oppFilterCompetition.value : "ALL";
    const filterTeam = el.oppFilterTeam ? el.oppFilterTeam.value : "ALL";
    const filterEvt = el.oppFilterEvent ? el.oppFilterEvent.value : "ALL";
    const onlyTop3 = el.oppFilterTop3 ? el.oppFilterTop3.checked : false;

    const hasActiveFilter = Boolean(
      q ||
        filterAge !== "ALL" ||
        filterGender !== "ALL" ||
        filterComp !== "ALL" ||
        filterTeam !== "ALL" ||
        filterEvt !== "ALL" ||
        onlyTop3
    );
    if (el.oppClearSearchBtn) {
      el.oppClearSearchBtn.classList.toggle("hidden", !hasActiveFilter);
    }

    // Collect all athlete entries & club counts across saved benchmarks
    const allEntries = [];
    const teamCounts = new Map();
    const uniqueAthletes = new Set();

    for (const bm of state.benchmarks) {
      const evName = getEvent(bm.eventId)?.name || "項目";
      const sorted = (bm.results || []).slice().sort((a, b) => b.score - a.score || a.rank - b.rank);
      for (const r of sorted) {
        const nm = String(r.name || "").trim();
        const tm = String(r.team || "").trim();
        if (!nm && !tm) continue;
        if (nm) uniqueAthletes.add(nm);
        if (tm) teamCounts.set(tm, (teamCounts.get(tm) || 0) + 1);
        allEntries.push({
          year: bm.year,
          competitionName: bm.competitionName,
          compKey: `${bm.year}::${bm.competitionName}`,
          eventId: bm.eventId,
          eventName: evName,
          ageMin: bm.ageMin,
          ageMax: bm.ageMax,
          gender: bm.gender,
          division: formatBenchmarkDivisionLabel(bm, true),
          rank: r.rank,
          score: r.score,
          total: sorted.length,
          name: nm,
          team: tm,
        });
      }
    }

    if (allEntries.length === 0) {
      el.oppTeamsDirectory.classList.add("hidden");
      if (el.oppResultsMeta) el.oppResultsMeta.classList.add("hidden");
      el.oppResultsList.innerHTML = `
        <div class="empty-inline">
          資料庫暫時未有附帶選手姓名或繩會的比賽成績。請先到「比賽成績庫」匯入最新比賽 JSON（如 2025 全港分齡跳繩比賽）。
        </div>
      `;
      return;
    }

    // Render popular clubs / schools quick directory (Top 4 visible by default, rest collapsible)
    const sortedTeams = Array.from(teamCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hant"));
    if (sortedTeams.length > 0) {
      el.oppTeamsDirectory.classList.remove("hidden");
      const limit = oppTeamsExpanded ? 30 : 4;
      const visibleTeams = sortedTeams.slice(0, limit);
      if (!oppTeamsExpanded && filterTeam !== "ALL" && !visibleTeams.some(([tm]) => tm === filterTeam)) {
        const activeEntry = sortedTeams.find(([tm]) => tm === filterTeam);
        if (activeEntry) visibleTeams.push(activeEntry);
      }
      const hiddenCount = Math.max(0, sortedTeams.length - 4);
      const togglePillHtml =
        hiddenCount > 0
          ? `<button type="button" class="opp-team-toggle-pill" data-toggle-opp-teams="1">${
              oppTeamsExpanded ? "收起 ▴" : `展開其餘 ${hiddenCount} 支隊伍 ▾`
            }</button>`
          : "";
      el.oppTeamsDirectory.innerHTML = `
        <div class="opp-dir-title">熱門繩會／學校快選（資料庫共 ${sortedTeams.length} 支隊伍 · ${uniqueAthletes.size} 位選手）</div>
        <div class="opp-team-pills">
          ${visibleTeams
            .map(([teamName, cnt]) => {
              const isActive = filterTeam === teamName;
              return `<button type="button" class="opp-team-pill ${isActive ? "active" : ""}" data-pick-team="${escapeHtml(
                teamName
              )}">${escapeHtml(teamName)} <span>(${cnt})</span></button>`;
            })
            .join("")}
          ${togglePillHtml}
        </div>
      `;
    } else {
      el.oppTeamsDirectory.classList.add("hidden");
    }

    // Filter entries across all 5 dimensions + search + top3
    let matches = allEntries.filter((item) => {
      if (filterEvt !== "ALL" && item.eventId !== filterEvt) return false;
      if (filterGender === "MIXED") {
        if (item.gender !== "ALL") return false;
      } else if (filterGender !== "ALL" && item.gender !== filterGender) {
        return false;
      }
      if (filterComp !== "ALL" && item.compKey !== filterComp) return false;
      if (filterTeam !== "ALL" && item.team !== filterTeam) return false;
      if (filterAge !== "ALL") {
        if (filterAge.startsWith("range:")) {
          const [minS, maxS] = filterAge.slice(6).split("-");
          if (item.ageMin !== Number(minS) || item.ageMax !== Number(maxS)) return false;
        } else if (filterAge.startsWith("age:")) {
          const exactAge = Number(filterAge.slice(4));
          if (exactAge < item.ageMin || exactAge > item.ageMax) return false;
        }
      }
      if (onlyTop3 && item.rank > 3) return false;
      if (q) {
        return normSearch(item.name).includes(q) || normSearch(item.team).includes(q);
      }
      return true;
    });

    matches.sort((a, b) => a.rank - b.rank || b.year - a.year || b.score - a.score);

    const matchedAthletes = new Set(matches.map((m) => m.name || m.team)).size;
    if (el.oppResultsMeta) {
      el.oppResultsMeta.classList.remove("hidden");
      if (!hasActiveFilter) {
        el.oppResultsMeta.textContent = `全部出賽紀錄精選（共 ${matches.length} 筆，可使用上方條件篩選或點擊繩會）`;
      } else {
        el.oppResultsMeta.textContent = `找到 ${matches.length} 筆相關紀錄（${matchedAthletes} 位選手）${
          matches.length > 80 ? " · 顯示前 80 筆" : ""
        }`;
      }
    }

    if (matches.length === 0) {
      el.oppResultsList.innerHTML = `
        <div class="empty-inline">
          找不到符合目前篩選條件的對手或繩會紀錄，可試試放寬年齡、項目或按「清除全部篩選」。
        </div>
      `;
      return;
    }

    const shown = matches.slice(0, hasActiveFilter ? 80 : 30);
    el.oppResultsList.innerHTML = shown
      .map((m) => {
        const isPodium = m.rank <= 3;
        const medalIcon = m.rank === 1 ? "🥇 " : m.rank === 2 ? "🥈 " : m.rank === 3 ? "🥉 " : "";
        return `
          <button type="button" class="opp-result-card" data-open-opp-name="${escapeHtml(m.name)}" data-open-opp-team="${escapeHtml(
          m.team
        )}">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>${escapeHtml(m.name || "未填姓名")}</strong>
                ${m.team ? `<span class="bio-pill">${escapeHtml(m.team)}</span>` : ""}
              </div>
              <div class="muted-text" style="margin-top:3px;">${m.year}年 ${escapeHtml(m.competitionName)} · ${escapeHtml(
          m.eventName
        )}（${escapeHtml(m.division)}）</div>
            </div>
            <div style="text-align:right;white-space:nowrap;">
              <div class="opponent-history-score">${m.score} 下</div>
              <span class="opp-rank-badge ${isPodium ? "is-podium" : ""}">${medalIcon}第 ${m.rank} 名 / ${m.total}人</span>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function evaluateScoreAgainstBenchmark(score, bm) {
    const sorted = bm.results
      .slice()
      .sort((a, b) => b.score - a.score || a.rank - b.rank);
    if (sorted.length === 0) return null;

    const total = sorted.length;
    const first = sorted[0];
    const third = sorted.find((r) => r.rank === 3) || sorted[Math.min(2, total - 1)];
    const last = sorted[total - 1];

    const diffFirst = roundHalf(score - first.score);
    const diffThird = roundHalf(score - third.score);
    const diffLast = roundHalf(score - last.score);

    // True competition ranking (handles ties accurately!)
    const higherCount = sorted.filter((r) => r.score > score).length;
    const equivRank = higherCount + 1;
    const isTied = sorted.some((r) => r.score === score);
    const withinField = score >= last.score;
    const topPct = withinField ? Math.max(1, Math.round((equivRank / total) * 100)) : null;

    // Natural tier label: only say "前 XX%" in the top half; use "中後段" / "後段" below 50%
    let tierLabel = "";
    if (topPct !== null && total >= 6) {
      if (topPct <= 50) {
        tierLabel = `前 ${topPct}%`;
      } else if (topPct <= 75) {
        tierLabel = "中後段";
      } else {
        tierLabel = "後段";
      }
    }

    let verdictClass = "verdict-gap";
    let label = "";
    let shortLabel = "";

    if (equivRank === 1) {
      verdictClass = "verdict-gold";
      label = diffFirst > 0 ? `🏆 超越第 1 名 (+${diffFirst} 下)` : `🏆 並列第 1 名水準`;
      shortLabel = diffFirst > 0 ? `超第1名 +${diffFirst}` : `並列第1名`;
    } else if (equivRank <= 3) {
      verdictClass = "verdict-up";
      label = `🥇 ${isTied ? "並列" : "相當於"}第 ${equivRank} 名（三甲水準）`;
      shortLabel = `第${equivRank}名/${total}人`;
    } else if (withinField) {
      if (topPct !== null && topPct <= 35) {
        verdictClass = "verdict-up";
      } else if (topPct !== null && topPct > 75 && total >= 6) {
        verdictClass = "verdict-gap";
      } else {
        verdictClass = "verdict-mid";
      }
      const icon = topPct !== null && topPct > 75 && total >= 6 ? "📈" : "🔥";
      const tierSuffix = tierLabel ? `（${tierLabel}）` : "";
      label = `${icon} ${isTied ? "並列" : "相當於"}第 ${equivRank} 名${tierSuffix}`;
      shortLabel = `第${equivRank}/${total}名${tierLabel ? ` (${tierLabel})` : ""}`;
    } else {
      verdictClass = "verdict-gap";
      const gap = roundHalf(last.score - score);
      label = `📈 全組 ${total} 人之後（距第 ${last.rank} 名差 ${gap} 下）`;
      shortLabel = `距最後一名差 ${gap}`;
    }

    const percentileText =
      topPct !== null
        ? `全組 ${total} 人中第 ${equivRank} 名${tierLabel ? ` · ${tierLabel}` : ""}`
        : `全組共 ${total} 人 · 距入榜差 ${roundHalf(last.score - score)} 下`;

    return {
      sorted,
      total,
      first,
      third,
      last,
      diffFirst,
      diffThird,
      diffLast,
      achievedRank: withinField ? equivRank : null,
      equivRank,
      topPct,
      tierLabel,
      percentileText,
      verdictClass,
      label,
      shortLabel,
    };
  }

  // --- Navigation ---
  const ROOT_TAB_VIEWS = new Set(["students", "batch", "benchmarks", "opponents", "settings"]);
  const SUB_UTILITY_VIEWS = new Set([
    "studentForm",
    "settings",
    "manageEvents",
    "manageTags",
    "benchmarks",
    "benchmarkEditor",
    "opponents",
    "data",
  ]);
  const SETTINGS_GROUP_VIEWS = new Set(["settings", "manageEvents", "manageTags", "data"]);
  const lastScrollByView = {};

  function updateTopbarMobileVisibility() {
    if (!el.appTopbar) return;
    const isRoot = ROOT_TAB_VIEWS.has(nav.view);
    const hasUndo = undoStack.length > 0;
    el.appTopbar.classList.toggle("topbar-empty-mobile", isRoot && !hasUndo);
  }

  function getCurrentScrollY() {
    if (typeof window === "undefined") return 0;
    return Math.max(
      0,
      Math.round(
        window.scrollY ||
          window.pageYOffset ||
          (typeof document !== "undefined" && document.documentElement && document.documentElement.scrollTop) ||
          0
      )
    );
  }

  function currentNavSnapshot() {
    const scrollY = getCurrentScrollY();
    lastScrollByView[nav.view] = scrollY;
    return { view: nav.view, studentId: nav.studentId, eventId: nav.eventId, scrollY };
  }

  function navigateBack() {
    const cur = currentNavSnapshot();
    if (nav.historyStack.length > 0) {
      const prev = nav.historyStack.pop();
      nav.forwardStack.push(cur);
      if (nav.forwardStack.length > 30) nav.forwardStack.shift();
      const targetScroll =
        typeof prev.scrollY === "number" ? prev.scrollY : lastScrollByView[prev.view] || 0;
      goTo(prev.view, {
        studentId: prev.studentId,
        eventId: prev.eventId,
        fromBack: true,
        restoreScrollY: targetScroll,
        preserveOpponentsState: prev.view === "opponents",
      });
      if (prev.reopenOpponent) {
        openOpponentProfile(prev.reopenOpponent.name, prev.reopenOpponent.team);
      }
      return true;
    }
    if (nav.view === "benchmarkEditor") {
      nav.forwardStack.push(cur);
      goTo("benchmarks", { fromBack: true, restoreScrollY: lastScrollByView.benchmarks || 0 });
      return true;
    }
    if (nav.view === "detail") {
      nav.forwardStack.push(cur);
      goTo("events", { studentId: nav.studentId, fromBack: true, restoreScrollY: lastScrollByView.events || 0 });
      return true;
    }
    if (nav.view !== "students") {
      nav.forwardStack.push(cur);
      goTo("students", { fromBack: true, restoreScrollY: lastScrollByView.students || 0 });
      return true;
    }
    return false;
  }

  function navigateForward() {
    if (nav.forwardStack.length === 0) return false;
    if (el.opponentModal && !el.opponentModal.classList.contains("hidden")) {
      el.opponentModal.classList.add("hidden");
    }
    const cur = currentNavSnapshot();
    const next = nav.forwardStack.pop();
    nav.historyStack.push(cur);
    if (nav.historyStack.length > 30) nav.historyStack.shift();
    const targetScroll =
      typeof next.scrollY === "number" ? next.scrollY : lastScrollByView[next.view] || 0;
    goTo(next.view, {
      studentId: next.studentId,
      eventId: next.eventId,
      fromForward: true,
      restoreScrollY: targetScroll,
      preserveOpponentsState: next.view === "opponents",
    });
    return true;
  }

  function renderSettingsHub() {
    const tagCount = getAllUniqueTags().length;
    const schedCount = Object.keys(state.tagSchedules || {}).length;
    el.settingsEventsSummary.textContent = `目前共 ${state.events.length} 個跳繩項目（新增、改名或刪除）`;
    el.settingsTagsSummary.textContent =
      tagCount > 0
        ? `目前共 ${tagCount} 個標籤（${schedCount} 個已設上課時間）`
        : "尚未建立標籤";
    el.settingsDataSummary.textContent = `${state.students.length} 位學生 · ${state.records.length} 筆紀錄（iCloud 智慧合併／匯出）`;
    syncSettingsPreferencesUI();
    updateStorageUsageUI();
    updateBackupReminderUI();
  }

  function goTo(view, opts = {}) {
    if (!opts.fromBack && !opts.fromForward && !opts.skipHistoryPush) {
      const targetStu = opts.studentId !== undefined ? opts.studentId : nav.studentId;
      const targetEvt = opts.eventId !== undefined ? opts.eventId : nav.eventId;
      const isSamePlace = view === nav.view && targetStu === nav.studentId && targetEvt === nav.eventId;
      if (!isSamePlace) {
        nav.historyStack.push(currentNavSnapshot());
        if (nav.historyStack.length > 30) nav.historyStack.shift();
        nav.forwardStack = [];
      }
    }

    nav.view = view;
    if (opts.studentId !== undefined) nav.studentId = opts.studentId;
    if (opts.eventId !== undefined) nav.eventId = opts.eventId;

    const viewsMap = {
      students: el.viewStudents,
      events: el.viewEvents,
      detail: el.viewEventDetail,
      batch: el.viewBatch,
      studentForm: el.viewStudentForm,
      settings: el.viewSettings,
      manageEvents: el.viewManageEvents,
      manageTags: el.viewManageTags,
      benchmarks: el.viewBenchmarks,
      benchmarkEditor: el.viewBenchmarkEditor,
      opponents: el.viewOpponents,
      data: el.viewData,
    };

    Object.entries(viewsMap).forEach(([key, section]) => {
      if (!section) return;
      section.classList.toggle("hidden", view !== key);
      section.classList.toggle("active", view === key);
    });

    const isRootTab = ROOT_TAB_VIEWS.has(view);
    el.backBtn.classList.toggle("hidden", isRootTab);
    if (el.breadcrumbText) el.breadcrumbText.classList.toggle("hidden", isRootTab);
    if (el.topbarBrandGroup) {
      el.topbarBrandGroup.classList.toggle("has-back", !isRootTab);
    }

    if (el.topbarBatchBtn) el.topbarBatchBtn.classList.toggle("is-active", view === "batch");
    if (el.topbarStudentsBtn) {
      el.topbarStudentsBtn.classList.toggle(
        "is-active",
        view === "students" || view === "events" || view === "detail" || view === "studentForm"
      );
    }
    if (el.opponentsBtn) el.opponentsBtn.classList.toggle("is-active", view === "opponents");
    el.benchmarksBtn.classList.toggle("is-active", view === "benchmarks" || view === "benchmarkEditor");
    el.settingsBtn.classList.toggle("is-active", SETTINGS_GROUP_VIEWS.has(view));
    updateTopbarMobileVisibility();

    if (el.mobileBottomNav) {
      const activeTab =
        view === "students" || view === "events" || view === "detail" || view === "studentForm"
          ? "students"
          : view === "batch"
          ? "batch"
          : view === "benchmarks" || view === "benchmarkEditor"
          ? "benchmarks"
          : view === "opponents"
          ? "opponents"
          : "settings";
      el.mobileBottomNav.querySelectorAll("[data-nav-tab]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-nav-tab") === activeTab);
      });
    }

    if (view === "students") {
      el.breadcrumbText.textContent = "所有學生";
      stopClock();
      renderStudentsView();
    } else if (view === "events") {
      const s = getStudent(nav.studentId);
      if (!s) return goTo("students");
      el.breadcrumbText.textContent = `${s.name} › 選擇項目`;
      stopClock();
      renderEventsView();
    } else if (view === "detail") {
      const s = getStudent(nav.studentId);
      const ev = getEvent(nav.eventId);
      if (!s || !ev) return goTo("students");
      el.breadcrumbText.textContent = `${s.name} › ${ev.name}`;
      el.lastSaveFeedback.classList.add("hidden");
      isTimeManuallyEdited = false;
      resetRecordInputs();
      startClock();
      renderDetailView();
      setTimeout(() => el.scoreInput.focus(), 50);
    } else if (view === "batch") {
      el.breadcrumbText.textContent = "課堂批量記分";
      stopClock();
      if (!batchState.eventId || !getEvent(batchState.eventId)) {
        batchState.eventId = state.events[0]?.id || null;
      }
      renderBatchView();
    } else if (view === "studentForm") {
      stopClock();
      const isEdit = Boolean(opts.editStudentId);
      el.breadcrumbText.textContent = isEdit ? "編輯學生資料" : "新增學生";
      renderStudentFormPage(opts.editStudentId || null);
    } else if (view === "settings") {
      el.breadcrumbText.textContent = "設定";
      stopClock();
      renderSettingsHub();
    } else if (view === "manageEvents") {
      el.breadcrumbText.textContent = "管理跳繩項目";
      stopClock();
      renderManageEventsList();
    } else if (view === "manageTags") {
      el.breadcrumbText.textContent = "管理班別／組別標籤";
      stopClock();
      renderManageTagsList();
    } else if (view === "benchmarks") {
      el.breadcrumbText.textContent = "歷年比賽成績庫";
      stopClock();
      setupBenchmarksPage(opts.preselectEventId || null, opts.focusCompKey || null, opts.focusBmId || null);
    } else if (view === "benchmarkEditor") {
      el.breadcrumbText.textContent = opts.editBenchmarkId ? "編輯比賽成績" : "新增比賽成績";
      stopClock();
      setupBenchmarkEditorPage(opts.editBenchmarkId || null, opts.preselectEventId || null, opts.defaultStudent || null);
    } else if (view === "opponents") {
      el.breadcrumbText.textContent = "對手與繩會查詢";
      stopClock();
      if (opts.preserveOpponentsState) {
        renderOpponentsPage();
      } else {
        setupOpponentsPage(opts.initialTeam || "", opts.initialQuery || "");
      }
    } else if (view === "data") {
      el.breadcrumbText.textContent = "資料備份與匯出";
      stopClock();
      pendingImportPlan = null;
      el.mergePreviewCard.classList.add("hidden");
      updateOfflineStatusUI();
    }

    if (!opts.focusBmId) {
      if (typeof opts.restoreScrollY === "number") {
        const targetY = opts.restoreScrollY;
        const applyScroll = () => {
          window.scrollTo(0, targetY);
          updateScrollToTopVisibility();
        };
        applyScroll();
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(applyScroll);
        }
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
        updateScrollToTopVisibility();
      }
    }
  }

  function startClock() {
    stopClock();
    const tick = () => {
      const now = Date.now();
      if (!isTimeManuallyEdited && document.activeElement !== el.recordDateTime) {
        el.recordDateTime.value = toDatetimeLocalValue(now);
      }
    };
    tick();
    clockInterval = setInterval(tick, 5000);
  }

  function stopClock() {
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function resetRecordInputs() {
    isTimeManuallyEdited = false;
    falseStartActive = false;
    el.falseStartBtn.classList.remove("active");
    el.falseStartBtn.setAttribute("aria-pressed", "false");
    el.recordDateTime.value = toDatetimeLocalValue(Date.now());
    el.scoreInput.value = "";
    el.recordNote.value = "";
    updateFalseStartPreview();
  }

  function updateFalseStartPreview() {
    if (!falseStartActive) {
      el.falseStartPreview.classList.add("hidden");
      el.falseStartPreview.textContent = "";
      return;
    }
    const rawStr = el.scoreInput.value.trim();
    const rawVal = parseFloat(rawStr);
    el.falseStartPreview.classList.remove("hidden");
    if (rawStr !== "" && !Number.isNaN(rawVal) && rawVal >= 0) {
      const cleanRaw = roundHalf(rawVal);
      const finalVal = Math.max(0, roundHalf(cleanRaw - 10));
      el.falseStartPreview.textContent = `已按下「偷步」：原跳 ${cleanRaw} 下 − 10 下 ＝ 最終記錄 ${finalVal} 下`;
    } else {
      el.falseStartPreview.textContent = "已標記「偷步」：輸入下數後將自動扣減 10 下";
    }
  }

  // --- Shared Tag Filter Bar Renderer ---
  function renderTagFilterBar(containerEl, selectedTags, onToggleTag, onClearTags) {
    const allTags = getAllUniqueTags();
    // Prune any selected tag that no longer exists
    for (let i = selectedTags.length - 1; i >= 0; i--) {
      if (!allTags.some((t) => t.name === selectedTags[i])) {
        selectedTags.splice(i, 1);
      }
    }

    if (allTags.length === 0) {
      containerEl.innerHTML = "";
      containerEl.classList.add("hidden");
      return;
    }

    containerEl.classList.remove("hidden");
    const allActive = selectedTags.length === 0;
    const pills = [
      `<button type="button" class="tag-filter-pill ${allActive ? "active" : ""}" data-filter-all="1" style="${
        allActive ? "background:#142220;color:#fff;border-color:#142220;" : ""
      }">全部 <span class="tag-filter-count">${state.students.length}</span></button>`,
      ...allTags.map(({ name, count }) => {
        const theme = getTagTheme(name);
        const active = selectedTags.includes(name);
        return `
          <button
            type="button"
            class="tag-filter-pill ${active ? "active" : ""}"
            data-filter-tag="${escapeHtml(name)}"
            style="background:${theme.bg};color:${theme.text};border-color:${theme.border};"
          >
            ${active ? "✓ " : ""}${escapeHtml(name)}
            <span class="tag-filter-count">${count}</span>
          </button>
        `;
      }),
    ];

    containerEl.innerHTML = pills.join("");
    containerEl.onclick = (e) => {
      const allBtn = e.target.closest("[data-filter-all]");
      if (allBtn) {
        onClearTags();
        return;
      }
      const tagBtn = e.target.closest("[data-filter-tag]");
      if (tagBtn) {
        onToggleTag(tagBtn.getAttribute("data-filter-tag"));
      }
    };
  }

  // --- Render View 1: Students ---
  function renderStudentsView() {
    renderTagFilterBar(
      el.tagFilterBar,
      nav.selectedTags,
      (tag) => {
        const idx = nav.selectedTags.indexOf(tag);
        if (idx >= 0) nav.selectedTags.splice(idx, 1);
        else nav.selectedTags.push(tag);
        renderStudentsView();
      },
      () => {
        nav.selectedTags = [];
        renderStudentsView();
      }
    );

    const query = el.studentSearchInput.value || "";
    const list = filterStudentsByQueryAndTags(query, nav.selectedTags);
    const sortMode = (state.settings && state.settings.studentSort) || "todayClass";
    if (el.studentSortSelect) el.studentSortSelect.value = sortMode;

    const todayWeekday = new Date().getDay();
    const todayInfoMap = new Map();
    const latestTsMap = new Map();
    for (const s of list) {
      todayInfoMap.set(s.id, getStudentTodayClassInfo(s, todayWeekday));
      const recs = getStudentTotalRecords(s.id);
      latestTsMap.set(s.id, recs.length ? Math.max(...recs.map((r) => r.ts)) : 0);
    }

    const sortedList = list.slice().sort((a, b) => {
      if (sortMode === "todayClass") {
        const ta = todayInfoMap.get(a.id);
        const tb = todayInfoMap.get(b.id);
        if (Boolean(ta) !== Boolean(tb)) return ta ? -1 : 1;
        if (ta && tb) {
          const cmpTime = (ta.earliestTime || "99:99").localeCompare(tb.earliestTime || "99:99");
          if (cmpTime !== 0) return cmpTime;
        }
        return (latestTsMap.get(b.id) || 0) - (latestTsMap.get(a.id) || 0) || a.name.localeCompare(b.name, "zh-Hant");
      }
      if (sortMode === "recent") {
        return (latestTsMap.get(b.id) || 0) - (latestTsMap.get(a.id) || 0) || a.name.localeCompare(b.name, "zh-Hant");
      }
      if (sortMode === "name") {
        return a.name.localeCompare(b.name, "zh-Hant");
      }
      if (sortMode === "age") {
        const aa = calculateAge(a.birthday);
        const ab = calculateAge(b.birthday);
        if (aa === null && ab === null) return a.name.localeCompare(b.name, "zh-Hant");
        if (aa === null) return 1;
        if (ab === null) return -1;
        return aa - ab || a.name.localeCompare(b.name, "zh-Hant");
      }
      return 0;
    });

    const filterNote =
      sortedList.length !== state.students.length
        ? `顯示 ${sortedList.length} / ${state.students.length} 位學生`
        : `共 ${state.students.length} 位學生`;
    el.studentCountPill.textContent = filterNote;

    if (state.students.length === 0) {
      el.studentsGrid.innerHTML = "";
      el.studentsEmpty.classList.remove("hidden");
      return;
    }

    el.studentsEmpty.classList.add("hidden");

    const layoutMode = (state.settings && state.settings.studentLayout) || "list";
    el.studentsGrid.classList.toggle("layout-cards", layoutMode === "grid");

    if (sortedList.length === 0) {
      el.studentsGrid.innerHTML = `<div class="empty-inline">沒有符合目前搜尋或標籤篩選條件的學生</div>`;
      return;
    }

    if (layoutMode === "grid") {
      el.studentsGrid.innerHTML = sortedList
        .map((s) => {
          const genderTheme = getStudentTileTheme(s);
          const todayInfo = todayInfoMap.get(s.id);
          const elig = getStudentHkrsaEligibility(s);
          const gLabel = formatGender(s.gender);
          const age = calculateAge(s.birthday);
          const bioParts = [];
          if (gLabel) bioParts.push(gLabel);
          if (age !== null) bioParts.push(`${age}歲`);
          const bioText = bioParts.join(" · ");
          const tags = s.tags || [];
          const tagsHtml = tags.length
            ? `<div class="student-tile-tags">${tags
                .slice(0, 2)
                .map((t) => {
                  const th = getTagTheme(t);
                  return `<span class="student-tile-tag" style="background:${th.bg};color:${th.text};border-color:${th.border};">${escapeHtml(
                    t
                  )}</span>`;
                })
                .join("")}${
                tags.length > 2
                  ? `<span class="student-tile-tag" style="background:rgba(148,163,184,0.2);color:var(--text-muted);">+${
                      tags.length - 2
                    }</span>`
                  : ""
              }</div>`
            : "";
          const cornerIcons = [
            todayInfo ? `<span title="今日上堂">📅</span>` : "",
            elig.tier === "elite" ? `<span title="港隊／精英">👑</span>` : elig.tier === "challenge" ? `<span title="挑戰組">⚡</span>` : "",
          ]
            .filter(Boolean)
            .join("");
          const tileStyle = `--tile-bg:${genderTheme.bg};--tile-border:${genderTheme.border};--tile-text:${genderTheme.text};--tile-dark-bg:${genderTheme.darkBg};--tile-dark-border:${genderTheme.darkBorder};`;

          return `
            <article class="student-card is-tile ${todayInfo ? "is-today-class" : ""}" data-student-id="${s.id}" style="${tileStyle}" tabindex="0" role="button" aria-label="進入學生 ${escapeHtml(s.name)}">
              ${cornerIcons ? `<div class="student-tile-badges">${cornerIcons}</div>` : ""}
              <h3 class="student-tile-name">${escapeHtml(s.name)}</h3>
              <div class="avatar student-tile-avatar" style="background:${getStudentAvatarBg(s)}">${renderAvatarInner(s)}</div>
              ${bioText ? `<div class="student-tile-sub">${escapeHtml(bioText)}</div>` : ""}
              ${tagsHtml}
            </article>
          `;
        })
        .join("");
      return;
    }

    el.studentsGrid.innerHTML = sortedList
      .map((s) => {
        const recs = getStudentTotalRecords(s.id).sort((a, b) => b.ts - a.ts);
        const latest = recs[0];
        const latestInfo = latest
          ? `最近：${formatShortDate(latest.ts)} (${escapeHtml(getEvent(latest.eventId)?.name || "項目")})`
          : "尚未有訓練紀錄";
        const firstTag = (s.tags || [])[0];
        const accentStyle = firstTag ? `style="border-left:4px solid ${getTagTheme(firstTag).accent};"` : "";
        const todayInfo = todayInfoMap.get(s.id);
        const todayPill = todayInfo
          ? `<span class="today-class-pill">📅 今日${todayInfo.earliestTime ? ` ${escapeHtml(todayInfo.earliestTime)}` : "上堂"}</span>`
          : "";

        return `
          <article class="student-card ${todayInfo ? "is-today-class" : ""}" data-student-id="${s.id}" ${accentStyle} tabindex="0" role="button" aria-label="進入學生 ${escapeHtml(s.name)}">
            <button type="button" class="student-card-edit-btn" data-edit-stu="${s.id}" title="編輯資料／頭像／標籤" aria-label="編輯學生 ${escapeHtml(s.name)}">✎</button>
            <div class="student-card-top">
              <div class="avatar" style="background:${getStudentAvatarBg(s)}">${renderAvatarInner(s)}</div>
              <div>
                <h3 class="student-card-name">${escapeHtml(s.name)}</h3>
                <div class="student-meta-row">
                  ${todayPill}
                  ${renderBioPillHtml(s)}
                  ${renderEligibilityPillHtml(s, true)}
                  ${renderTagsListHtml(s.tags)}
                </div>
              </div>
            </div>
            <div class="student-card-stats">
              <span>${latestInfo} · ${recs.length} 筆</span>
              <span class="card-arrow">揀選項目 →</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // --- Render View 2: Student Events ---
  function renderEventsView() {
    const s = getStudent(nav.studentId);
    if (!s) return;

    el.activeStudentAvatar.style.background = getStudentAvatarBg(s);
    el.activeStudentAvatar.innerHTML = renderAvatarInner(s);
    el.activeStudentName.textContent = s.name;

    const gLabel = formatGender(s.gender);
    const age = calculateAge(s.birthday);
    if (gLabel || age !== null) {
      const parts = [];
      if (gLabel) parts.push(gLabel);
      if (age !== null) parts.push(`${age} 歲`);
      if (s.birthday) parts.push(`生日 ${formatBirthdayDisplay(s.birthday)}`);
      el.activeStudentBio.textContent = parts.join(" · ");
      el.activeStudentBio.className = `bio-pill ${s.gender === "M" ? "gender-m" : s.gender === "F" ? "gender-f" : ""}`;
    } else {
      el.activeStudentBio.className = "bio-pill hidden";
    }

    el.activeStudentTags.innerHTML = renderTagsListHtml(s.tags);

    if (el.activeStudentEligibility) {
      const elig = getStudentHkrsaEligibility(s);
      if (elig.tier === "elite") {
        el.activeStudentEligibility.textContent = `👑 港隊／精英（至${elig.validUntil}）`;
        el.activeStudentEligibility.className = "eligibility-pill tier-elite";
      } else if (elig.tier === "challenge") {
        el.activeStudentEligibility.textContent = `⚡ 挑戰組（至${elig.validUntil}）`;
        el.activeStudentEligibility.className = "eligibility-pill tier-challenge";
      } else {
        el.activeStudentEligibility.textContent = "";
        el.activeStudentEligibility.className = "eligibility-pill hidden";
      }
    }

    renderStudentRecommendations(s);
    renderStudentAchievements(s);

    const layoutMode = (state.settings && state.settings.studentLayout) || "list";
    el.eventsGrid.classList.toggle("layout-cards", layoutMode === "grid");

    el.eventsGrid.innerHTML = state.events
      .map((ev, evIdx) => {
        const recs = getRecordsChronological(s.id, ev.id);
        const count = recs.length;
        const latest = count > 0 ? recs[count - 1] : null;
        const prev = count > 1 ? recs[count - 2] : null;
        const pb = count > 0 ? Math.max(...recs.map((r) => r.count)) : null;
        const delta = latest && prev ? roundHalf(latest.count - prev.count) : null;

        if (layoutMode === "grid") {
          const lightTheme = GROUP_PALETTE[evIdx % GROUP_PALETTE.length];
          const darkTint = DARK_TILE_TINTS[evIdx % DARK_TILE_TINTS.length];
          const tileStyle = `--tile-bg:${lightTheme.bg};--tile-border:${lightTheme.border};--tile-text:${lightTheme.text};--tile-dark-bg:${darkTint.bg};--tile-dark-border:${darkTint.border};`;
          return `
            <article class="event-card is-tile" data-event-id="${ev.id}" style="${tileStyle}" tabindex="0" role="button">
              <div class="event-tile-head">
                <h3 class="event-tile-title">${escapeHtml(ev.name)}</h3>
                <span class="event-count-badge">${count} 次</span>
              </div>
              <div class="event-tile-score-wrap">
                <div>
                  <span class="event-tile-score">${latest ? latest.count : "--"}</span>
                  ${latest ? `<span class="event-tile-unit">下</span>` : `<span class="event-tile-unit">未記錄</span>`}
                </div>
                ${latest ? formatDeltaBadge(delta) : ""}
              </div>
              <div class="event-tile-foot">
                <span>${pb !== null ? `PB ${pb}` : "點擊記錄"}</span>
                <span>${latest ? formatShortDate(latest.ts) : "進入 →"}</span>
              </div>
            </article>
          `;
        }

        return `
          <article class="event-card" data-event-id="${ev.id}" tabindex="0" role="button">
            <div>
              <div class="event-card-head">
                <h3 class="event-card-title">${escapeHtml(ev.name)}</h3>
                <span class="event-count-badge">${count} 次</span>
              </div>
              <div class="event-metrics" style="margin-top:10px;">
                <div>
                  <span class="event-latest-score">${latest ? latest.count : "--"}</span>
                  ${latest ? `<span class="event-latest-unit">下</span>` : `<span class="event-latest-unit">未記錄</span>`}
                </div>
                <div>${latest ? formatDeltaBadge(delta) : ""}</div>
              </div>
            </div>
            <div class="event-footer">
              <span>${pb !== null ? `最佳 PB：${pb} 下` : "點擊立即記錄"}</span>
              <span>${latest ? formatShortDate(latest.ts) : "進入 →"}</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderStudentRecommendations(student) {
    if (!el.studentRecommendCard) return;
    if (state.benchmarks.length === 0) {
      el.studentRecommendCard.className = "recommend-card hidden";
      el.studentRecommendCard.innerHTML = "";
      return;
    }

    const age = calculateAge(student.birthday);
    const gender = student.gender || "";
    if (age === null || !gender) {
      el.studentRecommendCard.className = "recommend-card";
      el.studentRecommendCard.innerHTML = `
        <div class="recommend-head">
          <h2>🏆 參賽奪獎推介</h2>
          <button type="button" class="secondary-btn" data-rec-edit-bio="1" style="padding:6px 12px;font-size:0.84rem;">設定性別與生日</button>
        </div>
        <div class="muted-text">填寫學生的性別及出生日期後，系統會自動按歷年同齡組別成績，推介可奪頭三的比賽與項目。</div>
      `;
      return;
    }

    const podiumRecs = [];

    for (const ev of state.events) {
      const recs = getRecordsChronological(student.id, ev.id);
      if (recs.length === 0) continue;
      const pb = Math.max(...recs.map((r) => r.count));
      const matched = getMatchingBenchmarks(student, ev.id, false);
      for (const bm of matched) {
        const evalRes = evaluateScoreAgainstBenchmark(pb, bm);
        if (!evalRes || evalRes.equivRank > 3) continue;
        const divisionText = formatBenchmarkDivisionLabel(bm, true);
        const thirdScore = evalRes.third ? evalRes.third.score : evalRes.first.score;

        podiumRecs.push({
          ev,
          bm,
          pb,
          evalRes,
          divisionText,
          thirdScore,
          margin: roundHalf(pb - thirdScore),
        });
      }
    }

    if (podiumRecs.length > 0) {
      podiumRecs.sort((a, b) => a.evalRes.equivRank - b.evalRes.equivRank || b.bm.year - a.bm.year || b.margin - a.margin);
      el.studentRecommendCard.className = "recommend-card has-podium";
      el.studentRecommendCard.innerHTML = `
        <div class="recommend-head">
          <h2>🏆 參賽奪獎推介</h2>
          <span class="recommend-count-badge">推介 ${podiumRecs.length} 項</span>
        </div>
        <div class="recommend-list">
          ${podiumRecs
            .map((item) => {
              const r = item.evalRes.equivRank;
              const medal = r === 1 ? "🥇" : r === 2 ? "🥈" : "🥉";
              return `
                <button type="button" class="recommend-item is-podium" data-rec-event-id="${item.ev.id}">
                  <div class="recommend-item-top">
                    <span class="rec-event-name">${escapeHtml(item.ev.name)}</span>
                    <span class="rec-medal-pill rank-${r}">${medal} 預計第 ${r} 名</span>
                  </div>
                  <div class="rec-comp-line">${item.bm.year}年 ${escapeHtml(item.bm.competitionName)}（${escapeHtml(
                item.divisionText
              )}）</div>
                  <div class="rec-score-line">PB <strong>${item.pb} 下</strong> · 頭三門檻 ${item.thirdScore} 下</div>
                </button>
              `;
            })
            .join("")}
        </div>
      `;
    } else {
      el.studentRecommendCard.className = "recommend-card";
      el.studentRecommendCard.innerHTML = `
        <div class="recommend-head">
          <h2>🏆 參賽奪獎推介</h2>
          <span class="muted-text" style="font-size:0.86rem;">暫時未有比賽合適</span>
        </div>
      `;
    }
  }

  function renderStudentAchievements(student) {
    if (!el.studentAchievementsCard) return;
    const list = (student.achievements || [])
      .slice()
      .sort((a, b) => b.year - a.year || b.createdAt - a.createdAt);

    const listHtml =
      list.length === 0
        ? `<div class="muted-text" style="font-size:0.84rem;">未有參賽或獲獎紀錄。如學生曾於 HKRSA 分齡賽、精英賽（港隊選拔賽）獲獎或入選港隊，新增後會自動套用挑戰組規則。</div>`
        : `<div class="achievements-list">${list
            .map((ach) => {
              const meta = getAchievementCategoryMeta(ach.category);
              const st = getAchievementRuleStatus(ach);
              const titleText = ach.category === "other" ? ach.customName || "其他比賽" : meta.shortLabel;
              const rowCls =
                st.active && st.effect === "elite"
                  ? "achievement-row is-active-elite"
                  : st.active && st.effect === "challenge"
                  ? "achievement-row is-active-rule"
                  : "achievement-row";
              const ruleTag = st.statusText
                ? `<span class="achievement-rule-tag${st.effect === "elite" ? " is-elite" : ""}${
                    st.expired ? " is-expired" : ""
                  }">${escapeHtml(st.statusText)}</span>`
                : "";
              return `
                <div class="${rowCls}">
                  <div class="achievement-main">
                    <div class="achievement-title">
                      <span class="achievement-year-pill">${ach.year}</span>
                      <span>${escapeHtml(titleText)}</span>
                      ${ruleTag}
                    </div>
                    ${ach.note ? `<div class="achievement-note">${escapeHtml(ach.note)}</div>` : ""}
                  </div>
                  <div class="row-actions">
                    <button type="button" class="mini-btn" data-edit-ach="${escapeHtml(ach.id)}">編輯</button>
                    <button type="button" class="mini-btn" data-del-ach="${escapeHtml(ach.id)}">刪除</button>
                  </div>
                </div>
              `;
            })
            .join("")}</div>`;

    el.studentAchievementsCard.innerHTML = `
      <div class="achievements-head">
        <h2>🏅 參賽履歷與獲獎紀錄${list.length ? ` (${list.length})` : ""}</h2>
        <button type="button" class="secondary-btn" data-add-ach="1" style="padding:5px 11px;font-size:0.83rem;">+ 新增紀錄</button>
      </div>
      ${listHtml}
    `;
  }

  function openAchievementModal(student, existingAch = null) {
    const isEdit = Boolean(existingAch);
    const curYear = existingAch ? existingAch.year : new Date().getFullYear();
    const curCat = existingAch ? existingAch.category : "hkrsa_age_ind_top3";
    const curCustom = existingAch ? existingAch.customName || "" : "";
    const curNote = existingAch ? existingAch.note || "" : "";

    const optionsHtml = ACHIEVEMENT_CATEGORIES.map(
      (c) => `<option value="${c.id}" ${c.id === curCat ? "selected" : ""}>${escapeHtml(c.label)}</option>`
    ).join("");

    openEditModal({
      type: isEdit ? "achievement-edit" : "achievement-add",
      studentId: student.id,
      achId: existingAch ? existingAch.id : null,
      title: isEdit ? "編輯參賽／獲獎紀錄" : "新增參賽／獲獎紀錄",
      submitText: isEdit ? "儲存變更" : "新增紀錄",
      fieldsHtml: `
        <div class="field-box">
          <label class="field-label" for="editAchYear">比賽年份</label>
          <input id="editAchYear" type="number" min="1990" max="2099" value="${curYear}" required />
        </div>
        <div class="field-box">
          <label class="field-label" for="editAchCategory">比賽／資格類別（僅 HKRSA 總會賽事會觸發分齡資格規則）</label>
          <select id="editAchCategory" class="select-control">${optionsHtml}</select>
          <div id="editAchRuleHint" class="muted-text" style="font-size:0.78rem;margin-top:4px;">${escapeHtml(
            getAchievementCategoryMeta(curCat).ruleDesc
          )}</div>
        </div>
        <div id="editAchCustomWrap" class="field-box ${curCat === "other" ? "" : "hidden"}">
          <label class="field-label" for="editAchCustomName">比賽名稱</label>
          <input id="editAchCustomName" type="text" maxlength="60" placeholder="例如：東區跳繩錦標賽、全港學界賽" value="${escapeHtml(
            curCustom
          )}" />
        </div>
        <div class="field-box">
          <label class="field-label" for="editAchNote">名次／詳情備註（選填）</label>
          <input id="editAchNote" type="text" maxlength="80" placeholder="例如：總成績亞軍、30秒單車步第1名" value="${escapeHtml(
            curNote
          )}" />
        </div>
      `,
    });
  }

  // --- Render View 3: Event Detail + Chart + Comparison + History ---
  function renderDetailView() {
    const s = getStudent(nav.studentId);
    const ev = getEvent(nav.eventId);
    if (!s || !ev) return;

    el.detailStudentLabel.innerHTML = `${escapeHtml(s.name)} ${renderBioPillHtml(s)} ${renderTagsListHtml(s.tags)}`;
    el.detailEventName.textContent = ev.name;

    // Quick switchers (Student + Event)
    el.quickSwitchStudent.innerHTML = state.students
      .map((stu) => `<option value="${stu.id}" ${stu.id === s.id ? "selected" : ""}>${escapeHtml(stu.name)}</option>`)
      .join("");

    el.quickSwitchEvent.innerHTML = state.events
      .map((item) => `<option value="${item.id}" ${item.id === ev.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`)
      .join("");

    const allRecs = getRecordsChronological(s.id, ev.id);
    const n = allRecs.length;

    // KPI Stats
    if (n === 0) {
      el.statLatest.textContent = "--";
      el.statLatestDate.textContent = "尚無紀錄";
      el.statDelta.textContent = "--";
      el.statDelta.className = "stat-value";
      el.statDeltaLabel.textContent = "需至少 2 筆紀錄";
      el.statBest.textContent = "--";
      el.statBestDate.textContent = "--";
      el.statAvg.textContent = "--";
      el.statCount.textContent = "共 0 次練習";
    } else {
      const latest = allRecs[n - 1];
      el.statLatest.textContent = `${latest.count} 下`;
      el.statLatestDate.textContent = `${formatDate(latest.ts)} ${formatTime(latest.ts)}`;

      if (n >= 2) {
        const prev = allRecs[n - 2];
        const diff = roundHalf(latest.count - prev.count);
        el.statDelta.textContent = diff > 0 ? `+${diff} 下` : diff < 0 ? `${diff} 下` : "0 下 (持平)";
        el.statDelta.className = `stat-value ${diff > 0 ? "up" : diff < 0 ? "down" : ""}`;
        el.statDeltaLabel.textContent = diff > 0 ? "比前一次進步" : diff < 0 ? "比前一次退步" : "與前一次相同";
      } else {
        el.statDelta.textContent = "首次";
        el.statDelta.className = "stat-value";
        el.statDeltaLabel.textContent = "再記錄一次即可對比";
      }

      let bestRec = allRecs[0];
      let sum = 0;
      for (const r of allRecs) {
        sum += r.count;
        if (r.count > bestRec.count) bestRec = r;
      }
      el.statBest.textContent = `${bestRec.count} 下`;
      el.statBestDate.textContent = `${formatDate(bestRec.ts)} 達成`;
      el.statAvg.textContent = `${Math.round((sum / n) * 10) / 10} 下`;
      el.statCount.textContent = `共 ${n} 次練習`;
    }

    const filteredRecs = filterRecordsByRange(allRecs, nav.range);
    renderLineChart(filteredRecs, allRecs, s, ev);
    renderBenchmarkComparison(s, ev, allRecs);
    renderHistoryTable(allRecs);
  }

  function filterRecordsByRange(allRecs, range) {
    if (range === "10") return allRecs.slice(-10);
    if (range === "90d" || range === "30d") {
      const days = range === "90d" ? 90 : 30;
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      return allRecs.filter((r) => r.ts >= cutoff);
    }
    return allRecs;
  }

  // --- SVG Line Chart (with optional Competition Reference Lines) ---
  function renderLineChart(records, allRecs, student, ev) {
    const svg = el.trendChartSvg;
    el.chartTooltip.classList.add("hidden");

    const hasAge = student && calculateAge(student.birthday) !== null;
    const matchedBenchmarks =
      student && ev ? getMatchingBenchmarks(student, ev.id, !hasAge && el.showAllBenchmarksToggle.checked) : [];
    const showRef = el.showBenchmarkLines.checked && matchedBenchmarks.length > 0 && (hasAge || el.showAllBenchmarksToggle.checked);
    el.chartRefToggleWrap.classList.toggle("hidden", matchedBenchmarks.length === 0);

    if (!records || records.length === 0) {
      svg.innerHTML = "";
      svg.classList.add("hidden");
      el.chartEmpty.classList.remove("hidden");
      el.chartEmpty.textContent =
        allRecs.length === 0
          ? "輸入第 1 筆下數後，這裡就會開始繪製你的成績走勢與進步折線圖。"
          : "此篩選時間範圍內暫無紀錄，請切換回「全部」查看。";
      return;
    }

    svg.classList.remove("hidden");
    el.chartEmpty.classList.add("hidden");

    const width = Math.max(320, el.chartContainer.clientWidth - 20 || 640);
    const height = 290;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const padLeft = 46;
    const padRight = 24;
    const padTop = 28;
    const padBottom = 42;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Build reference lines from latest matched benchmark (1st place & 3rd/last place)
    const refLines = [];
    if (showRef) {
      const topBm = matchedBenchmarks[0];
      const sorted = topBm.results.slice().sort((a, b) => a.rank - b.rank);
      if (sorted[0]) {
        refLines.push({
          score: sorted[0].score,
          color: "#d97706",
          label: `${topBm.year} ${topBm.competitionName} 第1名 (${sorted[0].score})`,
        });
      }
      const bronze = sorted.find((r) => r.rank === 3) || (sorted.length > 1 ? sorted[sorted.length - 1] : null);
      if (bronze && bronze.score !== sorted[0].score) {
        refLines.push({
          score: bronze.score,
          color: "#4f46e5",
          label: `${topBm.year} ${topBm.competitionName} 第${bronze.rank}名 (${bronze.score})`,
        });
      }
    }

    const counts = records.map((r) => r.count);
    const allScaleVals = [...counts, ...refLines.map((rl) => rl.score)];
    const pbCount = Math.max(...allRecs.map((r) => r.count));
    let minVal = Math.min(...allScaleVals);
    let maxVal = Math.max(...allScaleVals);

    if (minVal === maxVal) {
      minVal = Math.max(0, minVal - 10);
      maxVal = maxVal + 10;
    } else {
      const span = maxVal - minVal;
      minVal = Math.max(0, Math.floor(minVal - span * 0.16));
      maxVal = Math.ceil(maxVal + span * 0.16);
    }
    if (maxVal === minVal) maxVal = minVal + 10;

    const deltaById = new Map();
    for (let i = 0; i < allRecs.length; i++) {
      deltaById.set(allRecs[i].id, i > 0 ? roundHalf(allRecs[i].count - allRecs[i - 1].count) : null);
    }

    const yForVal = (val) => {
      const ratio = (val - minVal) / (maxVal - minVal);
      return padTop + plotH - ratio * plotH;
    };

    const points = records.map((r, idx) => {
      const x =
        records.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (records.length - 1)) * plotW;
      const y = yForVal(r.count);
      const delta = deltaById.get(r.id);
      return { r, x, y, delta, isPb: r.count === pbCount };
    });

    // Horizontal grid lines
    const isDarkTheme = document && document.documentElement && document.documentElement.dataset.theme === "dark";
    const gridStroke = isDarkTheme ? "#25344d" : "#e5ecea";
    const axisTextFill = isDarkTheme ? "#94a3b8" : "#64748b";
    const gridSteps = 4;
    const fineScale = maxVal - minVal <= 8;
    let gridMarkup = "";
    for (let i = 0; i <= gridSteps; i++) {
      const t = i / gridSteps;
      const y = padTop + plotH - t * plotH;
      const rawTick = minVal + t * (maxVal - minVal);
      const val = fineScale ? Math.round(rawTick * 2) / 2 : Math.round(rawTick);
      gridMarkup += `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${gridStroke}" stroke-dasharray="${i === 0 ? "0" : "4 4"}" stroke-width="1" />
        <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="${axisTextFill}">${val}</text>
      `;
    }

    // Competition Reference Lines
    let refLinesMarkup = "";
    refLines.forEach((rl) => {
      const y = yForVal(rl.score);
      refLinesMarkup += `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="${rl.color}" stroke-width="1.6" stroke-dasharray="6 4" opacity="0.85" />
        <text x="${width - padRight}" y="${(y - 5).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" fill="${rl.color}">${escapeHtml(rl.label)}</text>
      `;
    });

    const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : "";

    let segmentMarkup = "";
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const segColor =
        curr.r.count > prev.r.count
          ? "#15803d"
          : curr.r.count < prev.r.count
          ? "#dc2626"
          : "#0f766e";
      segmentMarkup += `<line x1="${prev.x.toFixed(1)}" y1="${prev.y.toFixed(1)}" x2="${curr.x.toFixed(1)}" y2="${curr.y.toFixed(1)}" stroke="${segColor}" stroke-width="3" stroke-linecap="round" />`;
    }

    const maxXLabels = Math.max(2, Math.floor(plotW / 62));
    const xLabelStep = Math.max(1, Math.ceil(points.length / maxXLabels));
    const sameDayMap = new Map();
    points.forEach((p) => {
      const dStr = formatShortDate(p.r.ts);
      sameDayMap.set(dStr, (sameDayMap.get(dStr) || 0) + 1);
    });

    let xLabelsMarkup = "";
    points.forEach((p, idx) => {
      if (idx === 0 || idx === points.length - 1 || idx % xLabelStep === 0) {
        const dStr = formatShortDate(p.r.ts);
        const label = sameDayMap.get(dStr) > 1 ? `${dStr} ${formatTime(p.r.ts)}` : dStr;
        xLabelsMarkup += `<text x="${p.x.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="11" fill="${axisTextFill}">${escapeHtml(label)}</text>`;
      }
    });

    const showAllValueLabels = points.length <= 16;
    const labelStep = Math.max(1, Math.ceil(points.length / 12));

    let pointsMarkup = "";
    points.forEach((p, idx) => {
      const fill =
        p.delta === null ? "#0f766e" : p.delta > 0 ? "#15803d" : p.delta < 0 ? "#dc2626" : "#0f766e";
      const showVal = showAllValueLabels || idx === points.length - 1 || idx % labelStep === 0 || p.isPb;
      const pbRing = p.isPb
        ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8.5" fill="none" stroke="#eab308" stroke-width="2.5" />`
        : "";
      const valText = showVal
        ? `<text x="${p.x.toFixed(1)}" y="${(p.y - 13).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1e293b">${p.r.count}</text>`
        : "";

      pointsMarkup += `
        <g class="chart-point" data-idx="${idx}" style="cursor:pointer;">
          ${pbRing}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${fill}" stroke="#ffffff" stroke-width="2" />
          ${valText}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="16" fill="transparent" />
        </g>
      `;
    });

    svg.innerHTML = `
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0f766e" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#0f766e" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      ${gridMarkup}
      ${areaPath ? `<path d="${areaPath}" fill="url(#areaGrad)" />` : ""}
      ${refLinesMarkup}
      ${segmentMarkup}
      ${xLabelsMarkup}
      ${pointsMarkup}
    `;

    const pointEls = svg.querySelectorAll(".chart-point");
    pointEls.forEach((g) => {
      const idx = Number(g.getAttribute("data-idx"));
      const pt = points[idx];
      const showTip = () => {
        const deltaStr =
          pt.delta === null
            ? "首次紀錄"
            : pt.delta > 0
            ? `<span style="color:#86efac">較上次 +${pt.delta} 下 (進步)</span>`
            : pt.delta < 0
            ? `<span style="color:#fca5a5">較上次 ${pt.delta} 下 (退步)</span>`
            : "較上次 持平";
        const pbBadge = pt.isPb ? ` <span style="color:#fde047">★ 最佳 PB</span>` : "";
        const fsBadge = pt.r.falseStart ? ` <span style="color:#fca5a5">(偷步 -10)</span>` : "";
        const noteLine = pt.r.note ? `<div style="color:#cbd5e1;margin-top:2px;">備註：${escapeHtml(pt.r.note)}</div>` : "";
        el.chartTooltip.innerHTML = `
          <div><strong>${pt.r.count} 下</strong>${pbBadge}${fsBadge}</div>
          <div>${formatDate(pt.r.ts)} ${formatTime(pt.r.ts)}</div>
          <div>${deltaStr}</div>
          ${noteLine}
        `;
        const leftPct = Math.min(86, Math.max(14, (pt.x / width) * 100));
        el.chartTooltip.style.left = `${leftPct}%`;
        el.chartTooltip.style.top = `${Math.max(52, pt.y)}px`;
        el.chartTooltip.classList.remove("hidden");
      };
      g.addEventListener("mouseenter", showTip);
      g.addEventListener("click", (e) => {
        e.stopPropagation();
        showTip();
      });
    });

    svg.onmouseleave = () => el.chartTooltip.classList.add("hidden");
  }

  // --- Render Competition Comparison Card ---
  function renderBenchmarkComparison(student, ev, allRecs) {
    const age = calculateAge(student.birthday);
    const gender = student.gender || "";
    const showAll = el.showAllBenchmarksToggle.checked;
    const elig = getStudentHkrsaEligibility(student);

    const allEventBenchmarks = getMatchingBenchmarks(student, ev.id, true);
    const matched = getMatchingBenchmarks(student, ev.id, showAll);

    const latest = allRecs.length ? allRecs[allRecs.length - 1] : null;
    const pb = allRecs.length ? Math.max(...allRecs.map((r) => r.count)) : null;
    const metHkTeamStds = getMetHkTeamStandards(student, ev, pb);

    if (age !== null && gender) {
      const tierLabel =
        elig.tier === "elite"
          ? " · 港隊／精英個人級別"
          : elig.tier === "challenge"
          ? ` · 挑戰組（至${elig.validUntil}）`
          : "";
      el.compareSubtitle.textContent = showAll
        ? `目前顯示「${ev.name}」所有年齡／性別／級別組別的歷年比賽成績`
        : `自動配對：${age} 歲・${formatDivisionGender(gender)}${tierLabel}（${ev.name}）`;
    } else {
      el.compareSubtitle.textContent = `設定學生性別與出生日期後，可自動配對同齡同組別的歷年比賽成績`;
    }

    el.compareSummaryBanner.classList.add("hidden");

    const charterBannerHtml =
      metHkTeamStds.length > 0
        ? `
          <div class="charter-compare-banner">
            ${metHkTeamStds
              .map((std) => {
                const diff = roundHalf(pb - std.qualifyingScore);
                return `
                  <div class="charter-compare-row">
                    <span>🇭🇰 <strong>${escapeHtml(std.label)}</strong> 選拔達標線 <strong>${std.qualifyingScore} 下</strong></span>
                    <span class="charter-qual-pill is-met">✓ 已達標 (${diff > 0 ? `+${diff}` : "剛好"} 下)</span>
                  </div>
                `;
              })
              .join("")}
          </div>
        `
        : "";

    const eliteNoteHtml =
      !showAll && elig.tier === "elite"
        ? `<div class="compare-eligibility-note">👑 此學生目前為 HKRSA 港隊／精英個人級別（至 ${elig.validUntil} 年），已自動隱藏不可報名的全港分齡賽組別；如需分數參考可勾選上方「顯示全部組別」。</div>`
        : "";

    // If missing birthday or gender and not showing all
    if (!showAll && (age === null || !gender)) {
      el.compareList.innerHTML = `
        <div class="compare-prompt">
          <span>尚未設定「${escapeHtml(student.name)}」的${age === null ? "出生日期" : ""}${
        age === null && !gender ? "及" : ""
      }${!gender ? "性別" : ""}，因此未能自動配對同齡比賽組別。</span>
          <button type="button" class="secondary-btn" id="quickSetBioBtn">立即設定性別與生日</button>
        </div>
      `;
      const btn = document.getElementById("quickSetBioBtn");
      if (btn) btn.addEventListener("click", () => goTo("studentForm", { editStudentId: student.id }));
      return;
    }

    if (allEventBenchmarks.length === 0) {
      el.compareList.innerHTML = `${charterBannerHtml}${eliteNoteHtml}
        <div class="compare-prompt">
          <span>尚未輸入「${escapeHtml(ev.name)}」的歷年比賽成績。新增後即可即時比較學生能否追上比賽水準！</span>
          <button type="button" class="secondary-btn" id="quickAddBmInlineBtn">+ 輸入此項目比賽成績</button>
        </div>
      `;
      const btn = document.getElementById("quickAddBmInlineBtn");
      if (btn) btn.addEventListener("click", () => goTo("benchmarkEditor", { preselectEventId: ev.id }));
      return;
    }

    if (matched.length === 0) {
      el.compareList.innerHTML = `${charterBannerHtml}${eliteNoteHtml}
        <div class="compare-prompt">
          <span>目前比賽成績庫未有符合「${age} 歲 ${formatDivisionGenderWithTier(
        gender,
        elig.tier === "challenge" ? "challenge" : "normal"
      )}」的「${escapeHtml(ev.name)}」比賽紀錄（此項目共有 ${allEventBenchmarks.length} 筆其他組別資料）。</span>
          <button type="button" class="secondary-btn" id="quickAddMatchedBmBtn">+ 新增此組別比賽成績</button>
        </div>
      `;
      const btn = document.getElementById("quickAddMatchedBmBtn");
      if (btn) btn.addEventListener("click", () => goTo("benchmarkEditor", { preselectEventId: ev.id, defaultStudent: student }));
      return;
    }

    if (pb !== null) {
      const latestBm = matched[0];
      const pbEval = evaluateScoreAgainstBenchmark(pb, latestBm);
      const latestEval = evaluateScoreAgainstBenchmark(latest.count, latestBm);
      if (pbEval) {
        el.compareSummaryBanner.className = `compare-summary ${pbEval.verdictClass}`;
        el.compareSummaryBanner.innerHTML = `
          <div>
            <span>以個人最佳 <strong>${pb} 下</strong> 對比最新一場「${latestBm.year} ${escapeHtml(
          latestBm.competitionName
        )}」：</span>
            <strong>${pbEval.label}</strong>
          </div>
          <span style="font-size:0.84rem;opacity:0.9;">最近一次 (${latest.count} 下)：${latestEval.shortLabel}</span>
        `;
      }
    }

    el.compareList.innerHTML =
      charterBannerHtml +
      eliteNoteHtml +
      matched
        .map((bm) => {
          const sorted = bm.results.slice().sort((a, b) => b.score - a.score || a.rank - b.rank);
          const pbEval = pb !== null ? evaluateScoreAgainstBenchmark(pb, bm) : null;
          const cardKey = `cmp_${bm.id}`;
          const rankChips = renderCollapsibleRankChips(cardKey, bm.id, sorted, pb, student.name);
          const bmTier = inferBenchmarkTier(bm);

          return `
            <div class="compare-item">
              <div class="compare-item-head">
                <div class="compare-item-title">
                  <span>${bm.year}年 ${escapeHtml(bm.competitionName)}</span>
                  <span class="compare-div-badge">${escapeHtml(formatBenchmarkDivisionLabel(bm, true))} · ${sorted.length}人</span>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  ${pbEval ? `<span class="verdict-pill ${pbEval.verdictClass}">${pbEval.label}</span>` : ""}
                  ${pbEval && sorted.length >= 4 ? `<span class="percentile-pill">${pbEval.percentileText}</span>` : ""}
                </div>
              </div>
              <div class="rank-chips">${rankChips}</div>
            </div>
          `;
        })
        .join("");
  }

  // --- History Table ---
  function renderHistoryTable(allRecs) {
    if (allRecs.length === 0) {
      el.historyTableWrap.classList.add("hidden");
      el.historyEmpty.classList.remove("hidden");
      return;
    }

    el.historyTableWrap.classList.remove("hidden");
    el.historyEmpty.classList.add("hidden");

    const pbCount = Math.max(...allRecs.map((r) => r.count));
    const enriched = allRecs.map((r, i) => ({
      ...r,
      delta: i > 0 ? roundHalf(r.count - allRecs[i - 1].count) : null,
      isPb: r.count === pbCount,
    }));

    const rows = enriched.slice().reverse();

    el.historyTableBody.innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td>${formatDate(r.ts)}</td>
          <td>${formatTime(r.ts)}</td>
          <td>
            <span class="history-score">${r.count} 下</span>
            ${r.isPb ? `<span class="pb-tag">PB</span>` : ""}
            ${r.falseStart ? `<span class="fs-tag">偷步 -10</span>` : ""}
          </td>
          <td>${formatDeltaBadge(r.delta)}</td>
          <td>${r.note ? escapeHtml(r.note) : `<span class="muted-text">—</span>`}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="mini-btn" data-edit-rec="${r.id}">修改</button>
              <button type="button" class="mini-btn" data-del-rec="${r.id}">刪除</button>
            </div>
          </td>
        </tr>
      `
      )
      .join("");
  }

  // --- Render View 4: Batch Recording Mode (課堂批量記分) ---
  function renderBatchView() {
    el.batchEventSelect.innerHTML = state.events
      .map((ev) => `<option value="${ev.id}" ${ev.id === batchState.eventId ? "selected" : ""}>${escapeHtml(ev.name)}</option>`)
      .join("");

    renderTagFilterBar(
      el.batchTagFilterBar,
      batchState.selectedTags,
      (tag) => {
        const idx = batchState.selectedTags.indexOf(tag);
        if (idx >= 0) batchState.selectedTags.splice(idx, 1);
        else batchState.selectedTags.push(tag);
        renderBatchView();
      },
      () => {
        batchState.selectedTags = [];
        renderBatchView();
      }
    );

    renderBatchList();
  }

  function updateBatchFooterStats() {
    let pendingCount = 0;
    for (const [, draft] of batchState.drafts.entries()) {
      const val = parseFloat(draft.raw);
      if (draft.raw.trim() !== "" && isValidHalfStep(val)) {
        pendingCount++;
      }
    }
    el.batchSaveAllBtn.textContent = `一鍵儲存全部已填寫 (${pendingCount})`;
    el.batchSaveAllBtn.disabled = pendingCount === 0;
    el.batchSessionCounter.textContent = `本輪已記 ${batchState.savedInSession.size} 人`;
  }

  function renderBatchReportCard() {
    if (!el.batchReportCard) return;
    if (batchState.savedInSession.size === 0) {
      el.batchReportCard.classList.add("hidden");
      el.batchReportCard.innerHTML = "";
      return;
    }
    const evName = getEvent(batchState.eventId)?.name || "跳繩項目";
    const pbEntries = [];
    for (const [stuId, info] of batchState.savedInSession.entries()) {
      if (info.isPb) {
        const stu = getStudent(stuId);
        if (stu) pbEntries.push({ name: stu.name, count: info.count, pbGain: info.pbGain });
      }
    }
    el.batchReportCard.classList.remove("hidden");
    el.batchReportCard.innerHTML = `
      <div class="batch-report-head">
        <div>
          <strong>📋 本輪課堂戰報（${escapeHtml(evName)} · 已記 ${batchState.savedInSession.size} 人）</strong>
          <div class="muted-text">${
            pbEntries.length > 0
              ? `恭喜！本輪共有 ${pbEntries.length} 位同學刷新個人最佳（PB）`
              : "已記錄成績，可一鍵複製整齊戰報發送至 WhatsApp 家長群組"
          }</div>
        </div>
        <button type="button" class="primary-btn" data-copy-batch-report="1" style="padding:8px 13px;font-size:0.86rem;">📤 複製 WhatsApp 戰報</button>
      </div>
      ${
        pbEntries.length > 0
          ? `<div class="batch-report-pb-list">${pbEntries
              .map(
                (p) =>
                  `<span class="batch-pb-pill">🏆 ${escapeHtml(p.name)} ${p.count} 下${
                    p.pbGain ? ` (+${p.pbGain})` : ""
                  }</span>`
              )
              .join("")}</div>`
          : ""
      }
    `;
  }

  function renderBatchList() {
    renderBatchReportCard();
    const students = filterStudentsByQueryAndTags("", batchState.selectedTags);
    const evId = batchState.eventId;

    if (students.length === 0) {
      el.batchStudentsList.innerHTML = "";
      el.batchEmpty.classList.remove("hidden");
      updateBatchFooterStats();
      return;
    }

    el.batchEmpty.classList.add("hidden");

    const layoutMode = (state.settings && state.settings.studentLayout) || "list";
    el.batchStudentsList.classList.toggle("layout-cards", layoutMode === "grid");

    el.batchStudentsList.innerHTML = students
      .map((s) => {
        const recs = getRecordsChronological(s.id, evId);
        const latest = recs.length ? recs[recs.length - 1] : null;
        const pb = recs.length ? Math.max(...recs.map((r) => r.count)) : null;
        const refText = latest ? `上次：${latest.count} 下（PB：${pb}）` : "尚未有此項目紀錄";
        const compactRef = latest ? `上次 ${latest.count} · PB ${pb}` : "尚未有紀錄";

        const draft = batchState.drafts.get(s.id) || { raw: "", falseStart: false };
        const saved = batchState.savedInSession.get(s.id);
        const hasVal = draft.raw.trim() !== "";
        const rowClass = `batch-row ${layoutMode === "grid" ? "is-tile " : ""}${saved ? "is-saved" : hasVal ? "has-value" : ""}`;

        let finalHint = "";
        if (draft.falseStart && hasVal && !Number.isNaN(parseFloat(draft.raw))) {
          const finalScore = Math.max(0, roundHalf(parseFloat(draft.raw) - 10));
          finalHint = `<span class="fs-tag">實得 ${finalScore}</span>`;
        }

        const savedStatus = saved
          ? `<span class="batch-saved-pill">✓ 已記 ${saved.count} 下${
              saved.isPb ? " 🏆PB" : saved.delta !== null ? (saved.delta > 0 ? ` (+${saved.delta})` : saved.delta < 0 ? ` (${saved.delta})` : "") : ""
            }</span>`
          : "";

        if (layoutMode === "grid") {
          const genderTheme = getStudentTileTheme(s);
          const gLabel = formatGender(s.gender);
          const age = calculateAge(s.birthday);
          const bioParts = [];
          if (gLabel) bioParts.push(gLabel);
          if (age !== null) bioParts.push(`${age}歲`);
          const bioStr = bioParts.join(" · ");
          const tileStyle = `--tile-bg:${genderTheme.bg};--tile-border:${genderTheme.border};--tile-text:${genderTheme.text};--tile-dark-bg:${genderTheme.darkBg};--tile-dark-border:${genderTheme.darkBorder};`;
          const tags = s.tags || [];
          const tagHtml = tags.length
            ? `<div class="student-tile-tags">${tags
                .slice(0, 2)
                .map((t) => {
                  const th = getTagTheme(t);
                  return `<span class="student-tile-tag" style="background:${th.bg};color:${th.text};border-color:${th.border};">${escapeHtml(
                    t
                  )}</span>`;
                })
                .join("")}</div>`
            : "";

          return `
            <div class="${rowClass}" data-batch-stu="${s.id}" style="${tileStyle}">
              <div class="batch-tile-top">
                <div class="batch-tile-name">${escapeHtml(s.name)}</div>
                <div class="avatar batch-tile-avatar" style="background:${getStudentAvatarBg(s)}">${renderAvatarInner(s)}</div>
                ${bioStr ? `<div class="batch-tile-bio">${escapeHtml(bioStr)}</div>` : ""}
                ${tagHtml}
                <div class="batch-tile-ref">${savedStatus || compactRef}</div>
              </div>
              <div class="batch-tile-input-wrap">
                <input
                  type="number"
                  class="batch-score-input"
                  data-batch-input="${s.id}"
                  inputmode="decimal"
                  min="0"
                  max="9999"
                  step="0.5"
                  placeholder="輸入下數"
                  value="${escapeHtml(draft.raw)}"
                />
                ${finalHint}
                <div class="batch-tile-actions">
                  <button
                    type="button"
                    class="batch-fs-btn ${draft.falseStart ? "active" : ""}"
                    data-batch-fs="${s.id}"
                    title="偷步扣 10 下"
                  >偷步 -10</button>
                  <button type="button" class="primary-btn mini-save-btn" data-batch-save-one="${s.id}">記下</button>
                </div>
              </div>
            </div>
          `;
        }

        return `
          <div class="${rowClass}" data-batch-stu="${s.id}">
            <div class="batch-student-info">
              <div class="avatar" style="background:${getStudentAvatarBg(s)}">${renderAvatarInner(s)}</div>
              <div class="batch-student-meta">
                <div class="batch-student-name">
                  <span>${escapeHtml(s.name)}</span>
                  ${renderBioPillHtml(s)}
                  ${renderTagsListHtml(s.tags)}
                </div>
                <div class="batch-last-ref">${refText}</div>
              </div>
            </div>

            <div class="batch-score-box">
              <input
                type="number"
                class="batch-score-input"
                data-batch-input="${s.id}"
                inputmode="decimal"
                min="0"
                max="9999"
                step="0.5"
                placeholder="下數"
                value="${escapeHtml(draft.raw)}"
              />
              <button
                type="button"
                class="batch-fs-btn ${draft.falseStart ? "active" : ""}"
                data-batch-fs="${s.id}"
                title="偷步扣 10 下"
              >偷步 -10</button>
              ${finalHint}
            </div>

            <div class="batch-row-status">
              ${savedStatus}
              <button type="button" class="primary-btn mini-save-btn" data-batch-save-one="${s.id}">記下</button>
            </div>
          </div>
        `;
      })
      .join("");

    updateBatchFooterStats();
  }

  function saveBatchStudentRecord(studentId) {
    const draft = batchState.drafts.get(studentId);
    if (!draft || draft.raw.trim() === "") return false;
    const parsed = parseFloat(draft.raw);
    if (!isValidHalfStep(parsed)) {
      showToast("請輸入有效下數（整數或 .5）");
      return false;
    }

    const evId = batchState.eventId;
    if (!evId) return false;

    const rawCount = roundHalf(parsed);
    const count = draft.falseStart ? Math.max(0, roundHalf(rawCount - 10)) : rawCount;

    const ts = Date.now();

    const beforeRecs = getRecordsChronological(studentId, evId);
    const prevBest = beforeRecs.length ? Math.max(...beforeRecs.map((r) => r.count)) : null;
    const prevLast = beforeRecs.length ? beforeRecs[beforeRecs.length - 1].count : null;

    const rec = {
      id: uid("rec"),
      studentId,
      eventId: evId,
      count,
      ...(draft.falseStart ? { falseStart: true, rawCount } : {}),
      ts,
      note: "",
      createdAt: Date.now(),
    };

    state.records.push(rec);
    const isPb = prevBest !== null && count > prevBest;
    const pbGain = isPb ? roundHalf(count - prevBest) : 0;
    batchState.savedInSession.set(studentId, {
      count,
      prevBest,
      delta: prevLast !== null ? roundHalf(count - prevLast) : null,
      isPb,
      pbGain,
      falseStart: draft.falseStart,
    });
    batchState.drafts.delete(studentId);
    return { saved: true, studentId, count, prevBest, isPb, pbGain, falseStart: draft.falseStart };
  }

  function openBatchSummaryModal() {
    if (!el.batchSummaryModal || !el.batchSummaryModalBody) return;
    const ev = getEvent(batchState.eventId);
    const evName = ev ? ev.name : "跳繩項目";
    const entries = Array.from(batchState.savedInSession.entries())
      .map(([studentId, info]) => {
        const s = getStudent(studentId);
        return s ? { student: s, ...info } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.count - a.count || a.student.name.localeCompare(b.student.name, "zh-Hant"));

    if (entries.length === 0) return;

    // Assign standard competition tied rankings (1, 1, 3...)
    const ranked = [];
    for (let i = 0; i < entries.length; i++) {
      const rank = i > 0 && entries[i].count === entries[i - 1].count ? ranked[i - 1].rank : i + 1;
      ranked.push({ ...entries[i], rank });
    }

    const pbWinners = ranked.filter((item) => item.isPb);
    el.batchSummaryModalTitle.textContent = "🏆 今輪成績榜";

    const pbSpotlightHtml =
      pbWinners.length > 0
        ? `
          <div class="batch-pb-spotlight">
            <div class="batch-pb-spotlight-title">🔥 破紀錄！</div>
            <div class="batch-pb-chips">
              ${pbWinners
                .map(
                  (w) =>
                    `<span class="batch-pb-chip">🎉 ${escapeHtml(w.student.name)} ${w.count} 下 (+${w.pbGain})</span>`
                )
                .join("")}
            </div>
          </div>
        `
        : "";

    const rowsHtml = ranked
      .map((item) => {
        const medal = item.rank === 1 ? "🥇" : item.rank === 2 ? "🥈" : item.rank === 3 ? "🥉" : `#${item.rank}`;
        const isMedal = item.rank <= 3;
        const rowClass = `batch-rank-row${item.isPb ? " is-pb-break" : item.rank === 1 ? " is-top1" : ""}`;
        const subParts = [];
        if (item.isPb && item.prevBest !== null) {
          subParts.push(`原 PB ${item.prevBest} → 破紀錄 +${item.pbGain} 下`);
        } else if (item.delta !== null) {
          subParts.push(
            item.delta > 0 ? `較上次 +${item.delta}` : item.delta < 0 ? `較上次 ${item.delta}` : "與上次持平"
          );
        }
        if (item.falseStart) subParts.push("偷步 -10");

        return `
          <div class="${rowClass}">
            <div class="batch-rank-left">
              <span class="batch-rank-pos${isMedal ? " is-medal" : ""}">${medal}</span>
              <div class="avatar batch-rank-avatar" style="background:${getStudentAvatarBg(item.student)}">${renderAvatarInner(item.student)}</div>
              <div class="batch-rank-info">
                <div class="batch-rank-name-row">
                  <span class="batch-rank-name">${escapeHtml(item.student.name)}</span>
                  ${item.isPb ? `<span class="batch-pb-badge">🔥 NEW PB +${item.pbGain}</span>` : ""}
                </div>
                ${subParts.length ? `<div class="batch-rank-sub">${subParts.join(" · ")}</div>` : ""}
              </div>
            </div>
            <div class="batch-rank-score">${item.count} 下</div>
          </div>
        `;
      })
      .join("");

    el.batchSummaryModalBody.innerHTML = `
      <div class="batch-summary-meta">
        <span class="batch-summary-event-pill">${escapeHtml(evName)}</span>
        <span>共 ${ranked.length} 位學生</span>
      </div>
      ${pbSpotlightHtml}
      <div class="batch-rank-list">${rowsHtml}</div>
    `;

    el.batchSummaryModal.classList.remove("hidden");
    if (pbWinners.length > 0) {
      triggerPbCelebration();
      setTimeout(() => triggerPbCelebration(), 420);
    }
  }

  // --- Add / Edit Student Dedicated Page ---
  function renderStudentFormPage(studentId = null) {
    const isEdit = Boolean(studentId);
    const s = isEdit ? getStudent(studentId) : null;
    if (isEdit && !s) {
      goTo("students");
      return;
    }

    const draftAvatar = {
      color: getStudentAvatarBg(s ? s.gender : ""),
      avatarType: s ? s.avatarType || "text" : "text",
      avatarEmoji: s ? s.avatarEmoji || "" : "",
      avatarImage: s ? s.avatarImage || "" : "",
    };

    const draftTags = s ? [...(s.tags || [])] : [];
    const existingTagNames = getAllUniqueTags().map((t) => t.name);

    const emojiButtons = AVATAR_EMOJIS.map(
      (emo) =>
        `<button type="button" class="emoji-choice ${draftAvatar.avatarType === "emoji" && draftAvatar.avatarEmoji === emo ? "selected" : ""}" data-pick-emoji="${emo}">${emo}</button>`
    ).join("");

    const initAge = s ? calculateAge(s.birthday) : null;

    studentFormContext = {
      type: isEdit ? "student-edit" : "student-add",
      id: s ? s.id : null,
      draftAvatar,
      draftTags,
    };

    el.studentFormTitle.textContent = isEdit ? "編輯學生資料" : "新增學生";
    el.studentFormSubtitle.textContent = isEdit
      ? "修改學生姓名、性別、生日、多標籤或調整剪裁頭像。"
      : "填寫學生基本資料、出生日期（自動計齡）、多標籤與頭像。";
    el.submitStudentFormBtn.textContent = isEdit ? "儲存變更" : "新增學生";

    el.studentFormFields.innerHTML = `
        <div class="field-box">
          <label class="field-label" for="editStuName">學生姓名 *</label>
          <input id="editStuName" type="text" maxlength="40" value="${s ? escapeHtml(s.name) : ""}" placeholder="例如：陳小明" required />
        </div>

        <div class="bio-grid">
          <div class="field-box">
            <label class="field-label" for="editStuGender">性別</label>
            <select id="editStuGender" class="select-control" style="width:100%;">
              <option value="" ${!s || !s.gender ? "selected" : ""}>未設定</option>
              <option value="M" ${s && s.gender === "M" ? "selected" : ""}>男</option>
              <option value="F" ${s && s.gender === "F" ? "selected" : ""}>女</option>
            </select>
          </div>
          <div class="field-box">
            <label class="field-label" for="editStuBirthday">出生日期（自動計算年紀）</label>
            <input id="editStuBirthday" type="date" value="${s && s.birthday ? escapeHtml(s.birthday) : ""}" style="width:100%;" />
            <div id="editAgePreview" class="age-preview-note">${initAge !== null ? `目前計算年紀：${initAge} 歲` : ""}</div>
          </div>
        </div>

        <div class="field-box">
          <label class="field-label">班別/組別標籤</label>
          <div class="tag-editor">
            <div id="editSelectedTags" class="selected-tags-area"></div>
            <div class="tag-input-row">
              <input id="editTagInput" type="text" maxlength="20" placeholder="輸入標籤名稱按 Enter 或按加入" />
              <button type="button" id="editAddTagBtn" class="mini-btn">+ 加入標籤</button>
            </div>
            <div id="editTagSuggestions" class="existing-tags-suggestions"></div>
          </div>
        </div>

        <div class="avatar-editor">
          <div class="avatar-editor-top">
            <div id="editAvatarPreview" class="avatar-lg ${
        draftAvatar.avatarType === "image" && draftAvatar.avatarImage ? "avatar-recrop-trigger" : ""
      }" title="${
        draftAvatar.avatarType === "image" && draftAvatar.avatarImage ? "點擊重新調整與剪裁相片" : ""
      }" style="background:${draftAvatar.color}">${
        s ? renderAvatarInner(s) : "?"
      }</div>
            <div class="avatar-upload-actions">
              <label class="secondary-btn" style="cursor:pointer;">
                <span>上傳相片頭像</span>
                <input id="editAvatarFileInput" type="file" accept="image/*" hidden />
              </label>
            </div>
          </div>
          <div>
            <div class="avatar-picker-label">選擇圖示頭像</div>
            <div class="emoji-grid" id="editEmojiGrid">
              <button type="button" class="emoji-choice ${draftAvatar.avatarType === "text" ? "selected" : ""}" data-pick-text="1" title="使用名字字尾">字</button>
              ${emojiButtons}
            </div>
          </div>
        </div>
      `;

    const previewEl = document.getElementById("editAvatarPreview");
    const nameInput = document.getElementById("editStuName");
    const genderSelect = document.getElementById("editStuGender");
    const bdayInput = document.getElementById("editStuBirthday");
    const agePreviewEl = document.getElementById("editAgePreview");
    const selectedTagsEl = document.getElementById("editSelectedTags");
    const tagInput = document.getElementById("editTagInput");
    const addTagBtn = document.getElementById("editAddTagBtn");
    const suggestionsEl = document.getElementById("editTagSuggestions");

    const refreshPreview = () => {
      draftAvatar.color = getStudentAvatarBg(genderSelect ? genderSelect.value : "");
      previewEl.style.background = draftAvatar.color;
      previewEl.innerHTML = renderAvatarInner({
        name: nameInput.value.trim() || (s ? s.name : "?"),
        ...draftAvatar,
      });
      const canRecrop = Boolean(draftAvatar.avatarType === "image" && (draftAvatar.rawImage || draftAvatar.avatarImage));
      previewEl.classList.toggle("avatar-recrop-trigger", canRecrop);
      previewEl.setAttribute("title", canRecrop ? "點擊重新剪裁相片大小與位置" : "");
      document.querySelectorAll("#editEmojiGrid .emoji-choice").forEach((btn) => {
        const isText = btn.hasAttribute("data-pick-text") && draftAvatar.avatarType === "text";
        const isEmo =
          btn.getAttribute("data-pick-emoji") === draftAvatar.avatarEmoji && draftAvatar.avatarType === "emoji";
        btn.classList.toggle("selected", isText || isEmo);
      });
    };

    const renderTagEditor = () => {
      if (draftTags.length === 0) {
        selectedTagsEl.innerHTML = `<span class="muted-text" style="font-size:0.8rem;">尚未加入標籤</span>`;
      } else {
        selectedTagsEl.innerHTML = draftTags
          .map((tag) => {
            const theme = getTagTheme(tag);
            return `
              <span class="removable-tag" style="background:${theme.bg};color:${theme.text};border-color:${theme.border};">
                ${escapeHtml(tag)}
                <button type="button" data-remove-tag="${escapeHtml(tag)}" aria-label="移除標籤 ${escapeHtml(tag)}">✕</button>
              </span>
            `;
          })
          .join("");
      }

      const availableSuggestions = existingTagNames.filter((t) => !draftTags.includes(t));
      if (availableSuggestions.length === 0) {
        suggestionsEl.innerHTML = "";
      } else {
        suggestionsEl.innerHTML =
          `<span class="muted-text" style="font-size:0.75rem;">快速選擇：</span>` +
          availableSuggestions
            .map(
              (t) =>
                `<button type="button" class="suggest-tag-btn" data-suggest-tag="${escapeHtml(t)}">+ ${escapeHtml(t)}</button>`
            )
            .join("");
      }
    };

    const addTagValue = (raw) => {
      String(raw || "")
        .split(/[,，、]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => {
          if (!draftTags.includes(t)) draftTags.push(t);
        });
      tagInput.value = "";
      renderTagEditor();
    };

    addTagBtn.addEventListener("click", () => addTagValue(tagInput.value));
    tagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        addTagValue(tagInput.value);
      }
    });

    selectedTagsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-tag]");
      if (!btn) return;
      const t = btn.getAttribute("data-remove-tag");
      const idx = draftTags.indexOf(t);
      if (idx >= 0) draftTags.splice(idx, 1);
      renderTagEditor();
    });

    suggestionsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-suggest-tag]");
      if (!btn) return;
      addTagValue(btn.getAttribute("data-suggest-tag"));
    });

    bdayInput.addEventListener("input", () => {
      const a = calculateAge(bdayInput.value);
      agePreviewEl.textContent = a !== null ? `目前計算年紀：${a} 歲` : "";
    });

    if (genderSelect) {
      genderSelect.addEventListener("change", refreshPreview);
    }

    nameInput.addEventListener("input", () => {
      if (draftAvatar.avatarType === "text") refreshPreview();
    });

    document.getElementById("editEmojiGrid").addEventListener("click", (e) => {
      const textBtn = e.target.closest("[data-pick-text]");
      const emoBtn = e.target.closest("[data-pick-emoji]");
      if (textBtn) {
        draftAvatar.avatarType = "text";
        draftAvatar.avatarEmoji = "";
        draftAvatar.avatarImage = "";
        refreshPreview();
      } else if (emoBtn) {
        draftAvatar.avatarType = "emoji";
        draftAvatar.avatarEmoji = emoBtn.getAttribute("data-pick-emoji");
        draftAvatar.avatarImage = "";
        refreshPreview();
      }
    });

    previewEl.addEventListener("click", () => {
      if (draftAvatar.avatarType !== "image") return;
      const src = draftAvatar.rawImage || draftAvatar.avatarImage;
      if (!src) return;
      openPhotoCropper(src, (croppedDataUrl) => {
        draftAvatar.avatarType = "image";
        draftAvatar.avatarImage = croppedDataUrl;
        refreshPreview();
      });
    });

    document.getElementById("editAvatarFileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      openPhotoCropper(file, (croppedDataUrl, rawDataUrl) => {
        draftAvatar.avatarType = "image";
        draftAvatar.avatarImage = croppedDataUrl;
        if (rawDataUrl) draftAvatar.rawImage = rawDataUrl;
        refreshPreview();
      });
    });

    renderTagEditor();
    setTimeout(() => nameInput.focus(), 40);
  }

  // --- Interactive Avatar Photo Cropper (Touch + Mouse + Zoom) ---
  const CROP_STAGE_SIZE = 260;
  let cropSession = null;

  function clampCropOffsets() {
    if (!cropSession) return;
    const drawW = cropSession.img.naturalWidth * cropSession.baseScale * cropSession.zoom;
    const drawH = cropSession.img.naturalHeight * cropSession.baseScale * cropSession.zoom;
    const maxX = Math.max(0, (drawW - CROP_STAGE_SIZE) / 2);
    const maxY = Math.max(0, (drawH - CROP_STAGE_SIZE) / 2);
    cropSession.offsetX = Math.min(maxX, Math.max(-maxX, cropSession.offsetX));
    cropSession.offsetY = Math.min(maxY, Math.max(-maxY, cropSession.offsetY));
  }

  function drawCropCanvas() {
    if (!cropSession || !el.cropCanvas || !el.cropCanvas.getContext) return;
    clampCropOffsets();
    const ctx = el.cropCanvas.getContext("2d");
    const { img, baseScale, zoom, offsetX, offsetY } = cropSession;
    const drawW = img.naturalWidth * baseScale * zoom;
    const drawH = img.naturalHeight * baseScale * zoom;
    const x = (CROP_STAGE_SIZE - drawW) / 2 + offsetX;
    const y = (CROP_STAGE_SIZE - drawH) / 2 + offsetY;

    ctx.clearRect(0, 0, CROP_STAGE_SIZE, CROP_STAGE_SIZE);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, CROP_STAGE_SIZE, CROP_STAGE_SIZE);
    ctx.drawImage(img, x, y, drawW, drawH);

    // Subtle 3x3 alignment grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const pos = (CROP_STAGE_SIZE / 3) * i;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, CROP_STAGE_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(CROP_STAGE_SIZE, pos);
      ctx.stroke();
    }
  }

  function closePhotoCropper() {
    cropSession = null;
    el.cropModal.classList.add("hidden");
  }

  function openPhotoCropper(source, onApply) {
    const startWithDataUrl = (dataUrl) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const baseScale = Math.max(CROP_STAGE_SIZE / w, CROP_STAGE_SIZE / h);
        cropSession = {
          img,
          rawDataUrl: dataUrl,
          baseScale,
          zoom: 1,
          offsetX: 0,
          offsetY: 0,
          onApply,
          pointers: new Map(),
          pinchStartDist: 0,
          pinchStartZoom: 1,
        };
        el.cropZoomSlider.value = "1";
        el.cropModal.classList.remove("hidden");
        drawCropCanvas();
      };
      img.onerror = () => showToast("無法讀取圖片，請換另一張相片");
      img.src = dataUrl;
    };

    if (typeof source === "string") {
      startWithDataUrl(source);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => startWithDataUrl(String(reader.result));
    reader.onerror = () => showToast("無法讀取圖片，請換另一張相片");
    reader.readAsDataURL(source);
  }

  function setCropZoom(newZoom) {
    if (!cropSession) return;
    cropSession.zoom = Math.min(3.5, Math.max(1, Number(newZoom) || 1));
    el.cropZoomSlider.value = String(cropSession.zoom);
    drawCropCanvas();
  }

  el.cropZoomSlider.addEventListener("input", () => setCropZoom(parseFloat(el.cropZoomSlider.value)));
  el.cropZoomInBtn.addEventListener("click", () => cropSession && setCropZoom(cropSession.zoom + 0.25));
  el.cropZoomOutBtn.addEventListener("click", () => cropSession && setCropZoom(cropSession.zoom - 0.25));
  el.cropResetBtn.addEventListener("click", () => {
    if (!cropSession) return;
    cropSession.zoom = 1;
    cropSession.offsetX = 0;
    cropSession.offsetY = 0;
    el.cropZoomSlider.value = "1";
    drawCropCanvas();
  });

  el.closeCropModalBtn.addEventListener("click", closePhotoCropper);
  el.cancelCropBtn.addEventListener("click", closePhotoCropper);
  el.cropModal.addEventListener("click", (e) => {
    if (e.target === el.cropModal) closePhotoCropper();
  });

  el.applyCropBtn.addEventListener("click", () => {
    if (!cropSession) return;
    const OUT = 200;
    const ratio = OUT / CROP_STAGE_SIZE;
    const { img, rawDataUrl, baseScale, zoom, offsetX, offsetY, onApply } = cropSession;
    const drawW = img.naturalWidth * baseScale * zoom;
    const drawH = img.naturalHeight * baseScale * zoom;
    const x = (CROP_STAGE_SIZE - drawW) / 2 + offsetX;
    const y = (CROP_STAGE_SIZE - drawH) / 2 + offsetY;

    const outCanvas = document.createElement("canvas");
    outCanvas.width = OUT;
    outCanvas.height = OUT;
    const outCtx = outCanvas.getContext("2d");
    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0, 0, OUT, OUT);
    outCtx.drawImage(img, x * ratio, y * ratio, drawW * ratio, drawH * ratio);
    const dataUrl = outCanvas.toDataURL("image/jpeg", 0.86);

    closePhotoCropper();
    if (typeof onApply === "function") onApply(dataUrl, rawDataUrl);
  });

  // Pointer drag & two-finger pinch zoom inside crop stage
  el.cropStage.addEventListener("pointerdown", (e) => {
    if (!cropSession) return;
    e.preventDefault();
    if (el.cropStage.setPointerCapture) el.cropStage.setPointerCapture(e.pointerId);
    cropSession.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (cropSession.pointers.size === 2) {
      const pts = Array.from(cropSession.pointers.values());
      cropSession.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      cropSession.pinchStartZoom = cropSession.zoom;
    }
  });

  el.cropStage.addEventListener("pointermove", (e) => {
    if (!cropSession || !cropSession.pointers.has(e.pointerId)) return;
    e.preventDefault();
    const prev = cropSession.pointers.get(e.pointerId);
    cropSession.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (cropSession.pointers.size === 1) {
      cropSession.offsetX += e.clientX - prev.x;
      cropSession.offsetY += e.clientY - prev.y;
      drawCropCanvas();
    } else if (cropSession.pointers.size === 2 && cropSession.pinchStartDist > 0) {
      const pts = Array.from(cropSession.pointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      setCropZoom(cropSession.pinchStartZoom * (dist / cropSession.pinchStartDist));
    }
  });

  const endCropPointer = (e) => {
    if (!cropSession) return;
    cropSession.pointers.delete(e.pointerId);
    if (cropSession.pointers.size < 2) cropSession.pinchStartDist = 0;
  };
  el.cropStage.addEventListener("pointerup", endCropPointer);
  el.cropStage.addEventListener("pointercancel", endCropPointer);

  el.cropStage.addEventListener(
    "wheel",
    (e) => {
      if (!cropSession) return;
      e.preventDefault();
      setCropZoom(cropSession.zoom + (e.deltaY < 0 ? 0.12 : -0.12));
    },
    { passive: false }
  );

  // --- Benchmarks Manager Page ---
  let bmDraftRanks = [
    { score: "", name: "", team: "" },
    { score: "", name: "", team: "" },
    { score: "", name: "", team: "" },
    { score: "", name: "", team: "" },
  ];

  function renderBmRanksGrid() {
    // Compute tie-aware display rank for filled rows while preserving opponent name/team
    let prevScore = null;
    let prevRank = 0;
    el.bmRanksGrid.innerHTML = bmDraftRanks
      .map((entry, i) => {
        const obj = entry && typeof entry === "object" ? entry : { score: String(entry ?? ""), name: "", team: "" };
        const trimmed = String(obj.score ?? "").trim();
        const num = trimmed !== "" ? parseFloat(trimmed) : NaN;
        let displayRank = i + 1;
        if (!Number.isNaN(num)) {
          if (prevScore !== null && num === prevScore) {
            displayRank = prevRank;
          } else {
            displayRank = i + 1;
            prevScore = num;
            prevRank = displayRank;
          }
        }
        return `
        <div class="rank-input-card">
          <div class="rank-input-top">
            <span class="rank-input-label">第 ${displayRank} 名</span>
            ${
              bmDraftRanks.length > 1
                ? `<button type="button" class="rank-remove-btn" data-remove-rank="${i}" title="移除此名次" aria-label="移除第 ${displayRank} 名">✕</button>`
                : ""
            }
          </div>
          ${obj.name ? `<div class="rank-input-athlete" title="${escapeHtml([obj.name, obj.team].filter(Boolean).join(" · "))}">${escapeHtml(obj.name)}</div>` : ""}
          <input
            type="number"
            inputmode="decimal"
            min="0"
            max="9999"
            step="0.5"
            data-rank-idx="${i}"
            value="${escapeHtml(obj.score)}"
            placeholder="下數"
          />
        </div>
      `;
      })
      .join("");
  }

  function resetBenchmarkForm(defaultEventId = null, defaultStudent = null) {
    editingBenchmarkId = null;
    el.bmYear.value = String(new Date().getFullYear());
    el.bmName.value = "";
    el.bmEvent.value = defaultEventId || state.events[0]?.id || "";
    el.bmGender.value = defaultStudent && defaultStudent.gender ? defaultStudent.gender : "M";
    if (el.bmTier) el.bmTier.value = "normal";
    if (el.bmDivisionLabel) el.bmDivisionLabel.value = "";
    const stuAge = defaultStudent ? calculateAge(defaultStudent.birthday) : null;
    if (stuAge !== null) {
      el.bmAgeMin.value = String(Math.max(4, stuAge - 1));
      el.bmAgeMax.value = String(stuAge + 2);
    } else {
      el.bmAgeMin.value = "12";
      el.bmAgeMax.value = "15";
    }
    el.bmQuickPaste.value = "";
    bmDraftRanks = [
      { score: "", name: "", team: "" },
      { score: "", name: "", team: "" },
      { score: "", name: "", team: "" },
      { score: "", name: "", team: "" },
    ];
    el.bmSubmitBtn.textContent = "儲存比賽成績";
    el.bmCancelEditBtn.classList.add("hidden");
    renderBmRanksGrid();
  }

  function setupBenchmarksPage(preselectEventId = null, focusCompKey = null, focusBmId = null) {
    const eventOptions = state.events
      .map((ev) => `<option value="${ev.id}">${escapeHtml(ev.name)}</option>`)
      .join("");
    el.bmFilterEvent.innerHTML = `<option value="ALL">全部項目</option>${eventOptions}`;
    el.bmFilterEvent.value = focusBmId ? "ALL" : preselectEventId || "ALL";

    if (focusCompKey) expandedBenchmarkComps.add(focusCompKey);
    if (focusBmId) {
      expandedBenchmarkDivs.add(focusBmId);
      const focusBm = state.benchmarks.find((b) => b.id === focusBmId);
      if (focusBm) {
        const compKey = focusCompKey || `${focusBm.year}::${focusBm.competitionName}`;
        expandedBenchmarkComps.add(compKey);
        expandedBenchmarkEvents.add(`${compKey}::${focusBm.eventId}`);
      }
    }

    renderBenchmarksList(focusBmId);

    if (focusBmId) {
      setTimeout(() => {
        const card = el.benchmarksList && el.benchmarksList.querySelector
          ? el.benchmarksList.querySelector(`[data-bm-card-id="${focusBmId}"]`)
          : null;
        if (card && card.scrollIntoView) {
          card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 60);
    }
  }

  function setupBenchmarkEditorPage(editBenchmarkId = null, preselectEventId = null, defaultStudent = null) {
    const eventOptions = state.events
      .map((ev) => `<option value="${ev.id}">${escapeHtml(ev.name)}</option>`)
      .join("");
    el.bmEvent.innerHTML = eventOptions;

    pendingBmImportPlan = null;
    if (el.bmImportPreviewCard) el.bmImportPreviewCard.classList.add("hidden");

    const bm = editBenchmarkId ? state.benchmarks.find((b) => b.id === editBenchmarkId) : null;
    if (bm) {
      if (el.benchmarkEditorTitle) el.benchmarkEditorTitle.textContent = "編輯比賽成績";
      if (el.bmImportSection) el.bmImportSection.classList.add("hidden");
      editingBenchmarkId = bm.id;
      el.bmYear.value = String(bm.year);
      el.bmName.value = bm.competitionName;
      el.bmEvent.value = bm.eventId;
      el.bmGender.value = bm.gender;
      if (el.bmTier) el.bmTier.value = inferBenchmarkTier(bm);
      if (el.bmDivisionLabel) el.bmDivisionLabel.value = cleanDivisionLabel(bm.divisionLabel);
      el.bmAgeMin.value = String(bm.ageMin);
      el.bmAgeMax.value = String(bm.ageMax);
      bmDraftRanks = bm.results
        .slice()
        .sort((a, b) => b.score - a.score || a.rank - b.rank)
        .map((r) => ({ score: String(r.score), name: r.name || "", team: r.team || "", gender: r.gender || "" }));
      if (bmDraftRanks.length === 0) bmDraftRanks = [{ score: "", name: "", team: "" }];
      renderBmRanksGrid();
      el.bmSubmitBtn.textContent = "更新比賽成績";
      el.bmCancelEditBtn.classList.remove("hidden");
    } else {
      if (el.benchmarkEditorTitle) el.benchmarkEditorTitle.textContent = "新增比賽成績";
      if (el.bmImportSection) el.bmImportSection.classList.remove("hidden");
      resetBenchmarkForm(preselectEventId, defaultStudent);
    }
  }

  function renderBenchmarksList(focusBmId = null) {
    const filterEvt = el.bmFilterEvent.value;
    const list = state.benchmarks
      .filter((b) => filterEvt === "ALL" || b.eventId === filterEvt)
      .slice()
      .sort((a, b) => b.year - a.year || a.competitionName.localeCompare(b.competitionName, "zh-Hant") || a.ageMin - b.ageMin);

    if (list.length === 0) {
      el.benchmarksList.innerHTML = `<div class="empty-inline">尚未有相關比賽基準成績，請於上方輸入或批量匯入。</div>`;
      return;
    }

    // Group benchmarks by Competition (Year + Competition Name) so all divisions & rankings collapse cleanly by default
    const groupsMap = new Map();
    for (const bm of list) {
      const compKey = `${bm.year}::${bm.competitionName}`;
      if (!groupsMap.has(compKey)) {
        groupsMap.set(compKey, {
          key: compKey,
          year: bm.year,
          competitionName: bm.competitionName,
          items: [],
          totalAthletes: 0,
        });
      }
      const g = groupsMap.get(compKey);
      g.items.push(bm);
      g.totalAthletes += (bm.results || []).length;
    }

    const groups = Array.from(groupsMap.values()).sort(
      (a, b) => b.year - a.year || a.competitionName.localeCompare(b.competitionName, "zh-Hant")
    );

    el.benchmarksList.innerHTML = groups
      .map((grp) => {
        const isOpen = expandedBenchmarkComps.has(grp.key);
        let eventsHtml = "";
        if (isOpen) {
          // Group divisions by Event inside each Competition so user picks an event first!
          const evtMap = new Map();
          for (const bm of grp.items) {
            const evId = bm.eventId || "unknown";
            if (!evtMap.has(evId)) {
              evtMap.set(evId, {
                eventId: evId,
                eventName: getEvent(evId)?.name || "已刪除項目",
                items: [],
              });
            }
            evtMap.get(evId).items.push(bm);
          }

          const eventGroups = Array.from(evtMap.values()).sort((a, b) =>
            a.eventName.localeCompare(b.eventName, "zh-Hant")
          );

          eventsHtml = eventGroups
            .map((evGrp) => {
              const evtKey = `${grp.key}::${evGrp.eventId}`;
              const isEvtOpen = filterEvt !== "ALL" || expandedBenchmarkEvents.has(evtKey);
              const divsHtml = isEvtOpen
                ? evGrp.items
                    .slice()
                    .sort((a, b) => a.ageMin - b.ageMin || a.ageMax - b.ageMax || a.gender.localeCompare(b.gender))
                    .map((bm) => {
                      const sorted = bm.results.slice().sort((a, b) => b.score - a.score || a.rank - b.rank);
                      const divOpen = expandedBenchmarkDivs.has(bm.id);
                      const top1 = sorted[0];
                      const top3 = sorted.find((r) => r.rank === 3) || sorted[Math.min(2, sorted.length - 1)];
                      const quickSummary = top1
                        ? `🥇 ${top1.score} 下${top3 && top3 !== top1 ? ` · 🥉 第${top3.rank}名 ${top3.score} 下` : ""}`
                        : "";
                      const chips = divOpen ? renderCollapsibleRankChips(`bm_${bm.id}`, bm.id, sorted, null) : "";
                      const genderCardCls =
                        bm.gender === "F" ? "bm-gender-f" : bm.gender === "M" ? "bm-gender-m" : "bm-gender-all";
                      const focusCls = focusBmId && bm.id === focusBmId ? "is-focused-highlight" : "";
                      const bmTier = inferBenchmarkTier(bm);
                      const tierPill = bmTier === "challenge" ? `<span class="bm-tier-badge">⚡ 挑戰組</span>` : "";
                      const divTitle = formatBenchmarkDivisionLabel(bm, true);
                      return `
                        <div class="bm-card ${genderCardCls} ${focusCls}" data-bm-card-id="${escapeHtml(bm.id)}">
                          <div class="bm-card-top">
                            <button type="button" class="bm-div-toggle" data-toggle-bm-div="${bm.id}">
                              <strong>${divOpen ? "▾ " : "▸ "}${escapeHtml(divTitle)}（${sorted.length}人）${tierPill}</strong>
                              ${quickSummary ? `<div class="bm-div-preview">${quickSummary} · ${divOpen ? "點擊收起名次" : "點擊展開名次"}</div>` : ""}
                            </button>
                            <div class="row-actions">
                              <button type="button" class="mini-btn" data-edit-bm="${bm.id}">編輯</button>
                              <button type="button" class="mini-btn" data-del-bm="${bm.id}">刪除</button>
                            </div>
                          </div>
                          ${divOpen ? `<div class="rank-chips">${chips}</div>` : ""}
                        </div>
                      `;
                    })
                    .join("")
                : "";

              return `
                <div class="bm-event-group ${isEvtOpen ? "is-open" : ""}">
                  <div class="bm-event-header-wrap">
                    <button type="button" class="bm-event-header" data-toggle-bm-evt="${escapeHtml(evtKey)}" aria-expanded="${isEvtOpen}">
                      <span class="bm-event-header-left">
                        <span class="bm-event-chevron" aria-hidden="true">${isEvtOpen ? "▾" : "▸"}</span>
                        <strong>${escapeHtml(evGrp.eventName)}</strong>
                      </span>
                    </button>
                    <div class="bm-event-actions">
                      <span class="bm-event-count-pill">${evGrp.items.length} 組</span>
                      <button type="button" class="mini-btn" data-del-bm-evt="${escapeHtml(evtKey)}">刪除</button>
                    </div>
                  </div>
                  ${isEvtOpen ? `<div class="bm-event-body">${divsHtml}</div>` : ""}
                </div>
              `;
            })
            .join("");
        }

        return `
          <div class="bm-comp-group ${isOpen ? "is-open" : ""}">
            <div class="bm-comp-header-wrap">
              <button type="button" class="bm-comp-header" data-toggle-bm-comp="${escapeHtml(grp.key)}" aria-expanded="${isOpen}">
                <div class="bm-comp-header-left">
                  <span class="bm-comp-chevron" aria-hidden="true">▸</span>
                  <div class="bm-comp-title">${grp.year}年 ${escapeHtml(grp.competitionName)}</div>
                </div>
              </button>
              <div class="bm-comp-actions">
                <button type="button" class="mini-btn" data-rename-bm-comp="${escapeHtml(grp.key)}">改名</button>
                <span class="percentile-pill">${isOpen ? "收起" : "展開"}</span>
              </div>
            </div>
            ${isOpen ? `<div class="bm-comp-body">${eventsHtml}</div>` : ""}
          </div>
        `;
      })
      .join("");
  }

  // --- Batch Benchmark JSON Importer (AI -> App) ---
  function resolveBenchmarkEvent(item) {
    // 1. Exact ID match
    if (item.eventId) {
      const byId = getEvent(item.eventId);
      if (byId) return { eventId: byId.id, eventName: byId.name, isNew: false };
    }
    const rawName = String(item.eventName || "").trim();
    if (!rawName) return { eventId: state.events[0]?.id || "evt_30s_bike", eventName: state.events[0]?.name || "30秒單車步", isNew: false };

    // 2. Exact name match
    const byName = state.events.find((e) => e.name.trim().toLowerCase() === rawName.toLowerCase());
    if (byName) return { eventId: byName.id, eventName: byName.name, isNew: false };

    // 2.5. User-defined custom event aliases (highest priority over built-in patterns!)
    const norm = rawName.replace(/\s+/g, "").toLowerCase();
    for (const ev of state.events || []) {
      const aliases = normalizeEventAliases(ev.aliases);
      if (aliases.some((a) => a.replace(/\s+/g, "").toLowerCase() === norm)) {
        return { eventId: ev.id, eventName: ev.name, isNew: false };
      }
    }

    // 3. Common HKRSF / HKRSA / School / English alias matching (prevents duplicate events!)
    const aliasGroups = [
      {
        defaultId: "evt_30s_bike",
        match: /30秒.*(單車|速度|speed)|單車.*30秒|速度跳.*30秒|30s.*speed|srss|speedsprint/,
        existingHint: /30秒.*(單車|速度)/,
      },
      {
        defaultId: "evt_3m_bike",
        match: /(3|三)分鐘.*(單車|耐力|速度|endurance)|180秒.*(單車|耐力|速度)|耐力跳.*(3|三)分鐘|速度耐力.*(3|三)分鐘|速度耐力.*180秒|3min.*endurance|srse|speedendurance/,
        existingHint: /(3|三)分鐘.*(單車|耐力|速度)/,
      },
      {
        defaultId: null,
        canonicalName: "2分鐘單車步",
        match: /(2|兩|二)分鐘.*(單車|耐力|速度|endurance)|120秒.*(單車|耐力|速度)|耐力跳.*(2|兩|二)分鐘|速度耐力.*(2|兩|二)分鐘|2min.*endurance/,
        existingHint: /(2|兩|二)分鐘.*(單車|耐力|速度)/,
      },
      {
        defaultId: "evt_30s_double",
        match: /30秒.*(二重|雙搖|雙重|double)|二重跳.*30秒|30s.*double|srdu/,
        existingHint: /30秒.*(二重|雙搖|雙重)/,
      },
      {
        defaultId: null,
        canonicalName: "30秒後繩",
        match: /30秒.*(後跳|後繩|backward)|後(跳|繩).*30秒/,
        existingHint: /30秒.*(後跳|後繩)/,
      },
      {
        defaultId: "evt_30s_forward",
        match: /30秒.*(前跳|前繩|雙腳)|前(跳|繩).*30秒/,
        exclude: /後|交叉|開合|單腳|二重|雙搖|三重/,
        existingHint: /30秒.*(前跳|前繩)/,
      },
      {
        defaultId: null,
        canonicalName: "單人繩三重跳",
        match: /三重(耐力)?跳|tripleunder|srtu/,
        existingHint: /三重(耐力)?跳/,
      },
    ];

    for (const group of aliasGroups) {
      if (group.exclude && group.exclude.test(norm)) continue;
      if (group.match.test(norm)) {
        if (group.defaultId) {
          const byDef = getEvent(group.defaultId);
          if (byDef) return { eventId: byDef.id, eventName: byDef.name, isNew: false };
        }
        const byExisting = state.events.find((e) => group.existingHint.test(e.name.replace(/\s+/g, "").toLowerCase()));
        if (byExisting) return { eventId: byExisting.id, eventName: byExisting.name, isNew: false };
        if (group.canonicalName) return { eventId: null, eventName: group.canonicalName, isNew: true };
      }
    }

    return { eventId: null, eventName: rawName, isNew: true };
  }

  function parseRobustBenchmarkJson(rawText) {
    let text = String(rawText || "").replace(/^\uFEFF/, "").trim();
    // Strip markdown code fences and AI citation annotations (e.g., ```[cite: 13, 14])
    text = text.replace(/```[a-zA-Z]*\s*/g, "").replace(/\[cite:[^\]]*\]/gi, "").trim();

    const firstStart = text.search(/[{\[]/);
    if (firstStart === -1) {
      throw new Error("找不到 JSON 內容，請確認匯入的是有效的比賽成績檔案");
    }
    text = text.slice(firstStart);

    const tryParseClean = (s) => {
      const noTrailingComma = s.replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(noTrailingComma);
    };

    // 1. Direct parse (handles clean JSON or JSON with trailing citations already stripped)
    try {
      return { parsed: tryParseClean(text), warning: "" };
    } catch (e) {}

    // 2. Trim any stray prose after the last closing brace/bracket
    const lastClose = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (lastClose > 0) {
      try {
        return { parsed: tryParseClean(text.slice(0, lastClose + 1)), warning: "" };
      } catch (e) {}
    }

    // 3. Auto-recover AI output that got truncated mid-line due to token limit
    const closeUnclosedBrackets = (snippet) => {
      const stack = [];
      let inStr = false;
      let escaped = false;
      for (let i = 0; i < snippet.length; i++) {
        const ch = snippet[i];
        if (inStr) {
          if (escaped) escaped = false;
          else if (ch === "\\") escaped = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === "{") stack.push("}");
        else if (ch === "[") stack.push("]");
        else if ((ch === "}" || ch === "]") && stack.length > 0 && stack[stack.length - 1] === ch) {
          stack.pop();
        }
      }
      return snippet.replace(/,\s*$/, "") + stack.reverse().join("");
    };

    // Walk backward across complete object endings '}' to salvage all valid records before truncation
    let pos = text.lastIndexOf("}");
    let attempts = 0;
    while (pos > 0 && attempts < 20) {
      const candidate = closeUnclosedBrackets(text.slice(0, pos + 1));
      try {
        const recovered = tryParseClean(candidate);
        return {
          parsed: recovered,
          warning: "⚠️ 偵測到此 JSON 檔在 AI 生成時因字數上限被截斷，已自動搶救截斷前的完整紀錄！建議分批轉換其餘組別。",
        };
      } catch (e) {}
      pos = text.lastIndexOf("}", pos - 1);
      attempts++;
    }

    throw new Error("JSON 語法有誤或內容不完整，無法解析");
  }

  function buildBenchmarkImportPlan(parsed) {
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.benchmarks)
      ? parsed.benchmarks
      : null;
    if (!rawList || rawList.length === 0) {
      throw new Error("Empty or invalid benchmarks JSON");
    }

    const itemsByKey = new Map();
    const newEventsToCreate = new Set();

    for (const raw of rawList) {
      const year = parseInt(raw.year, 10);
      const competitionName = String(raw.competitionName || "").trim();
      const rawDivInput = String(raw.divisionLabel || raw.grade || raw.division || raw.groupName || raw.group || "").trim();
      const parsedGrade = rawDivInput ? parseHkGradeToAgeRange(rawDivInput) : null;
      const divisionLabel = cleanDivisionLabel(raw.divisionLabel || (parsedGrade ? parsedGrade.divisionLabel : rawDivInput));

      let rawAgeMin = parseInt(raw.ageMin, 10);
      let rawAgeMax = parseInt(raw.ageMax, 10);
      if ((Number.isNaN(rawAgeMin) || Number.isNaN(rawAgeMax)) && parsedGrade) {
        rawAgeMin = parsedGrade.ageMin;
        rawAgeMax = parsedGrade.ageMax;
      }

      const gender =
        raw.gender === "M" || raw.gender === "F" || raw.gender === "ALL"
          ? raw.gender
          : parsedGrade && parsedGrade.inferredGender
          ? parsedGrade.inferredGender
          : "ALL";
      if (!competitionName || Number.isNaN(year) || Number.isNaN(rawAgeMin) || Number.isNaN(rawAgeMax)) continue;
      const ageMin = Math.max(3, Math.min(99, rawAgeMin));
      const ageMax = Math.max(ageMin, Math.min(99, rawAgeMax));

      let results = [];
      if (Array.isArray(raw.results)) {
        const clean = raw.results
          .map((r) => {
            if (typeof r === "number" || typeof r === "string") {
              const sc = parseFloat(r);
              return isValidHalfStep(sc) ? { rank: null, score: roundHalf(sc) } : null;
            }
            const sc = parseFloat(r && r.score);
            const rk = parseInt(r && r.rank, 10);
            if (!isValidHalfStep(sc)) return null;
            const entry = { rank: !Number.isNaN(rk) && rk > 0 ? rk : null, score: roundHalf(sc) };
            if (r && typeof r.name === "string" && r.name.trim()) entry.name = r.name.trim();
            if (r && typeof r.team === "string" && r.team.trim()) entry.team = r.team.trim();
            if (r && (r.gender === "M" || r.gender === "F")) entry.gender = r.gender;
            return entry;
          })
          .filter(Boolean)
          .sort((a, b) => b.score - a.score);

        // Assign standard competition rank where missing (or keep explicit valid ranks)
        results = [];
        for (let i = 0; i < clean.length; i++) {
          const computedRank = i > 0 && clean[i].score === clean[i - 1].score ? results[i - 1].rank : i + 1;
          const out = { rank: clean[i].rank || computedRank, score: clean[i].score };
          if (clean[i].name) out.name = clean[i].name;
          if (clean[i].team) out.team = clean[i].team;
          if (clean[i].gender) out.gender = clean[i].gender;
          results.push(out);
        }
      }

      if (results.length === 0) continue;

      const resolved = resolveBenchmarkEvent(raw);
      if (resolved.isNew) newEventsToCreate.add(resolved.eventName);

      const tier = inferBenchmarkTier({ competitionName, ageMin, ageMax, tier: raw.tier });
      const cleanCompName = cleanBenchmarkCompetitionName(competitionName, tier);

      const candidate = {
        id: raw.id || null,
        year,
        competitionName: cleanCompName,
        divisionLabel,
        ageMin,
        ageMax,
        gender,
        tier,
        results,
        resolvedEventId: resolved.eventId,
        resolvedEventName: resolved.eventName,
      };

      const divKey = benchmarkDivisionKey(candidate, resolved.eventId || `NEW:${resolved.eventName}`);
      itemsByKey.set(divKey, candidate);
    }

    const mergedCandidates = mergeOverlappingMixedDivisions(Array.from(itemsByKey.values()));
    const items = mergedCandidates.map((candidate) => {
      const existing = state.benchmarks.find(
        (b) =>
          (candidate.id && b.id === candidate.id) ||
          (candidate.resolvedEventId && benchmarkDivisionKey(b) === benchmarkDivisionKey(candidate, candidate.resolvedEventId))
      );
      if (existing) {
        candidate.existingId = existing.id;
        candidate.status = areBenchmarkResultsEqual(existing.results, candidate.results) ? "same" : "update";
      } else {
        candidate.existingId = null;
        candidate.status = "new";
      }
      return candidate;
    });
    if (items.length === 0) {
      throw new Error("No valid benchmark entries found");
    }

    const counts = {
      added: items.filter((i) => i.status === "new").length,
      updated: items.filter((i) => i.status === "update").length,
      same: items.filter((i) => i.status === "same").length,
    };

    return { items, newEvents: Array.from(newEventsToCreate), counts };
  }

  function buildAiConvertPrompt() {
    const aliasHintsByPattern = [
      { test: /30秒.*(單車|速度)/, hint: "30秒速度跳、30秒單車速度跳、單人繩速度跳比賽(30秒)、30s Speed、SRSS" },
      { test: /(3|三)分鐘.*(單車|耐力|速度)/, hint: "3分鐘耐力跳、3分鐘速度耐力跳、單人繩速度耐力跳比賽(3分鐘)、3min Endurance、SRSE" },
      { test: /(2|兩|二)分鐘.*(單車|耐力|速度)/, hint: "2分鐘耐力跳、2分鐘速度耐力跳、單人繩速度耐力跳比賽(2分鐘)、2min Endurance" },
      { test: /30秒.*(二重|雙搖|雙重)/, hint: "30秒雙搖、30秒雙重跳、30s Double Unders、SRDU" },
      { test: /30秒.*(前跳|前繩)/, hint: "30秒前跳、30秒前繩、30秒雙腳前跳、30秒基本前跳、30秒前繩雙腳跳" },
      { test: /30秒.*(後跳|後繩)/, hint: "30秒後跳、30秒後繩、30秒雙腳後跳、30秒後繩雙腳跳" },
      { test: /三重(耐力)?跳/, hint: "單人繩三重跳比賽、三重跳、個人三重跳、Triple Unders、SRTU" },
    ];

    const seenNames = new Set();
    const eventLines = [];
    for (const ev of state.events || []) {
      const name = String(ev.name || "").trim();
      if (!name || seenNames.has(name)) continue;
      seenNames.add(name);
      const norm = name.replace(/\s+/g, "").toLowerCase();
      const matchedHint = aliasHintsByPattern.find((p) => p.test.test(norm));
      const customAliases = normalizeEventAliases(ev.aliases);
      const hintParts = [];
      const seenHint = new Set();
      const addHintPart = (s) => {
        const clean = String(s || "").trim();
        if (!clean) return;
        const k = clean.replace(/\s+/g, "").toLowerCase();
        if (k === norm || seenHint.has(k)) return;
        seenHint.add(k);
        hintParts.push(clean);
      };
      customAliases.forEach(addHintPart);
      if (matchedHint) {
        matchedHint.hint.split("、").forEach(addHintPart);
      }
      if (hintParts.length > 0) {
        eventLines.push(`   - 「${name}」← 涵蓋：${hintParts.join("、")}`);
      } else {
        eventLines.push(`   - 「${name}」`);
      }
    }
    // Always ensure standard 2-min & triple hints remain listed if not yet in user's events
    const fallbackExtras = [
      { check: /(2|兩|二)分鐘.*(單車|耐力|速度)/, line: "   - 「2分鐘單車步」← 涵蓋：2分鐘耐力跳、2分鐘速度耐力跳、單人繩速度耐力跳比賽(2分鐘)、2min Endurance" },
      { check: /三重(耐力)?跳/, line: "   - 「單人繩三重跳」← 涵蓋：單人繩三重跳比賽、三重跳、個人三重跳、Triple Unders、SRTU" },
    ];
    for (const extra of fallbackExtras) {
      const alreadyHas = Array.from(seenNames).some((n) => extra.check.test(n.replace(/\s+/g, "").toLowerCase()));
      if (!alreadyHas) eventLines.push(extra.line);
    }

    return `請幫我將以下跳繩比賽成績（PDF／網頁／截圖）轉換成 JSON 格式，直接給我JSON檔案，方便我直接批量匯入「跳繩訓練紀錄 App」。

規則：
1. 只擷取「速度／下數類」項目（略過個人花式得分、ABS、DQ、空白成績）。
2. 保留同分並列名次（例如兩個第 4 名後直接第 6 名），下數保留 0.5（如 83.5、431.5）。
3. 不同機構對同一項目命名可能略有不同，請統一轉換成以下標準 eventName：
${eventLines.join("\n")}
   - 其他不屬於上述的項目，直接填中文項目名稱。
4. gender 請用 "M"（男子組）、"F"（女子組）或 "ALL"（男女合併組）。若官方成績表因人數太少把男女組「合併計算」（同一批選手同時出現在男子組與女子組名單內），請合併為單一組別並設為 "ALL"（男女合併組），並可在該組每位選手加上選填欄位 "gender": "M" 或 "F" 標註個別選手性別，不要重複輸出兩次。
5. tier 請填 "normal"（普通分齡組）或 "challenge"（如 HKRSA 全港分齡賽「個人挑戰賽／挑戰組」）；如屬挑戰組，competitionName 直接填主賽事名（如 "全港分齡跳繩比賽"）並把 tier 設為 "challenge"。
6. 年齡範圍必須介乎 3 至 99 歲：「15歲或以下」請填 ageMin=3, ageMax=15；「16歲或以上」請填 ageMin=16, ageMax=99。若成績表以香港學校年級分組（沒有直接寫歲數），請加上選填欄位 "divisionLabel" 保留原年級名（例如 "小學五年級"、"中學一至三年級"，不含男女字眼），並依香港 9 月入學跨歲區間換算 ageMin 與 ageMax：
   - 幼稚園：ageMin=3, ageMax=6（K1: 3–4、K2: 4–5、K3: 5–6）
   - 小學一年級：6–7｜小二：7–8｜小三：8–9｜小四：9–10｜小五：10–11｜小六：11–12
   - 中學一至三年級（初中）：12–15｜中學四至六年級（高中）：15–18（單一年級：中一 12–13 … 中六 17–18）
7. 若成績表包含選手姓名與隊伍／學校名稱，請一併保留在選填欄位 "name" 與 "team" 內（方便跨比賽查詢對手）。
8. 請只輸出純 JSON（不要加上 [cite: ...] 等引用標記）；若 PDF 總人數超過 300 人，請分批（例如每次只轉 1 個項目或 2–3 個組別）輸出，避免達到字數上限而被截斷。
9. 如果"competitionName"包含年份，即只保留比賽名，因為年份訊息在"year"已經有了。例如全港東區跳繩比賽2026， "competitionName":"全港東區跳繩比賽"，"year":"2026"
結構如下：
{
  "type": "jump_rope_benchmarks",
  "benchmarks": [
    {
      "year": 2025,
      "competitionName": "全港分齡跳繩比賽",
      "eventName": "30秒單車步",
      "divisionLabel": "",
      "ageMin": 12,
      "ageMax": 13,
      "gender": "M",
      "tier": "normal",
      "results": [
        { "rank": 1, "score": 92, "name": "吳璟瑜", "team": "香港花式跳繩會" },
        { "rank": 2, "score": 88, "name": "屈信衡", "team": "Stunning" }
      ]
    }
  ]
}`;
  }

  // --- Event Handlers ---
  el.backBtn.addEventListener("click", navigateBack);
  el.undoBtn.addEventListener("click", performUndo);
  el.toastUndoBtn.addEventListener("click", () => {
    el.toast.classList.add("hidden");
    performUndo();
  });

  // Expand/collapse long rank lists & click-to-inspect opponent in Compare View
  el.compareList.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-inspect-bm]");
    if (chip) {
      inspectRankChipFromElement(chip);
      return;
    }
    const btn = e.target.closest("[data-toggle-ranks]");
    if (!btn) return;
    const key = btn.getAttribute("data-toggle-ranks");
    if (expandedRankCards.has(key)) expandedRankCards.delete(key);
    else expandedRankCards.add(key);
    if (nav.view === "detail") renderDetailView();
  });

  // Dedicated Opponent & Club Scout page + profile modal handlers
  if (el.opponentsBtn) {
    el.opponentsBtn.addEventListener("click", () => goTo("opponents"));
  }
  if (el.oppSearchInput) {
    el.oppSearchInput.addEventListener("input", renderOpponentsPage);
  }
  [el.oppFilterAge, el.oppFilterGender, el.oppFilterCompetition, el.oppFilterTeam, el.oppFilterEvent].forEach((sel) => {
    if (sel) sel.addEventListener("change", renderOpponentsPage);
  });
  if (el.oppFilterTop3) {
    el.oppFilterTop3.addEventListener("change", renderOpponentsPage);
  }
  if (el.oppClearSearchBtn) {
    el.oppClearSearchBtn.addEventListener("click", () => {
      el.oppSearchInput.value = "";
      if (el.oppFilterAge) el.oppFilterAge.value = "ALL";
      if (el.oppFilterGender) el.oppFilterGender.value = "ALL";
      if (el.oppFilterCompetition) el.oppFilterCompetition.value = "ALL";
      if (el.oppFilterTeam) el.oppFilterTeam.value = "ALL";
      if (el.oppFilterEvent) el.oppFilterEvent.value = "ALL";
      el.oppFilterTop3.checked = false;
      renderOpponentsPage();
    });
  }
  if (el.oppTeamsDirectory) {
    el.oppTeamsDirectory.addEventListener("click", (e) => {
      if (e.target.closest("[data-toggle-opp-teams]")) {
        oppTeamsExpanded = !oppTeamsExpanded;
        renderOpponentsPage();
        return;
      }
      const btn = e.target.closest("[data-pick-team]");
      if (!btn) return;
      const teamName = btn.getAttribute("data-pick-team");
      if (el.oppFilterTeam) {
        el.oppFilterTeam.value = el.oppFilterTeam.value === teamName ? "ALL" : teamName;
      }
      renderOpponentsPage();
    });
  }
  if (el.oppResultsList) {
    el.oppResultsList.addEventListener("click", (e) => {
      const row = e.target.closest("[data-open-opp-name]");
      if (!row) return;
      openOpponentProfile(row.getAttribute("data-open-opp-name"), row.getAttribute("data-open-opp-team"));
    });
  }
  if (el.studentRecommendCard) {
    el.studentRecommendCard.addEventListener("click", (e) => {
      const editBioBtn = e.target.closest("[data-rec-edit-bio]");
      if (editBioBtn) {
        goTo("studentForm", { editStudentId: nav.studentId });
        return;
      }
      const recItem = e.target.closest("[data-rec-event-id]");
      if (!recItem) return;
      goTo("detail", { studentId: nav.studentId, eventId: recItem.getAttribute("data-rec-event-id") });
    });
  }
  if (el.opponentModalBody) {
    el.opponentModalBody.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest("[data-jump-bm-id]");
      if (jumpBtn) {
        const bmId = jumpBtn.getAttribute("data-jump-bm-id");
        const compKey = jumpBtn.getAttribute("data-jump-comp-key");
        if (!bmId) return;
        const snap = {
          ...currentNavSnapshot(),
          reopenOpponent: activeOpponentProfileCtx ? { ...activeOpponentProfileCtx } : null,
        };
        nav.historyStack.push(snap);
        if (nav.historyStack.length > 30) nav.historyStack.shift();
        nav.forwardStack = [];
        el.opponentModal.classList.add("hidden");
        goTo("benchmarks", { focusCompKey: compKey, focusBmId: bmId, skipHistoryPush: true });
        return;
      }

      const teamBtn = e.target.closest("[data-search-team]");
      if (!teamBtn) return;
      const teamName = teamBtn.getAttribute("data-search-team");
      el.opponentModal.classList.add("hidden");
      goTo("opponents", { initialTeam: teamName });
    });
  }
  if (el.opponentModal) {
    el.opponentModal.addEventListener("click", (e) => {
      if (e.target === el.opponentModal) el.opponentModal.classList.add("hidden");
    });
  }

  if (el.studentAchievementsCard) {
    el.studentAchievementsCard.addEventListener("click", (e) => {
      const s = getStudent(nav.studentId);
      if (!s) return;
      if (e.target.closest("[data-add-ach]")) {
        openAchievementModal(s, null);
        return;
      }
      const editBtn = e.target.closest("[data-edit-ach]");
      if (editBtn) {
        const achId = editBtn.getAttribute("data-edit-ach");
        const ach = (s.achievements || []).find((a) => a.id === achId);
        if (ach) openAchievementModal(s, ach);
        return;
      }
      const delBtn = e.target.closest("[data-del-ach]");
      if (delBtn) {
        const achId = delBtn.getAttribute("data-del-ach");
        if (!confirm("確定刪除這筆參賽／獲獎紀錄嗎？")) return;
        pushUndo("刪除參賽紀錄");
        s.achievements = (s.achievements || []).filter((a) => a.id !== achId);
        s.updatedAt = Date.now();
        saveState();
        renderEventsView();
        showToast("已刪除參賽紀錄", { undoable: true });
      }
    });
  }

  // Batch benchmark import handlers
  el.copyAiPromptBtn.addEventListener("click", async () => {
    const promptText = buildAiConvertPrompt();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
        showToast("已複製 AI 轉換指令（已自動同步你的跳繩項目清單）！");
        return;
      }
    } catch (err) {
      // fallback below
    }
    const ta = document.createElement("textarea");
    ta.value = promptText;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("已複製 AI 轉換指令！");
    } catch (e) {
      showToast("請手動複製指令");
    }
    ta.remove();
  });

  function renderBmImportPreview() {
    if (!pendingBmImportPlan) return;
    const plan = pendingBmImportPlan;
    const { added, updated, same } = plan.counts;
    const actionableTotal = added + updated;

    const selectedItems = plan.items.filter((it) => it.status !== "same" && it.selected);
    const selAdded = selectedItems.filter((it) => it.status === "new").length;
    const selUpdated = selectedItems.filter((it) => it.status === "update").length;
    const selNewEvents = Array.from(
      new Set(selectedItems.filter((it) => !it.resolvedEventId).map((it) => it.resolvedEventName))
    );
    const newEvtMsg = selNewEvents.length ? `｜自動建立新項目：${selNewEvents.join("、")}` : "";

    const warnPrefix = plan.recoveryWarning ? `${plan.recoveryWarning} ` : "";
    el.bmImportSummaryText.textContent =
      actionableTotal === 0
        ? `${warnPrefix}此檔案全部 ${same} 個組別都已在資料庫中，無須重複匯入。`
        : `${warnPrefix}共 ${plan.items.length} 個組別（已勾選 ${selectedItems.length} / ${actionableTotal} 組可匯入；已存在 ${same} 組）${newEvtMsg}`;

    if (el.bmImportSelectBar) {
      el.bmImportSelectBar.classList.toggle("hidden", actionableTotal === 0);
    }

    const badgeFor = (st) =>
      st === "new"
        ? `<span class="bm-import-status-badge bm-status-new">新增</span>`
        : st === "update"
        ? `<span class="bm-import-status-badge bm-status-update">更新</span>`
        : `<span class="bm-import-status-badge bm-status-same">已存在</span>`;

    el.bmImportPreviewList.innerHTML = plan.items
      .map((it, idx) => {
        const isSame = it.status === "same";
        const checked = !isSame && it.selected;
        return `
          <div class="bm-import-preview-row ${!isSame && !checked ? "is-unchecked" : ""}">
            <label class="bm-import-check-label ${isSame ? "is-disabled" : ""}">
              <input type="checkbox" data-bm-import-idx="${idx}" ${checked ? "checked" : ""} ${isSame ? "disabled" : ""} />
              <span><strong>${it.year} ${escapeHtml(it.competitionName)}</strong> · ${escapeHtml(
          it.resolvedEventName
        )} · ${escapeHtml(formatBenchmarkDivisionLabel(it, true))} (${it.results.length}人)</span>
            </label>
            ${badgeFor(it.status)}
          </div>
        `;
      })
      .join("");

    el.confirmBmImportBtn.disabled = selectedItems.length === 0;
    el.confirmBmImportBtn.textContent =
      actionableTotal === 0
        ? "全部組別已存在（無須匯入）"
        : selectedItems.length === 0
        ? "請至少勾選 1 個組別"
        : `✓ 確認匯入已選 ${selectedItems.length} 組（新增 ${selAdded}、更新 ${selUpdated}）`;
  }

  el.bmImportFileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const { parsed, warning } = parseRobustBenchmarkJson(String(reader.result));
        const plan = buildBenchmarkImportPlan(parsed);
        plan.recoveryWarning = warning || "";
        plan.items.forEach((it) => {
          it.selected = it.status !== "same";
        });
        pendingBmImportPlan = plan;
        renderBmImportPreview();
        el.bmImportPreviewCard.classList.remove("hidden");
        if (warning) {
          showToast("偵測到檔案被 AI 截斷，已自動搶救截斷前的完整紀錄");
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        showToast(`讀取失敗：${err && err.message ? err.message : "請確認為有效的比賽成績 JSON 檔"}`);
      }
    };
    reader.readAsText(file);
  });

  if (el.bmImportPreviewList) {
    el.bmImportPreviewList.addEventListener("change", (e) => {
      const cb = e.target.closest("[data-bm-import-idx]");
      if (!cb || !pendingBmImportPlan) return;
      const idx = Number(cb.getAttribute("data-bm-import-idx"));
      const item = pendingBmImportPlan.items[idx];
      if (!item || item.status === "same") return;
      item.selected = cb.checked;
      renderBmImportPreview();
    });
  }

  if (el.bmImportSelectAllBtn) {
    el.bmImportSelectAllBtn.addEventListener("click", () => {
      if (!pendingBmImportPlan) return;
      pendingBmImportPlan.items.forEach((it) => {
        if (it.status !== "same") it.selected = true;
      });
      renderBmImportPreview();
    });
  }

  if (el.bmImportDeselectAllBtn) {
    el.bmImportDeselectAllBtn.addEventListener("click", () => {
      if (!pendingBmImportPlan) return;
      pendingBmImportPlan.items.forEach((it) => {
        if (it.status !== "same") it.selected = false;
      });
      renderBmImportPreview();
    });
  }

  el.cancelBmImportBtn.addEventListener("click", () => {
    pendingBmImportPlan = null;
    el.bmImportPreviewCard.classList.add("hidden");
  });

  el.confirmBmImportBtn.addEventListener("click", () => {
    if (!pendingBmImportPlan) return;
    const selectedItems = pendingBmImportPlan.items.filter((it) => it.status !== "same" && it.selected);
    if (selectedItems.length === 0) {
      showToast("請至少勾選 1 個要匯入的組別");
      return;
    }
    pushUndo(`批量匯入 ${selectedItems.length} 組比賽成績`);

    const neededNewEvents = Array.from(
      new Set(selectedItems.filter((it) => !it.resolvedEventId).map((it) => it.resolvedEventName))
    );
    const createdEventIds = new Map();
    for (const evtName of neededNewEvents) {
      const existing = state.events.find((e) => e.name.trim().toLowerCase() === evtName.trim().toLowerCase());
      if (existing) {
        createdEventIds.set(evtName, existing.id);
      } else {
        const newEvt = { id: uid("evt"), name: evtName, createdAt: Date.now(), updatedAt: Date.now() };
        state.events.push(newEvt);
        createdEventIds.set(evtName, newEvt.id);
      }
    }

    let added = 0;
    let updated = 0;
    let skipped = 0;
    const nowTs = Date.now();
    for (const it of pendingBmImportPlan.items) {
      if (it.status === "same" || !it.selected) {
        skipped++;
        continue;
      }
      const eventId = it.resolvedEventId || createdEventIds.get(it.resolvedEventName);
      if (!eventId) continue;

      const targetKey = benchmarkDivisionKey(it, eventId);
      const existing = state.benchmarks.find(
        (b) => (it.existingId && b.id === it.existingId) || (it.id && b.id === it.id) || benchmarkDivisionKey(b) === targetKey
      );

      if (existing) {
        if (areBenchmarkResultsEqual(existing.results, it.results)) {
          skipped++;
        } else {
          existing.results = it.results;
          existing.ageMin = it.ageMin;
          existing.ageMax = it.ageMax;
          existing.tier = inferBenchmarkTier(it);
          if (cleanDivisionLabel(it.divisionLabel)) existing.divisionLabel = cleanDivisionLabel(it.divisionLabel);
          existing.updatedAt = nowTs;
          updated++;
        }
      } else {
        const newBm = {
          id: it.id || uid("bm"),
          year: it.year,
          competitionName: it.competitionName,
          eventId,
          gender: it.gender,
          tier: inferBenchmarkTier(it),
          ageMin: it.ageMin,
          ageMax: it.ageMax,
          results: it.results,
          createdAt: nowTs,
          updatedAt: nowTs,
        };
        if (cleanDivisionLabel(it.divisionLabel)) newBm.divisionLabel = cleanDivisionLabel(it.divisionLabel);
        state.benchmarks.push(newBm);
        added++;
      }
    }

    state.benchmarks = dedupeBenchmarksList(state.benchmarks);
    saveState();
    pendingBmImportPlan = null;
    el.bmImportPreviewCard.classList.add("hidden");
    showToast(
      `匯入完成！新增 ${added} 組${updated ? `、更新 ${updated} 組` : ""}${skipped ? `、略過重複 ${skipped} 組` : ""}`,
      { undoable: true }
    );
    goTo("benchmarks", { skipHistoryPush: true });
  });

  if (el.openAddBenchmarkBtn) {
    el.openAddBenchmarkBtn.addEventListener("click", () => {
      goTo("benchmarkEditor", {
        preselectEventId: el.bmFilterEvent && el.bmFilterEvent.value !== "ALL" ? el.bmFilterEvent.value : null,
      });
    });
  }

  if (el.topbarBatchBtn) {
    el.topbarBatchBtn.addEventListener("click", () => goTo("batch"));
  }
  if (el.topbarStudentsBtn) {
    el.topbarStudentsBtn.addEventListener("click", () => goTo("students"));
  }

  el.openAddStudentBtn.addEventListener("click", () => goTo("studentForm", { editStudentId: null }));
  el.emptyAddStudentBtn.addEventListener("click", () => goTo("studentForm", { editStudentId: null }));
  el.cancelStudentFormBtn.addEventListener("click", navigateBack);

  el.benchmarksBtn.addEventListener("click", () => {
    goTo("benchmarks", { preselectEventId: nav.view === "detail" ? nav.eventId : null });
  });

  el.studentSearchInput.addEventListener("input", renderStudentsView);

  // Student cards
  el.studentsGrid.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-stu]");
    if (editBtn) {
      e.stopPropagation();
      goTo("studentForm", { editStudentId: editBtn.getAttribute("data-edit-stu") });
      return;
    }
    const card = e.target.closest("[data-student-id]");
    if (!card) return;
    goTo("events", { studentId: card.getAttribute("data-student-id") });
  });
  el.studentsGrid.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      if (e.target.closest("[data-edit-stu]")) return;
      const card = e.target.closest("[data-student-id]");
      if (card) {
        e.preventDefault();
        goTo("events", { studentId: card.getAttribute("data-student-id") });
      }
    }
  });

  // Event cards
  el.eventsGrid.addEventListener("click", (e) => {
    const card = e.target.closest("[data-event-id]");
    if (!card) return;
    goTo("detail", { eventId: card.getAttribute("data-event-id") });
  });
  el.eventsGrid.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const card = e.target.closest("[data-event-id]");
      if (card) {
        e.preventDefault();
        goTo("detail", { eventId: card.getAttribute("data-event-id") });
      }
    }
  });

  // Detail switchers
  el.quickSwitchStudent.addEventListener("change", (e) => {
    nav.studentId = e.target.value;
    const s = getStudent(nav.studentId);
    const ev = getEvent(nav.eventId);
    if (s && ev) el.breadcrumbText.textContent = `${s.name} › ${ev.name}`;
    el.lastSaveFeedback.classList.add("hidden");
    resetRecordInputs();
    renderDetailView();
  });

  el.quickSwitchEvent.addEventListener("change", (e) => {
    nav.eventId = e.target.value;
    const s = getStudent(nav.studentId);
    const ev = getEvent(nav.eventId);
    if (s && ev) el.breadcrumbText.textContent = `${s.name} › ${ev.name}`;
    el.lastSaveFeedback.classList.add("hidden");
    resetRecordInputs();
    renderDetailView();
  });

  el.showBenchmarkLines.addEventListener("change", () => {
    if (nav.view === "detail") renderDetailView();
  });

  el.showAllBenchmarksToggle.addEventListener("change", () => {
    if (nav.view === "detail") renderDetailView();
  });

  // Student banner actions
  el.editStudentBtn.addEventListener("click", () => goTo("studentForm", { editStudentId: nav.studentId }));
  el.activeStudentAvatarBtn.addEventListener("click", () => {
    const s = getStudent(nav.studentId);
    if (s && s.avatarType === "image" && s.avatarImage && el.avatarLightboxModal) {
      el.avatarLightboxImg.src = s.avatarImage;
      el.avatarLightboxImg.alt = s.name;
      el.avatarLightboxName.textContent = s.name;
      el.avatarLightboxModal.classList.remove("hidden");
      return;
    }
    goTo("studentForm", { editStudentId: nav.studentId });
  });

  if (el.avatarLightboxCropBtn) {
    el.avatarLightboxCropBtn.addEventListener("click", () => {
      const s = getStudent(nav.studentId);
      if (el.avatarLightboxModal) el.avatarLightboxModal.classList.add("hidden");
      if (!s || !s.avatarImage) {
        goTo("studentForm", { editStudentId: nav.studentId });
        return;
      }
      openPhotoCropper(s.avatarImage, (croppedDataUrl) => {
        pushUndo("剪裁學生頭像");
        s.avatarType = "image";
        s.avatarImage = croppedDataUrl;
        s.updatedAt = Date.now();
        saveState();
        renderEventsView();
        showToast("已更新頭像剪裁", { undoable: true });
      });
    });
  }

  if (el.avatarLightboxEditBtn) {
    el.avatarLightboxEditBtn.addEventListener("click", () => {
      if (el.avatarLightboxModal) el.avatarLightboxModal.classList.add("hidden");
      goTo("studentForm", { editStudentId: nav.studentId });
    });
  }

  if (el.avatarLightboxModal) {
    el.avatarLightboxModal.addEventListener("click", (e) => {
      if (e.target === el.avatarLightboxModal) el.avatarLightboxModal.classList.add("hidden");
    });
  }

  el.deleteStudentBtn.addEventListener("click", () => {
    const s = getStudent(nav.studentId);
    if (!s) return;
    const count = getStudentTotalRecords(s.id).length;
    if (!confirm(`確定要刪除學生「${s.name}」及其 ${count} 筆訓練紀錄嗎？`)) return;
    pushUndo(`刪除學生「${s.name}」`);
    state.students = state.students.filter((item) => item.id !== s.id);
    state.records = state.records.filter((r) => r.studentId !== s.id);
    saveState();
    goTo("students");
    showToast(`已刪除學生「${s.name}」`, { undoable: true });
  });

  // Record Form (Detail View)
  el.scoreInput.addEventListener("input", updateFalseStartPreview);

  el.falseStartBtn.addEventListener("click", () => {
    falseStartActive = !falseStartActive;
    el.falseStartBtn.classList.toggle("active", falseStartActive);
    el.falseStartBtn.setAttribute("aria-pressed", String(falseStartActive));
    updateFalseStartPreview();
  });

  el.recordDateTime.addEventListener("input", () => {
    isTimeManuallyEdited = true;
  });

  el.resetNowBtn.addEventListener("click", () => {
    isTimeManuallyEdited = false;
    el.recordDateTime.value = toDatetimeLocalValue(Date.now());
  });

  el.recordForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const rawVal = el.scoreInput.value.trim();
    const parsed = parseFloat(rawVal);
    if (rawVal === "" || !isValidHalfStep(parsed)) {
      showToast("請輸入有效的跳繩下數（可輸入整數或 .5 下）");
      el.scoreInput.focus();
      return;
    }

    const rawCount = roundHalf(parsed);
    const appliedFalseStart = falseStartActive;
    const count = appliedFalseStart ? Math.max(0, roundHalf(rawCount - 10)) : rawCount;

    let ts;
    if (isTimeManuallyEdited && el.recordDateTime.value) {
      ts = new Date(el.recordDateTime.value).getTime();
      if (Number.isNaN(ts)) ts = Date.now();
    } else {
      ts = Date.now();
    }

    const beforeRecs = getRecordsChronological(nav.studentId, nav.eventId);
    const prevBest = beforeRecs.length ? Math.max(...beforeRecs.map((r) => r.count)) : null;

    const newRec = {
      id: uid("rec"),
      studentId: nav.studentId,
      eventId: nav.eventId,
      count,
      ...(appliedFalseStart ? { falseStart: true, rawCount } : {}),
      ts,
      note: el.recordNote.value.trim(),
      createdAt: Date.now(),
    };

    pushUndo(`記錄 ${count} 下`);
    state.records.push(newRec);
    saveState();

    const afterRecs = getRecordsChronological(nav.studentId, nav.eventId);
    const idx = afterRecs.findIndex((r) => r.id === newRec.id);
    const brokePb = prevBest !== null && count > prevBest;
    const pbGain = brokePb ? roundHalf(count - prevBest) : 0;

    let feedbackMsg = appliedFalseStart
      ? `已儲存 ${count} 下（原跳 ${rawCount} 下，偷步扣 10 下｜${formatDate(ts)} ${formatTime(ts)}）`
      : `已儲存 ${count} 下（${formatDate(ts)} ${formatTime(ts)}）`;
    if (brokePb) {
      feedbackMsg = `🎉 新個人最佳（PB）！${count} 下（打破舊紀錄 +${pbGain} 下｜${formatDate(ts)} ${formatTime(ts)}）`;
    } else if (idx > 0) {
      const diff = roundHalf(count - afterRecs[idx - 1].count);
      if (diff > 0) feedbackMsg += ` · 比前次進步 +${diff} 下`;
      else if (diff < 0) feedbackMsg += ` · 比前次少 ${Math.abs(diff)} 下`;
      else feedbackMsg += ` · 與前次持平`;
    }

    el.lastSaveFeedback.textContent = feedbackMsg;
    el.lastSaveFeedback.classList.toggle("is-pb", brokePb);
    el.lastSaveFeedback.classList.remove("hidden");

    if (brokePb) {
      triggerPbCelebration();
    }

    resetRecordInputs();
    renderDetailView();
    el.scoreInput.focus();
    showToast(
      brokePb
        ? `🏆 新 PB！${count} 下（+${pbGain} 下）`
        : appliedFalseStart
        ? `已扣偷步存為 ${count} 下`
        : `已儲存 ${count} 下`,
      { undoable: true }
    );
  });

  // Chart Range Filter
  document.querySelectorAll(".filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      nav.range = chip.getAttribute("data-range");
      renderDetailView();
    });
  });

  // History Table Edit / Delete
  el.historyTableBody.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-rec]");
    const delBtn = e.target.closest("[data-del-rec]");

    if (delBtn) {
      const id = delBtn.getAttribute("data-del-rec");
      if (!confirm("確定要刪除這筆跳繩紀錄嗎？")) return;
      pushUndo("刪除訓練紀錄");
      state.records = state.records.filter((r) => r.id !== id);
      saveState();
      renderDetailView();
      showToast("已刪除紀錄", { undoable: true });
      return;
    }

    if (editBtn) {
      const id = editBtn.getAttribute("data-edit-rec");
      const rec = state.records.find((r) => r.id === id);
      if (!rec) return;
      openEditModal({
        type: "record",
        id: rec.id,
        title: "修改訓練紀錄",
        submitText: "儲存變更",
        fieldsHtml: `
          <div class="field-box">
            <label class="field-label" for="editRecCount">跳繩下數（支援 0.5 下）</label>
            <input id="editRecCount" type="number" inputmode="decimal" min="0" max="9999" step="0.5" value="${rec.count}" required />
          </div>
          <div class="field-box">
            <label class="field-label" for="editRecTime">日期與時間</label>
            <input id="editRecTime" type="datetime-local" value="${toDatetimeLocalValue(rec.ts)}" required />
          </div>
          <div class="field-box">
            <label class="field-label" for="editRecNote">備註</label>
            <input id="editRecNote" type="text" maxlength="60" value="${escapeHtml(rec.note || "")}" />
          </div>
        `,
      });
    }
  });

  // --- Batch View Handlers ---
  el.batchEventSelect.addEventListener("change", () => {
    batchState.eventId = el.batchEventSelect.value;
    // Keep unsaved typed scores intact so switching event after typing never loses data!
    batchState.savedInSession.clear();
    renderBatchList();
    let filledCount = 0;
    for (const [, d] of batchState.drafts.entries()) {
      if (d && d.raw && d.raw.trim() !== "") filledCount++;
    }
    if (filledCount > 0) {
      const evName = getEvent(batchState.eventId)?.name || "項目";
      showToast(`已切換至「${evName}」，保留了 ${filledCount} 筆未儲存下數`);
    }
  });

  el.batchStudentsList.addEventListener("input", (e) => {
    const inp = e.target.closest("[data-batch-input]");
    if (!inp) return;
    const stuId = inp.getAttribute("data-batch-input");
    const cur = batchState.drafts.get(stuId) || { raw: "", falseStart: false };
    cur.raw = inp.value;
    if (cur.raw.trim() === "" && !cur.falseStart) {
      batchState.drafts.delete(stuId);
    } else {
      batchState.drafts.set(stuId, cur);
    }
    const row = inp.closest(".batch-row");
    if (row) {
      row.classList.toggle("has-value", cur.raw.trim() !== "");
      // Live update false-start preview tag if active
      const existingTag = row.querySelector(".fs-tag");
      if (cur.falseStart && cur.raw.trim() !== "" && !Number.isNaN(parseFloat(cur.raw))) {
        const finalScore = Math.max(0, roundHalf(parseFloat(cur.raw) - 10));
        if (existingTag) {
          existingTag.textContent = `實得 ${finalScore}`;
        } else {
          const box = row.querySelector(".batch-score-box");
          if (box) box.insertAdjacentHTML("beforeend", `<span class="fs-tag">實得 ${finalScore}</span>`);
        }
      } else if (existingTag) {
        existingTag.remove();
      }
    }
    updateBatchFooterStats();
  });

  el.batchStudentsList.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const inp = e.target.closest("[data-batch-input]");
    if (!inp) return;
    e.preventDefault();
    const allInputs = Array.from(el.batchStudentsList.querySelectorAll("[data-batch-input]"));
    const idx = allInputs.indexOf(inp);
    if (idx >= 0 && idx < allInputs.length - 1) {
      allInputs[idx + 1].focus();
      allInputs[idx + 1].select();
    }
  });

  el.batchStudentsList.addEventListener("click", (e) => {
    const fsBtn = e.target.closest("[data-batch-fs]");
    if (fsBtn) {
      const stuId = fsBtn.getAttribute("data-batch-fs");
      const cur = batchState.drafts.get(stuId) || { raw: "", falseStart: false };
      cur.falseStart = !cur.falseStart;
      batchState.drafts.set(stuId, cur);
      renderBatchList();
      const input = el.batchStudentsList.querySelector(`[data-batch-input="${stuId}"]`);
      if (input) input.focus();
      return;
    }

    const saveBtn = e.target.closest("[data-batch-save-one]");
    if (saveBtn) {
      const stuId = saveBtn.getAttribute("data-batch-save-one");
      const draft = batchState.drafts.get(stuId);
      if (draft && draft.raw.trim() !== "" && isValidHalfStep(parseFloat(draft.raw))) {
        pushUndo("批量記錄成績");
      }
      const res = saveBatchStudentRecord(stuId);
      if (res && res.saved) {
        saveState();
        renderBatchList();
        if (res.isPb) triggerPbCelebration();
        showToast(res.isPb ? `🏆 新 PB！(+${res.pbGain} 下)` : "已記錄成績", { undoable: true });
      } else {
        showToast("請先輸入該學生的下數");
      }
    }
  });

  el.batchSaveAllBtn.addEventListener("click", () => {
    const ids = Array.from(batchState.drafts.keys()).filter((id) => {
      const d = batchState.drafts.get(id);
      return d && d.raw.trim() !== "" && isValidHalfStep(parseFloat(d.raw));
    });
    if (ids.length === 0) return;
    pushUndo(`批量儲存 ${ids.length} 筆成績`);
    let savedCount = 0;
    let pbCount = 0;
    for (const stuId of ids) {
      const res = saveBatchStudentRecord(stuId);
      if (res && res.saved) {
        savedCount++;
        if (res.isPb) pbCount++;
      }
    }
    if (savedCount > 0) {
      saveState();
      renderBatchList();
      openBatchSummaryModal();
      showToast(
        pbCount > 0
          ? `已儲存 ${savedCount} 人成績（🎉 ${pbCount} 位刷新 PB！）`
          : `已一次儲存 ${savedCount} 位學生的成績！`,
        { undoable: true }
      );
    }
  });

  if (el.batchSummaryCopyBtn) {
    el.batchSummaryCopyBtn.addEventListener("click", () => {
      const report = buildBatchWhatsAppReport();
      copyTextToClipboard(report, "已複製 WhatsApp 課堂戰報！可直接貼上發送");
    });
  }

  if (el.batchSummaryModal) {
    el.batchSummaryModal.addEventListener("click", (e) => {
      if (e.target === el.batchSummaryModal) el.batchSummaryModal.classList.add("hidden");
    });
  }

  if (el.batchReportCard) {
    el.batchReportCard.addEventListener("click", (e) => {
      if (!e.target.closest("[data-copy-batch-report]")) return;
      const report = buildBatchWhatsAppReport();
      copyTextToClipboard(report, "已複製 WhatsApp 課堂戰報！可直接貼上發送");
    });
  }

  if (el.copyStudentReportBtn) {
    el.copyStudentReportBtn.addEventListener("click", () => {
      const s = getStudent(nav.studentId);
      if (!s) return;
      const report = buildStudentWhatsAppReport(s);
      copyTextToClipboard(report, `已複製「${s.name}」WhatsApp 進度戰報！`);
    });
  }

  el.batchClearInputsBtn.addEventListener("click", () => {
    batchState.drafts.clear();
    renderBatchList();
    showToast("已清空未儲存欄位");
  });

  // --- Benchmarks Modal Handlers ---
  el.bmRanksGrid.addEventListener("input", (e) => {
    const inp = e.target.closest("[data-rank-idx]");
    if (!inp) return;
    const idx = Number(inp.getAttribute("data-rank-idx"));
    const cur = bmDraftRanks[idx];
    if (cur && typeof cur === "object") {
      cur.score = inp.value;
    } else {
      bmDraftRanks[idx] = { score: inp.value, name: "", team: "" };
    }
  });

  el.bmRanksGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-rank]");
    if (!btn) return;
    const idx = Number(btn.getAttribute("data-remove-rank"));
    bmDraftRanks.splice(idx, 1);
    renderBmRanksGrid();
  });

  el.bmAddRankBtn.addEventListener("click", () => {
    bmDraftRanks.push({ score: "", name: "", team: "" });
    renderBmRanksGrid();
  });

  el.bmApplyQuickPasteBtn.addEventListener("click", () => {
    const raw = el.bmQuickPaste.value.trim();
    if (!raw) return;
    const nums = raw
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter((s) => s !== "" && !Number.isNaN(parseFloat(s)) && parseFloat(s) >= 0)
      .map((s) => ({ score: String(roundHalf(parseFloat(s))), name: "", team: "" }));
    if (nums.length === 0) {
      showToast("請輸入有效數字，例如：80, 79, 69, 68");
      return;
    }
    // Trim trailing empty slots so new quick-paste entries append right after the last filled rank
    const existing = bmDraftRanks.slice();
    while (existing.length > 0) {
      const last = existing[existing.length - 1];
      const sc = last && typeof last === "object" ? String(last.score ?? "").trim() : String(last ?? "").trim();
      if (sc === "") existing.pop();
      else break;
    }
    const startRank = existing.length + 1;
    bmDraftRanks = [...existing, ...nums];
    const endRank = bmDraftRanks.length;
    el.bmQuickPaste.value = "";
    renderBmRanksGrid();
    showToast(
      startRank === 1
        ? `已填入第 1 至第 ${endRank} 名成績`
        : `已接續加入第 ${startRank} 至第 ${endRank} 名成績`
    );
  });

  el.bmCancelEditBtn.addEventListener("click", () => {
    resetBenchmarkForm(el.bmFilterEvent.value !== "ALL" ? el.bmFilterEvent.value : null);
    navigateBack();
  });

  el.bmFilterEvent.addEventListener("change", () => {
    renderBenchmarksList();
  });

  if (el.bmDivisionLabel) {
    el.bmDivisionLabel.addEventListener("change", () => {
      const parsed = parseHkGradeToAgeRange(el.bmDivisionLabel.value);
      if (!parsed) return;
      el.bmDivisionLabel.value = parsed.divisionLabel;
      el.bmAgeMin.value = String(parsed.ageMin);
      el.bmAgeMax.value = String(parsed.ageMax);
      if (parsed.inferredGender) el.bmGender.value = parsed.inferredGender;
    });
  }

  el.benchmarkForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const year = parseInt(el.bmYear.value, 10);
    const competitionName = el.bmName.value.trim();
    const eventId = el.bmEvent.value;
    const gender = el.bmGender.value;
    const tier = el.bmTier && el.bmTier.value === "challenge" ? "challenge" : "normal";
    const divisionLabel = el.bmDivisionLabel ? cleanDivisionLabel(el.bmDivisionLabel.value) : "";
    const ageMin = parseInt(el.bmAgeMin.value, 10);
    const ageMax = parseInt(el.bmAgeMax.value, 10);

    if (!competitionName || Number.isNaN(year) || Number.isNaN(ageMin) || Number.isNaN(ageMax) || ageMin > ageMax) {
      showToast("請檢查年份、比賽名稱及年齡範圍（最小年齡不可大於最大年齡）");
      return;
    }

    const results = computeStandardCompetitionRanks(bmDraftRanks);

    if (results.length === 0) {
      showToast("請至少輸入一個名次的下數");
      return;
    }

    const cleanCompName = cleanBenchmarkCompetitionName(competitionName, tier);
    const dupKey = benchmarkDivisionKey({ year, competitionName: cleanCompName, eventId, ageMin, ageMax, gender, tier, divisionLabel });
    const dupMatch = !editingBenchmarkId
      ? state.benchmarks.find((b) => benchmarkDivisionKey(b) === dupKey)
      : null;

    if (dupMatch && !confirm("比賽成績庫已有相同年份、比賽名稱、項目與年齡性別組別，要直接更新覆蓋該組別的成績嗎？")) {
      return;
    }

    pushUndo(editingBenchmarkId || dupMatch ? "更新比賽成績" : "新增比賽成績");
    if (editingBenchmarkId || dupMatch) {
      const targetId = editingBenchmarkId || dupMatch.id;
      const existing = state.benchmarks.find((b) => b.id === targetId);
      if (existing) {
        existing.year = year;
        existing.competitionName = cleanCompName;
        existing.eventId = eventId;
        existing.gender = gender;
        existing.tier = tier;
        if (divisionLabel) existing.divisionLabel = divisionLabel;
        else delete existing.divisionLabel;
        existing.ageMin = ageMin;
        existing.ageMax = ageMax;
        existing.results = results;
        existing.updatedAt = Date.now();
      }
      showToast("已更新比賽成績", { undoable: true });
    } else {
      const newBm = {
        id: uid("bm"),
        year,
        competitionName: cleanCompName,
        eventId,
        gender,
        tier,
        ageMin,
        ageMax,
        results,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      if (divisionLabel) newBm.divisionLabel = divisionLabel;
      state.benchmarks.push(newBm);
      showToast("已儲存比賽成績", { undoable: true });
    }

    saveState();
    resetBenchmarkForm(eventId);
    if (nav.view === "benchmarkEditor") {
      navigateBack();
    } else {
      renderBenchmarksList();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "events") renderEventsView();
    }
  });

  el.benchmarksList.addEventListener("click", (e) => {
    const renameCompBtn = e.target.closest("[data-rename-bm-comp]");
    if (renameCompBtn) {
      e.stopPropagation();
      const compKey = renameCompBtn.getAttribute("data-rename-bm-comp");
      const sepIdx = compKey.indexOf("::");
      const oldYear = parseInt(compKey.slice(0, sepIdx), 10);
      const oldName = compKey.slice(sepIdx + 2);
      const count = state.benchmarks.filter((b) => b.year === oldYear && b.competitionName === oldName).length;
      openEditModal({
        type: "comp-rename",
        oldYear,
        oldName,
        title: "編輯比賽名稱與年份",
        submitText: "套用到全部組別",
        fieldsHtml: `
          <div class="field-box">
            <label class="field-label" for="editCompYear">比賽年份</label>
            <input id="editCompYear" type="number" min="1990" max="2099" value="${oldYear}" required />
          </div>
          <div class="field-box">
            <label class="field-label" for="editCompName">比賽名稱（會同步更新此賽事全部 ${count} 個組別）</label>
            <input id="editCompName" type="text" maxlength="60" value="${escapeHtml(oldName)}" required />
          </div>
        `,
      });
      return;
    }

    const compBtn = e.target.closest("[data-toggle-bm-comp]");
    if (compBtn) {
      const compKey = compBtn.getAttribute("data-toggle-bm-comp");
      if (expandedBenchmarkComps.has(compKey)) expandedBenchmarkComps.delete(compKey);
      else expandedBenchmarkComps.add(compKey);
      renderBenchmarksList();
      return;
    }

    const delEvtBtn = e.target.closest("[data-del-bm-evt]");
    if (delEvtBtn) {
      e.stopPropagation();
      const evtKey = delEvtBtn.getAttribute("data-del-bm-evt");
      const parts = evtKey.split("::");
      if (parts.length < 3) return;
      const compYear = parseInt(parts[0], 10);
      const compName = parts.slice(1, -1).join("::");
      const evId = parts[parts.length - 1];
      const evName = getEvent(evId)?.name || "此項目";
      const targets = state.benchmarks.filter(
        (b) => b.year === compYear && b.competitionName === compName && (b.eventId || "unknown") === evId
      );
      if (targets.length === 0) return;
      if (!confirm(`確定刪除「${compYear}年 ${compName}」中「${evName}」的全部 ${targets.length} 個組別成績嗎？`)) {
        return;
      }
      pushUndo(`刪除「${evName}」全部組別`);
      const targetIds = new Set(targets.map((b) => b.id));
      state.benchmarks = state.benchmarks.filter((b) => !targetIds.has(b.id));
      expandedBenchmarkEvents.delete(evtKey);
      saveState();
      renderBenchmarksList();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "events") renderEventsView();
      showToast(`已刪除「${evName}」共 ${targets.length} 個組別`, { undoable: true });
      return;
    }

    const evtBtn = e.target.closest("[data-toggle-bm-evt]");
    if (evtBtn) {
      const evtKey = evtBtn.getAttribute("data-toggle-bm-evt");
      if (expandedBenchmarkEvents.has(evtKey)) expandedBenchmarkEvents.delete(evtKey);
      else expandedBenchmarkEvents.add(evtKey);
      renderBenchmarksList();
      return;
    }

    const divBtn = e.target.closest("[data-toggle-bm-div]");
    if (divBtn) {
      const bmId = divBtn.getAttribute("data-toggle-bm-div");
      if (expandedBenchmarkDivs.has(bmId)) expandedBenchmarkDivs.delete(bmId);
      else expandedBenchmarkDivs.add(bmId);
      renderBenchmarksList();
      return;
    }

    const chip = e.target.closest("[data-inspect-bm]");
    if (chip) {
      inspectRankChipFromElement(chip);
      return;
    }

    const toggleBtn = e.target.closest("[data-toggle-ranks]");
    if (toggleBtn) {
      const key = toggleBtn.getAttribute("data-toggle-ranks");
      if (expandedRankCards.has(key)) expandedRankCards.delete(key);
      else expandedRankCards.add(key);
      renderBenchmarksList();
      return;
    }

    const editBtn = e.target.closest("[data-edit-bm]");
    const delBtn = e.target.closest("[data-del-bm]");

    if (delBtn) {
      const id = delBtn.getAttribute("data-del-bm");
      if (!confirm("確定刪除這筆比賽成績基準嗎？")) return;
      pushUndo("刪除比賽基準");
      state.benchmarks = state.benchmarks.filter((b) => b.id !== id);
      saveState();
      renderBenchmarksList();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "events") renderEventsView();
      showToast("已刪除比賽基準", { undoable: true });
      return;
    }

    if (editBtn) {
      const id = editBtn.getAttribute("data-edit-bm");
      if (!id) return;
      goTo("benchmarkEditor", { editBenchmarkId: id });
    }
  });

  // --- Manage Events Page ---
  function renderEventAliasEditorPills(aliases) {
    if (!aliases || aliases.length === 0) {
      return `<span class="muted-text" style="font-size:0.78rem;">尚未新增別名</span>`;
    }
    return aliases
      .map(
        (a, idx) =>
          `<span class="event-alias-pill">${escapeHtml(a)}<button type="button" data-remove-evt-alias="${idx}" aria-label="移除別名 ${escapeHtml(
            a
          )}">✕</button></span>`
      )
      .join("");
  }

  function renderManageEventsList() {
    el.manageEventsList.innerHTML = state.events
      .map((ev) => {
        const recCount = state.records.filter((r) => r.eventId === ev.id).length;
        const aliases = normalizeEventAliases(ev.aliases);
        const aliasHtml =
          aliases.length > 0
            ? `<div class="manage-item-aliases">${aliases
                .map((a) => `<span class="event-alias-pill">${escapeHtml(a)}</span>`)
                .join("")}</div>`
            : "";
        return `
          <li class="manage-item">
            <div style="min-width:0;flex:1;">
              <div class="manage-item-title">${escapeHtml(ev.name)}</div>
              <div class="muted-text">${recCount} 筆紀錄${aliases.length ? ` · ${aliases.length} 個別名` : ""}</div>
              ${aliasHtml}
            </div>
            <div class="row-actions">
              <button type="button" class="mini-btn" data-rename-evt="${ev.id}">編輯</button>
              <button type="button" class="mini-btn" data-del-evt="${ev.id}">刪除</button>
            </div>
          </li>
        `;
      })
      .join("");
  }

  // --- Settings Hub & Manage Tags Page ---
  el.settingsBtn.addEventListener("click", () => goTo("settings"));
  el.settingsManageEventsBtn.addEventListener("click", () => goTo("manageEvents"));
  el.settingsManageTagsBtn.addEventListener("click", () => goTo("manageTags"));
  el.settingsDataBtn.addEventListener("click", () => goTo("data"));
  el.quickAddEventBtn.addEventListener("click", () => goTo("manageEvents"));

  function renderManageTagsList() {
    const allTags = getAllUniqueTags();
    if (allTags.length === 0) {
      el.manageTagsList.innerHTML = "";
      el.manageTagsEmpty.classList.remove("hidden");
      return;
    }
    el.manageTagsEmpty.classList.add("hidden");
    el.manageTagsList.innerHTML = allTags
      .map(({ name, count }) => {
        const schedText = formatTagScheduleText(name);
        return `
        <li class="manage-item">
          <div class="tags-wrap" style="flex-direction:column;align-items:flex-start;gap:4px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${renderTagHtml(name, "font-size:0.86rem;padding:4px 11px;")}
              <span class="muted-text">${count} 位學生</span>
            </div>
            ${
              schedText
                ? `<span class="tag-schedule-badge">📅 ${escapeHtml(schedText)}</span>`
                : `<span class="muted-text" style="font-size:0.76rem;">未設定上課時間</span>`
            }
          </div>
          <div class="row-actions">
            <button type="button" class="mini-btn" data-schedule-tag="${escapeHtml(name)}">上課時間</button>
            <button type="button" class="mini-btn" data-rename-tag="${escapeHtml(name)}">改名</button>
            <button type="button" class="mini-btn" data-del-tag="${escapeHtml(name)}">刪除</button>
          </div>
        </li>
      `;
      })
      .join("");
  }

  el.manageTagsList.addEventListener("click", (e) => {
    const schedBtn = e.target.closest("[data-schedule-tag]");
    const renameBtn = e.target.closest("[data-rename-tag]");
    const delBtn = e.target.closest("[data-del-tag]");

    if (schedBtn) {
      const tagName = schedBtn.getAttribute("data-schedule-tag");
      const cur = (state.tagSchedules && state.tagSchedules[tagName]) || { days: [], time: "" };
      const selectedDays = new Set(Array.isArray(cur.days) ? cur.days.map(Number) : []);
      const dayOrder = [1, 2, 3, 4, 5, 6, 0];
      openEditModal({
        type: "tag-schedule",
        tagName,
        title: `設定「${tagName}」上課時間`,
        submitText: "儲存上課時間",
        fieldsHtml: `
          <div class="field-box">
            <label class="field-label">每週上課日子（可複選多日）</label>
            <div class="weekday-picker" id="editTagWeekdayPicker">
              ${dayOrder
                .map(
                  (d) =>
                    `<button type="button" class="weekday-pill ${selectedDays.has(d) ? "selected" : ""}" data-weekday="${d}">週${
                      WEEKDAY_LABELS[d]
                    }</button>`
                )
                .join("")}
            </div>
          </div>
          <div class="field-box">
            <label class="field-label" for="editTagSchedTime">上課時間（選填，例如：17:00 或 16:30–18:00）</label>
            <input id="editTagSchedTime" type="text" maxlength="30" placeholder="例：17:00" value="${escapeHtml(cur.time || "")}" />
          </div>
          <div class="muted-text" style="font-size:0.8rem;">💡 設定後，主頁選擇「📅 今日上堂優先」時，當日上課的同學會自動置頂顯示；全部取消勾選可清除上課時間。</div>
        `,
      });
      return;
    }

    if (renameBtn) {
      const oldName = renameBtn.getAttribute("data-rename-tag");
      openEditModal({
        type: "tag-rename",
        oldName,
        title: "修改標籤名稱",
        submitText: "儲存變更",
        fieldsHtml: `
          <div class="field-box">
            <label class="field-label" for="editTagNewName">新標籤名稱（若與現有標籤同名會自動合併）</label>
            <input id="editTagNewName" type="text" maxlength="20" value="${escapeHtml(oldName)}" required />
          </div>
        `,
      });
      return;
    }

    if (delBtn) {
      const tagName = delBtn.getAttribute("data-del-tag");
      const affectedCount = state.students.filter((s) => (s.tags || []).includes(tagName)).length;
      if (!confirm(`確定刪除標籤「${tagName}」？（會從 ${affectedCount} 位學生移除此標籤，不會刪除學生本身）`)) {
        return;
      }
      pushUndo(`刪除標籤「${tagName}」`);
      const nowTs = Date.now();
      state.students.forEach((s) => {
        if ((s.tags || []).includes(tagName)) {
          s.tags = s.tags.filter((t) => t !== tagName);
          s.updatedAt = nowTs;
        }
      });
      if (state.tagSchedules && state.tagSchedules[tagName]) {
        delete state.tagSchedules[tagName];
      }
      nav.selectedTags = nav.selectedTags.filter((t) => t !== tagName);
      batchState.selectedTags = batchState.selectedTags.filter((t) => t !== tagName);
      saveState();
      renderManageTagsList();
      showToast(`已刪除標籤「${tagName}」`, { undoable: true });
    }
  });

  el.addEventForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = el.newEventName.value.trim();
    if (!name) return;
    if (state.events.some((ev) => ev.name === name)) {
      showToast("已有相同名稱的項目");
      return;
    }
    state.events.push({
      id: uid("evt"),
      name,
      aliases: [],
      createdAt: Date.now(),
    });
    saveState();
    el.newEventName.value = "";
    renderManageEventsList();
    if (nav.view === "events") renderEventsView();
    if (nav.view === "detail") renderDetailView();
    if (nav.view === "batch") renderBatchView();
    showToast(`已新增項目「${name}」`);
  });

  el.manageEventsList.addEventListener("click", (e) => {
    const renameBtn = e.target.closest("[data-rename-evt]");
    const delBtn = e.target.closest("[data-del-evt]");

    if (renameBtn) {
      const id = renameBtn.getAttribute("data-rename-evt");
      const ev = getEvent(id);
      if (!ev) return;
      const draftAliases = normalizeEventAliases(ev.aliases);
      openEditModal({
        type: "event",
        id: ev.id,
        draftAliases,
        title: "編輯跳繩項目與別名",
        submitText: "儲存變更",
        fieldsHtml: `
          <div class="field-box">
            <label class="field-label" for="editEvtName">項目名稱</label>
            <input id="editEvtName" type="text" maxlength="40" value="${escapeHtml(ev.name)}" required />
          </div>
          <div class="field-box">
            <label class="field-label" for="editEvtAliasInput">比賽別名（會自動同步至 AI 轉換指令與匯入配對）</label>
            <div class="alias-editor-box">
              <div class="alias-add-row">
                <input id="editEvtAliasInput" type="text" maxlength="60" placeholder="例如：前雙腳跳（可用逗號一次加多個）" />
                <button type="button" id="addEvtAliasBtn" class="secondary-btn" style="padding:8px 12px;flex-shrink:0;">+ 加入</button>
              </div>
              <div id="editEvtAliasesWrap" class="manage-item-aliases">${renderEventAliasEditorPills(draftAliases)}</div>
            </div>
          </div>
        `,
      });
    }

    if (delBtn) {
      if (state.events.length <= 1) {
        showToast("至少需保留一個跳繩項目");
        return;
      }
      const id = delBtn.getAttribute("data-del-evt");
      const ev = getEvent(id);
      if (!ev) return;
      const recCount = state.records.filter((r) => r.eventId === id).length;
      if (!confirm(`確定刪除「${ev.name}」？（連同此項目的 ${recCount} 筆紀錄）`)) return;
      state.events = state.events.filter((item) => item.id !== id);
      state.records = state.records.filter((r) => r.eventId !== id);
      state.benchmarks = state.benchmarks.filter((b) => b.eventId !== id);
      saveState();
      renderManageEventsList();
      if (nav.view === "detail" && nav.eventId === id) {
        goTo("events", { studentId: nav.studentId });
      } else if (nav.view === "events") {
        renderEventsView();
      } else if (nav.view === "batch") {
        batchState.eventId = state.events[0]?.id || null;
        renderBatchView();
      }
      showToast(`已刪除項目「${ev.name}」`);
    }
  });

  // --- Dedicated Student Form Submit ---
  el.studentForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!studentFormContext) return;

    const name = document.getElementById("editStuName").value.trim();
    const gender = document.getElementById("editStuGender").value;
    const birthday = document.getElementById("editStuBirthday").value;
    const pendingTagInput = document.getElementById("editTagInput");
    if (pendingTagInput && pendingTagInput.value.trim()) {
      pendingTagInput.value
        .split(/[,，、]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => {
          if (!studentFormContext.draftTags.includes(t)) studentFormContext.draftTags.push(t);
        });
    }
    if (!name) return;

    if (studentFormContext.type === "student-add") {
      pushUndo(`新增學生「${name}」`);
      const newStu = {
        id: uid("stu"),
        name,
        gender,
        birthday,
        tags: [...studentFormContext.draftTags],
        color: getStudentAvatarBg(gender),
        avatarType: studentFormContext.draftAvatar.avatarType,
        avatarEmoji: studentFormContext.draftAvatar.avatarEmoji,
        avatarImage: studentFormContext.draftAvatar.avatarImage,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      state.students.unshift(newStu);
      saveState();
      studentFormContext = null;
      navigateBack();
      showToast(`已新增學生「${name}」`, { undoable: true });
    } else {
      const stu = getStudent(studentFormContext.id);
      if (!stu) return;
      pushUndo(`編輯學生「${stu.name}」`);
      stu.name = name;
      stu.gender = gender;
      stu.birthday = birthday;
      stu.tags = [...studentFormContext.draftTags];
      stu.color = getStudentAvatarBg(gender);
      stu.avatarType = studentFormContext.draftAvatar.avatarType;
      stu.avatarEmoji = studentFormContext.draftAvatar.avatarEmoji;
      stu.avatarImage = studentFormContext.draftAvatar.avatarImage;
      stu.updatedAt = Date.now();
      saveState();
      studentFormContext = null;
      navigateBack();
      showToast("已更新學生資料", { undoable: true });
    }
  });

  // --- Shared Quick Edit Modal (Record / Event Rename) ---
  function openEditModal(ctx) {
    editContext = ctx;
    el.editModalTitle.textContent = ctx.title;
    el.editModalSubmitBtn.textContent = ctx.submitText || "儲存變更";
    el.editModalFields.innerHTML = ctx.fieldsHtml;
    el.editModal.classList.remove("hidden");
  }

  if (el.editModalFields) {
    const commitDraftAliasInput = () => {
      if (!editContext || editContext.type !== "event") return;
      const inp = document.getElementById("editEvtAliasInput");
      if (!inp) return;
      const val = inp.value.trim();
      if (!val) return;
      const added = normalizeEventAliases(val);
      editContext.draftAliases = normalizeEventAliases([...(editContext.draftAliases || []), ...added]);
      inp.value = "";
      const wrap = document.getElementById("editEvtAliasesWrap");
      if (wrap) wrap.innerHTML = renderEventAliasEditorPills(editContext.draftAliases);
    };

    el.editModalFields.addEventListener("click", (e) => {
      const addAliasBtn = e.target.closest("#addEvtAliasBtn");
      if (addAliasBtn) {
        commitDraftAliasInput();
        return;
      }
      const remAliasBtn = e.target.closest("[data-remove-evt-alias]");
      if (remAliasBtn && editContext && editContext.type === "event") {
        const idx = Number(remAliasBtn.getAttribute("data-remove-evt-alias"));
        if (!Number.isNaN(idx) && Array.isArray(editContext.draftAliases)) {
          editContext.draftAliases.splice(idx, 1);
          const wrap = document.getElementById("editEvtAliasesWrap");
          if (wrap) wrap.innerHTML = renderEventAliasEditorPills(editContext.draftAliases);
        }
        return;
      }
      const dayBtn = e.target.closest("[data-weekday]");
      if (!dayBtn) return;
      dayBtn.classList.toggle("selected");
    });
    el.editModalFields.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target && e.target.id === "editEvtAliasInput") {
        e.preventDefault();
        commitDraftAliasInput();
      }
    });
    el.editModalFields.addEventListener("change", (e) => {
      if (e.target && e.target.id === "editAchCategory") {
        const cat = e.target.value;
        const meta = getAchievementCategoryMeta(cat);
        const hintEl = document.getElementById("editAchRuleHint");
        const customWrap = document.getElementById("editAchCustomWrap");
        if (hintEl) hintEl.textContent = meta.ruleDesc;
        if (customWrap) customWrap.classList.toggle("hidden", cat !== "other");
      }
    });
  }

  el.editModalForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!editContext) return;

    if (editContext.type === "record") {
      const rec = state.records.find((r) => r.id === editContext.id);
      if (!rec) return;
      const rawCount = parseFloat(document.getElementById("editRecCount").value);
      const timeVal = document.getElementById("editRecTime").value;
      const note = document.getElementById("editRecNote").value.trim();
      if (!isValidHalfStep(rawCount)) {
        showToast("請輸入有效下數（整數或 .5）");
        return;
      }
      const ts = new Date(timeVal).getTime();
      pushUndo("修改訓練紀錄");
      rec.count = roundHalf(rawCount);
      if (!Number.isNaN(ts)) rec.ts = ts;
      rec.note = note;
      rec.updatedAt = Date.now();
      saveState();
      renderDetailView();
      showToast("已更新訓練紀錄", { undoable: true });
    } else if (editContext.type === "event") {
      const ev = getEvent(editContext.id);
      if (!ev) return;
      const name = document.getElementById("editEvtName").value.trim();
      if (!name) return;
      const pendingAliasInput = document.getElementById("editEvtAliasInput");
      const extraAliases = pendingAliasInput && pendingAliasInput.value.trim()
        ? normalizeEventAliases(pendingAliasInput.value)
        : [];
      const nextAliases = normalizeEventAliases([...(editContext.draftAliases || []), ...extraAliases]).filter(
        (a) => a.replace(/\s+/g, "").toLowerCase() !== name.replace(/\s+/g, "").toLowerCase()
      );
      pushUndo(`編輯項目「${ev.name}」`);
      ev.name = name;
      ev.aliases = nextAliases;
      ev.updatedAt = Date.now();
      saveState();
      renderManageEventsList();
      if (nav.view === "events") renderEventsView();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "batch") renderBatchView();
      showToast("已更新項目與別名（AI 轉換指令已同步）", { undoable: true });
    } else if (editContext.type === "tag-rename") {
      const oldName = editContext.oldName;
      const newName = document.getElementById("editTagNewName").value.trim();
      if (!newName || newName === oldName) {
        el.editModal.classList.add("hidden");
        editContext = null;
        return;
      }
      pushUndo(`改名標籤「${oldName}」`);
      const nowTs = Date.now();
      state.students.forEach((s) => {
        if ((s.tags || []).includes(oldName)) {
          const updated = [];
          for (const t of s.tags) {
            const mapped = t === oldName ? newName : t;
            if (!updated.includes(mapped)) updated.push(mapped);
          }
          s.tags = updated;
          s.updatedAt = nowTs;
        }
      });
      if (state.tagSchedules && state.tagSchedules[oldName]) {
        if (!state.tagSchedules[newName]) {
          state.tagSchedules[newName] = state.tagSchedules[oldName];
        }
        delete state.tagSchedules[oldName];
      }
      nav.selectedTags = Array.from(new Set(nav.selectedTags.map((t) => (t === oldName ? newName : t))));
      batchState.selectedTags = Array.from(new Set(batchState.selectedTags.map((t) => (t === oldName ? newName : t))));
      saveState();
      renderManageTagsList();
      showToast(`已將標籤「${oldName}」改為「${newName}」`, { undoable: true });
    } else if (editContext.type === "tag-schedule") {
      const tagName = editContext.tagName;
      const picker = document.getElementById("editTagWeekdayPicker");
      const timeInp = document.getElementById("editTagSchedTime");
      const days = picker
        ? Array.from(picker.querySelectorAll("[data-weekday].selected")).map((b) => Number(b.getAttribute("data-weekday")))
        : [];
      const time = timeInp ? timeInp.value.trim() : "";
      pushUndo(`設定「${tagName}」上課時間`);
      if (!state.tagSchedules) state.tagSchedules = {};
      if (days.length > 0 || time) {
        state.tagSchedules[tagName] = { days, time };
        showToast(`已儲存「${tagName}」上課時間`, { undoable: true });
      } else {
        delete state.tagSchedules[tagName];
        showToast(`已清除「${tagName}」上課時間`, { undoable: true });
      }
      saveState();
      renderManageTagsList();
    } else if (editContext.type === "comp-rename") {
      const newYear = parseInt(document.getElementById("editCompYear").value, 10);
      const newName = document.getElementById("editCompName").value.trim();
      if (!newName || Number.isNaN(newYear)) return;
      if (newYear === editContext.oldYear && newName === editContext.oldName) {
        el.editModal.classList.add("hidden");
        editContext = null;
        return;
      }
      pushUndo(`修改比賽名稱「${editContext.oldName}」`);
      const nowTs = Date.now();
      let updatedCnt = 0;
      state.benchmarks.forEach((b) => {
        if (b.year === editContext.oldYear && b.competitionName === editContext.oldName) {
          b.year = newYear;
          b.competitionName = newName;
          b.updatedAt = nowTs;
          updatedCnt++;
        }
      });
      const oldKey = `${editContext.oldYear}::${editContext.oldName}`;
      const newKey = `${newYear}::${newName}`;
      if (expandedBenchmarkComps.has(oldKey)) {
        expandedBenchmarkComps.delete(oldKey);
        expandedBenchmarkComps.add(newKey);
      }
      Array.from(expandedBenchmarkEvents).forEach((k) => {
        if (k.startsWith(`${oldKey}::`)) {
          expandedBenchmarkEvents.delete(k);
          expandedBenchmarkEvents.add(`${newKey}${k.slice(oldKey.length)}`);
        }
      });
      saveState();
      renderBenchmarksList();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "events") renderEventsView();
      showToast(`已更新 ${updatedCnt} 個組別為「${newYear}年 ${newName}」`, { undoable: true });
    } else if (editContext.type === "achievement-add" || editContext.type === "achievement-edit") {
      const s = getStudent(editContext.studentId);
      if (!s) return;
      const yearVal = parseInt(document.getElementById("editAchYear").value, 10);
      const category = document.getElementById("editAchCategory").value;
      const customInp = document.getElementById("editAchCustomName");
      const customName = customInp ? customInp.value.trim() : "";
      const noteInp = document.getElementById("editAchNote");
      const note = noteInp ? noteInp.value.trim() : "";
      if (Number.isNaN(yearVal) || yearVal < 1990 || yearVal > 2099) {
        showToast("請輸入有效年份");
        return;
      }
      if (category === "other" && !customName) {
        showToast("請輸入比賽名稱");
        return;
      }
      pushUndo(editContext.type === "achievement-edit" ? "編輯參賽紀錄" : "新增參賽紀錄");
      if (!Array.isArray(s.achievements)) s.achievements = [];
      const nowTs = Date.now();
      if (editContext.type === "achievement-edit") {
        const existing = s.achievements.find((a) => a.id === editContext.achId);
        if (existing) {
          existing.year = yearVal;
          existing.category = category;
          existing.customName = category === "other" ? customName : "";
          existing.note = note;
          existing.updatedAt = nowTs;
        }
      } else {
        s.achievements.push({
          id: uid("ach"),
          year: yearVal,
          category,
          customName: category === "other" ? customName : "",
          note,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      }
      s.updatedAt = nowTs;
      saveState();
      renderEventsView();
      if (nav.view === "detail") renderDetailView();
      showToast(editContext.type === "achievement-edit" ? "已更新參賽紀錄" : "已新增參賽紀錄", { undoable: true });
    }

    el.editModal.classList.add("hidden");
    editContext = null;
  });

  // --- Offline Status, Backup Reminder & Smart Merge Sync Engine ---
  function recordLastSync(actionLabel) {
    try {
      const payload = { ts: Date.now(), label: actionLabel };
      localStorage.setItem(LAST_SYNC_KEY, JSON.stringify(payload));
    } catch (e) {
      // ignore storage errors
    }
    if (el.storageUsageInfo) {
      try {
        const serialized = localStorage.getItem(STORAGE_KEY) || JSON.stringify(state);
        const bytes = serialized.length * 2;
        const kb = Math.max(1, Math.round(bytes / 1024));
        const pct = Math.min(100, Math.round((kb / 5000) * 100));
        el.storageUsageInfo.textContent = `約 ${kb.toLocaleString()} KB / 5,000 KB (${pct}%)`;
      } catch (e) {
        el.storageUsageInfo.textContent = "正常";
      }
    }
    updateBackupReminderUI();
  }

  function getBackupReminderStatus() {
    const recCount = state.records.length;
    if (recCount === 0 && state.students.length === 0) return { needsBackup: false, reason: "" };
    try {
      const raw = localStorage.getItem(LAST_SYNC_KEY);
      if (!raw) {
        if (recCount >= 5) {
          return {
            needsBackup: true,
            reason: `你已累積 ${recCount} 筆訓練紀錄但尚未備份，建議匯出 JSON 存至 iCloud Drive 保障資料安全。`,
          };
        }
        return { needsBackup: false, reason: "" };
      }
      const info = JSON.parse(raw);
      const daysSince = Math.floor((Date.now() - Number(info.ts || 0)) / (24 * 60 * 60 * 1000));
      if (daysSince >= 14) {
        return {
          needsBackup: true,
          reason: `距離上次備份已過 ${daysSince} 天，建議定期匯出 JSON 備份至 iCloud Drive。`,
        };
      }
    } catch (e) {}
    return { needsBackup: false, reason: "" };
  }

  function updateBackupReminderUI() {
    const status = getBackupReminderStatus();
    [el.topbarBackupDot, el.bottomNavBackupDot, el.settingsDataBackupDot].forEach((dot) => {
      if (dot) dot.classList.toggle("hidden", !status.needsBackup);
    });
    if (el.backupReminderBanner) {
      if (status.needsBackup) {
        el.backupReminderBanner.classList.remove("hidden");
        el.backupReminderBanner.textContent = `⚠️ ${status.reason}`;
      } else {
        el.backupReminderBanner.classList.add("hidden");
        el.backupReminderBanner.textContent = "";
      }
    }
  }

  function updateOfflineStatusUI() {
    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    el.offlineStatusBox.classList.toggle("is-offline", isOffline);
    if (isOffline) {
      el.offlineStatusTitle.textContent = "目前離線（本機正常運作）";
    } else if (swRegistered) {
      el.offlineStatusTitle.textContent = "✓ 已就緒（無網絡亦可打開）";
    } else if (typeof location !== "undefined" && location.protocol === "file:") {
      el.offlineStatusTitle.textContent = "✓ 本機檔案模式";
    } else {
      el.offlineStatusTitle.textContent = "✓ 已啟用（資料存於本機）";
    }

    try {
      const raw = localStorage.getItem(LAST_SYNC_KEY);
      if (raw) {
        const info = JSON.parse(raw);
        el.lastSyncInfo.textContent = `${info.label || "同步"} ${formatDate(info.ts)} ${formatTime(info.ts)}`;
      } else {
        el.lastSyncInfo.textContent = "尚未記錄";
      }
    } catch (e) {
      el.lastSyncInfo.textContent = "尚未記錄";
    }
    updateStorageUsageUI();
    updateBackupReminderUI();
  }

  function itemTimestamp(item) {
    return Number(item && (item.updatedAt || item.createdAt || 0));
  }

  function computeSmartMerge(currentState, incomingRaw) {
    const incoming = migrateState(incomingRaw);
    const merged = {
      version: 3,
      students: currentState.students.map((s) => ({
        ...s,
        tags: [...(s.tags || [])],
        achievements: Array.isArray(s.achievements) ? s.achievements.map((a) => ({ ...a })) : [],
      })),
      events: currentState.events.map((e) => ({ ...e })),
      records: currentState.records.map((r) => ({ ...r })),
      benchmarks: currentState.benchmarks.map((b) => ({
        ...b,
        results: Array.isArray(b.results) ? b.results.map((x) => ({ ...x })) : [],
      })),
      tagSchedules: { ...(incoming.tagSchedules || {}), ...(currentState.tagSchedules || {}) },
      settings: { ...(currentState.settings || normalizeSettings(null)) },
    };

    const summary = {
      events: { added: 0, updated: 0, skipped: 0 },
      students: { added: 0, updated: 0, skipped: 0 },
      records: { added: 0, updated: 0, skipped: 0 },
      benchmarks: { added: 0, updated: 0, skipped: 0 },
    };

    // 1. Merge Events (map same-name events to avoid duplicates)
    const eventById = new Map(merged.events.map((e) => [e.id, e]));
    const eventByName = new Map(merged.events.map((e) => [e.name.trim().toLowerCase(), e]));
    const eventIdRemap = new Map();

    for (const inEv of incoming.events) {
      const byId = eventById.get(inEv.id);
      if (byId) {
        let changed = false;
        const mergedAliases = normalizeEventAliases([...(byId.aliases || []), ...(inEv.aliases || [])]);
        if (mergedAliases.length !== (byId.aliases || []).length) {
          byId.aliases = mergedAliases;
          changed = true;
        }
        if (itemTimestamp(inEv) > itemTimestamp(byId) && inEv.name !== byId.name) {
          byId.name = inEv.name;
          byId.updatedAt = itemTimestamp(inEv);
          changed = true;
        }
        if (changed) summary.events.updated++;
        else summary.events.skipped++;
        continue;
      }
      const normName = (inEv.name || "").trim().toLowerCase();
      const byName = eventByName.get(normName);
      if (byName) {
        eventIdRemap.set(inEv.id, byName.id);
        const mergedAliases = normalizeEventAliases([...(byName.aliases || []), ...(inEv.aliases || [])]);
        if (mergedAliases.length !== (byName.aliases || []).length) {
          byName.aliases = mergedAliases;
          summary.events.updated++;
        } else {
          summary.events.skipped++;
        }
      } else {
        const copy = { ...inEv, aliases: normalizeEventAliases(inEv.aliases) };
        merged.events.push(copy);
        eventById.set(copy.id, copy);
        eventByName.set(normName, copy);
        summary.events.added++;
      }
    }

    // 2. Merge Students
    const stuById = new Map(merged.students.map((s) => [s.id, s]));
    for (const inStu of incoming.students) {
      const localStu = stuById.get(inStu.id);
      if (!localStu) {
        const copy = {
          ...inStu,
          tags: [...(inStu.tags || [])],
          achievements: Array.isArray(inStu.achievements) ? inStu.achievements.map((a) => ({ ...a })) : [],
        };
        merged.students.push(copy);
        stuById.set(copy.id, copy);
        summary.students.added++;
      } else {
        const inTs = itemTimestamp(inStu);
        const locTs = itemTimestamp(localStu);
        let changed = false;

        // Union achievements across devices so no award history is ever lost
        const locAch = Array.isArray(localStu.achievements) ? localStu.achievements : [];
        const inAch = Array.isArray(inStu.achievements) ? inStu.achievements : [];
        const achById = new Map(locAch.map((a) => [a.id, a]));
        for (const a of inAch) {
          if (!achById.has(a.id)) {
            locAch.push({ ...a });
            achById.set(a.id, a);
            changed = true;
          }
        }
        localStu.achievements = locAch;

        if (inTs > locTs) {
          localStu.name = inStu.name || localStu.name;
          localStu.gender = inStu.gender || localStu.gender;
          localStu.birthday = inStu.birthday || localStu.birthday;
          localStu.tags = [...(inStu.tags || [])];
          localStu.color = inStu.color || localStu.color;
          localStu.avatarType = inStu.avatarType || localStu.avatarType;
          localStu.avatarEmoji = inStu.avatarEmoji || localStu.avatarEmoji;
          localStu.avatarImage = inStu.avatarImage || localStu.avatarImage;
          localStu.updatedAt = inTs;
          changed = true;
        } else {
          // Fill in any blank metadata without overwriting newer local edits
          if (!localStu.gender && inStu.gender) {
            localStu.gender = inStu.gender;
            changed = true;
          }
          if (!localStu.birthday && inStu.birthday) {
            localStu.birthday = inStu.birthday;
            changed = true;
          }
          if ((!localStu.avatarImage && inStu.avatarType === "image" && inStu.avatarImage) && localStu.avatarType === "text") {
            localStu.avatarType = "image";
            localStu.avatarImage = inStu.avatarImage;
            changed = true;
          }
        }

        if (changed) summary.students.updated++;
        else summary.students.skipped++;
      }
    }

    // 3. Merge Records (remap eventId + deduplicate by ID or exact signature)
    const recById = new Map(merged.records.map((r) => [r.id, r]));
    const recSigSet = new Set(merged.records.map((r) => `${r.studentId}|${r.eventId}|${r.ts}|${r.count}`));

    for (const inRec of incoming.records) {
      const mappedEventId = eventIdRemap.get(inRec.eventId) || inRec.eventId;
      const normalizedRec = { ...inRec, eventId: mappedEventId };
      const localRec = recById.get(normalizedRec.id);

      if (localRec) {
        if (itemTimestamp(normalizedRec) > itemTimestamp(localRec)) {
          localRec.count = normalizedRec.count;
          localRec.ts = normalizedRec.ts;
          localRec.note = normalizedRec.note;
          localRec.falseStart = normalizedRec.falseStart;
          localRec.rawCount = normalizedRec.rawCount;
          localRec.updatedAt = itemTimestamp(normalizedRec);
          summary.records.updated++;
        } else {
          summary.records.skipped++;
        }
      } else {
        const sig = `${normalizedRec.studentId}|${normalizedRec.eventId}|${normalizedRec.ts}|${normalizedRec.count}`;
        if (recSigSet.has(sig)) {
          summary.records.skipped++;
        } else {
          merged.records.push(normalizedRec);
          recById.set(normalizedRec.id, normalizedRec);
          recSigSet.add(sig);
          summary.records.added++;
        }
      }
    }

    // 4. Merge Benchmarks (dedupe by ID OR division key!)
    const bmById = new Map(merged.benchmarks.map((b) => [b.id, b]));
    const bmByKey = new Map(merged.benchmarks.map((b) => [benchmarkDivisionKey(b), b]));
    for (const inBm of incoming.benchmarks) {
      const mappedEventId = eventIdRemap.get(inBm.eventId) || inBm.eventId;
      const normalizedBm = {
        ...inBm,
        eventId: mappedEventId,
        results: Array.isArray(inBm.results) ? inBm.results.map((x) => ({ ...x })) : [],
      };
      const divKey = benchmarkDivisionKey(normalizedBm);
      const localBm = bmById.get(normalizedBm.id) || bmByKey.get(divKey);
      if (localBm) {
        if (itemTimestamp(normalizedBm) > itemTimestamp(localBm) && !areBenchmarkResultsEqual(localBm.results, normalizedBm.results)) {
          Object.assign(localBm, normalizedBm, { id: localBm.id });
          summary.benchmarks.updated++;
        } else {
          summary.benchmarks.skipped++;
        }
      } else {
        merged.benchmarks.push(normalizedBm);
        bmById.set(normalizedBm.id, normalizedBm);
        bmByKey.set(divKey, normalizedBm);
        summary.benchmarks.added++;
      }
    }

    return { mergedState: merged, incomingState: incoming, summary };
  }

  function showInlineMergePreview(filename, plan) {
    pendingImportPlan = plan;
    const { summary, incomingState } = plan;
    el.mergeFileDesc.textContent = `已讀取「${filename}」（檔案內共 ${incomingState.students.length} 位學生、${incomingState.records.length} 筆紀錄、${incomingState.benchmarks.length} 筆比賽基準）`;

    const box = (title, s) => `
      <div class="merge-stat-box">
        <span class="merge-stat-title">${title}</span>
        <span class="merge-stat-detail">+${s.added} 新增${s.updated ? ` · ${s.updated} 更新` : ""}</span>
        <span class="merge-stat-sub">相同略過：${s.skipped}</span>
      </div>
    `;

    el.mergePreviewBox.innerHTML = [
      box("學生名單", summary.students),
      box("訓練紀錄", summary.records),
      box("跳繩項目", summary.events),
      box("比賽基準", summary.benchmarks),
    ].join("");

    el.mergePreviewCard.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- Data Backup / Export / Demo Page ---
  el.closeMergePreviewBtn.addEventListener("click", () => {
    pendingImportPlan = null;
    el.mergePreviewCard.classList.add("hidden");
  });

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(val) {
    const s = String(val ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  }

  function buildCsv(records) {
    const header = ["學生姓名", "性別", "年齡", "標籤", "跳繩項目", "日期", "時間", "下數", "偷步", "備註"];
    const lines = [header.map(csvCell).join(",")];
    const sorted = records.slice().sort((a, b) => b.ts - a.ts);
    for (const r of sorted) {
      const s = getStudent(r.studentId);
      const ev = getEvent(r.eventId);
      const age = s ? calculateAge(s.birthday) : null;
      lines.push(
        [
          s ? s.name : "",
          s ? formatGender(s.gender) : "",
          age !== null ? `${age}` : "",
          s ? (s.tags || []).join(" / ") : "",
          ev ? ev.name : "",
          formatDate(r.ts),
          formatTime(r.ts),
          r.count,
          r.falseStart ? "是 (-10)" : "",
          r.note || "",
        ]
          .map(csvCell)
          .join(",")
      );
    }
    return "\uFEFF" + lines.join("\r\n");
  }

  el.exportJsonBtn.addEventListener("click", () => {
    const dateTag = formatDate(Date.now()).replace(/\//g, "-");
    downloadFile(`jump-rope-backup-${dateTag}.json`, JSON.stringify(state, null, 2), "application/json");
    recordLastSync("匯出備份");
    updateOfflineStatusUI();
    showToast("已匯出 JSON 備份（可存入 iCloud Drive）");
  });

  el.exportAllCsvBtn.addEventListener("click", () => {
    const dateTag = formatDate(Date.now()).replace(/\//g, "-");
    downloadFile(`jump-rope-all-${dateTag}.csv`, buildCsv(state.records), "text/csv;charset=utf-8");
    showToast("已匯出全部成績 CSV");
  });

  if (el.checkAppUpdateBtn) {
    el.checkAppUpdateBtn.addEventListener("click", async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        showToast("目前處於離線狀態，請連線後再更新版本");
        return;
      }
      showToast("正在抓取最新版本...");
      try {
        if (typeof caches !== "undefined") {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update()));
        }
      } catch (e) {
        // ignore and proceed to reload
      }
      if (typeof location !== "undefined" && location.reload) {
        location.reload();
      }
    });
  }

  el.exportStudentCsvBtn.addEventListener("click", () => {
    const s = getStudent(nav.studentId);
    const ev = getEvent(nav.eventId);
    if (!s || !ev) return;
    const recs = getRecordsChronological(s.id, ev.id);
    downloadFile(`${s.name}-${ev.name}.csv`, buildCsv(recs), "text/csv;charset=utf-8");
    showToast("已匯出此項目 CSV");
  });

  el.importJsonInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.events) || !Array.isArray(parsed.records)) {
          throw new Error("Invalid format");
        }
        const plan = computeSmartMerge(state, parsed);
        showInlineMergePreview(file.name || "備份檔案.json", plan);
      } catch (err) {
        showToast("匯入失敗：檔案格式不正確");
      } finally {
        el.importJsonInput.value = "";
      }
    };
    reader.readAsText(file);
  });

  el.confirmSmartMergeBtn.addEventListener("click", () => {
    if (!pendingImportPlan) return;
    pushUndo("智慧合併同步");
    const { mergedState, summary } = pendingImportPlan;
    state = mergedState;
    saveState();
    recordLastSync("智慧合併同步");
    el.mergePreviewCard.classList.add("hidden");
    pendingImportPlan = null;
    goTo("students");
    const totalAdded = summary.students.added + summary.records.added + summary.events.added + summary.benchmarks.added;
    const totalUpdated = summary.students.updated + summary.records.updated + summary.events.updated + summary.benchmarks.updated;
    showToast(`合併完成！新增 ${totalAdded} 項、更新 ${totalUpdated} 項`, { undoable: true });
  });

  el.confirmOverwriteImportBtn.addEventListener("click", () => {
    if (!pendingImportPlan) return;
    const { incomingState } = pendingImportPlan;
    if (!confirm(`確定要完全覆蓋這部裝置現有資料嗎？（將會改為檔案中的 ${incomingState.students.length} 位學生與 ${incomingState.records.length} 筆紀錄）`)) {
      return;
    }
    pushUndo("完整覆蓋還原");
    state = incomingState;
    saveState();
    recordLastSync("完整覆蓋還原");
    el.mergePreviewCard.classList.add("hidden");
    pendingImportPlan = null;
    goTo("students");
    showToast("已完整覆蓋並還原備份資料", { undoable: true });
  });

  function loadDemoData() {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;

    const demoStudents = [
      {
        id: "stu_demo_1",
        name: "陳小明",
        gender: "M",
        birthday: "2013-05-12",
        tags: ["進階班", "TeamA"],
        color: "#0f766e",
        avatarType: "emoji",
        avatarEmoji: "⚡",
        createdAt: now - 30 * day,
      },
      {
        id: "stu_demo_2",
        name: "李芷晴",
        gender: "F",
        birthday: "2014-03-20",
        tags: ["進階班", "TeamB"],
        color: "#0284c7",
        avatarType: "emoji",
        avatarEmoji: "⭐",
        createdAt: now - 25 * day,
      },
      {
        id: "stu_demo_3",
        name: "張子軒",
        gender: "M",
        birthday: "2017-08-15",
        tags: ["初級班"],
        color: "#7c3aed",
        avatarType: "text",
        createdAt: now - 20 * day,
      },
      {
        id: "stu_demo_4",
        name: "林嘉豪",
        gender: "M",
        birthday: "2012-11-02",
        tags: ["TeamA", "校隊"],
        color: "#d97706",
        avatarType: "emoji",
        avatarEmoji: "🔥",
        createdAt: now - 18 * day,
      },
    ];

    const demoRecords = [
      { id: "rec_demo_1", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 72, ts: now - 21 * day, note: "初次測試", createdAt: now },
      { id: "rec_demo_2", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 76.5, ts: now - 17 * day, note: "節奏較穩", createdAt: now },
      { id: "rec_demo_3", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 74, ts: now - 14 * day, note: "後段絆繩1次", createdAt: now },
      { id: "rec_demo_4", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 81, ts: now - 10 * day, note: "換用速度繩", createdAt: now },
      { id: "rec_demo_5", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 85.5, ts: now - 6 * day, note: "", createdAt: now },
      { id: "rec_demo_6", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 78, falseStart: true, rawCount: 88, ts: now - 3 * day, note: "起跳偷步", createdAt: now },
      { id: "rec_demo_7", studentId: "stu_demo_1", eventId: "evt_30s_bike", count: 89, ts: now - 1 * day, note: "突破個人最佳", createdAt: now },

      { id: "rec_demo_8", studentId: "stu_demo_1", eventId: "evt_30s_double", count: 34, ts: now - 14 * day, note: "", createdAt: now },
      { id: "rec_demo_9", studentId: "stu_demo_1", eventId: "evt_30s_double", count: 39.5, ts: now - 7 * day, note: "", createdAt: now },
      { id: "rec_demo_10", studentId: "stu_demo_1", eventId: "evt_30s_double", count: 42, ts: now - 2 * day, note: "手腕發力改善", createdAt: now },

      { id: "rec_demo_11", studentId: "stu_demo_2", eventId: "evt_3m_bike", count: 380, ts: now - 18 * day, note: "", createdAt: now },
      { id: "rec_demo_12", studentId: "stu_demo_2", eventId: "evt_3m_bike", count: 395.5, ts: now - 11 * day, note: "", createdAt: now },
      { id: "rec_demo_13", studentId: "stu_demo_2", eventId: "evt_3m_bike", count: 412, ts: now - 4 * day, note: "耐力提升", createdAt: now },

      { id: "rec_demo_14", studentId: "stu_demo_3", eventId: "evt_30s_forward", count: 58, ts: now - 10 * day, note: "", createdAt: now },
      { id: "rec_demo_15", studentId: "stu_demo_3", eventId: "evt_30s_forward", count: 64.5, ts: now - 3 * day, note: "", createdAt: now },

      { id: "rec_demo_16", studentId: "stu_demo_4", eventId: "evt_30s_bike", count: 78, ts: now - 9 * day, note: "", createdAt: now },
      { id: "rec_demo_17", studentId: "stu_demo_4", eventId: "evt_30s_bike", count: 82.5, ts: now - 2 * day, note: "", createdAt: now },
    ];

    const demoBenchmarks = [
      {
        id: "bm_demo_2025_east",
        year: 2025,
        competitionName: "東區錦標賽",
        eventId: "evt_30s_bike",
        ageMin: 12,
        ageMax: 15,
        gender: "M",
        results: [
          { rank: 1, score: 80 },
          { rank: 2, score: 79 },
          { rank: 3, score: 69 },
          { rank: 4, score: 68 },
        ],
        createdAt: now - 2,
      },
      {
        id: "bm_demo_2026_hk",
        year: 2026,
        competitionName: "年度香港跳繩分齡賽",
        eventId: "evt_30s_bike",
        ageMin: 12,
        ageMax: 15,
        gender: "M",
        results: [
          { rank: 1, score: 90 },
          { rank: 2, score: 89 },
          { rank: 3, score: 84 },
          { rank: 4, score: 80 },
        ],
        createdAt: now - 1,
      },
      {
        id: "bm_demo_2025_girls_3m",
        year: 2025,
        competitionName: "東區錦標賽",
        eventId: "evt_3m_bike",
        ageMin: 12,
        ageMax: 15,
        gender: "F",
        results: [
          { rank: 1, score: 420 },
          { rank: 2, score: 408 },
          { rank: 3, score: 392 },
          { rank: 4, score: 380 },
        ],
        createdAt: now,
      },
    ];

    DEFAULT_EVENTS.forEach((def) => {
      if (!state.events.some((e) => e.id === def.id)) {
        state.events.push({ ...def });
      }
    });

    demoStudents.forEach((ds) => {
      if (!state.students.some((s) => s.id === ds.id)) {
        state.students.push(ds);
      }
    });

    demoRecords.forEach((dr) => {
      if (!state.records.some((r) => r.id === dr.id)) {
        state.records.push(dr);
      }
    });

    demoBenchmarks.forEach((db) => {
      if (!state.benchmarks.some((b) => b.id === db.id)) {
        state.benchmarks.push(db);
      }
    });

    saveState();
    goTo("students");
    showToast("已載入示範學生、成績與歷年比賽基準");
  }

  el.loadDemoBtn.addEventListener("click", loadDemoData);
  el.demoOrResetBtn.addEventListener("click", loadDemoData);

  el.clearAllDataBtn.addEventListener("click", () => {
    if (!confirm("確定清空所有學生、跳繩紀錄與比賽基準嗎？項目設定將會保留預設項目。")) return;
    pushUndo("清空所有資料");
    state = {
      version: 3,
      savedAt: Date.now(),
      students: [],
      events: DEFAULT_EVENTS.map((e) => ({ ...e })),
      records: [],
      benchmarks: [],
      tagSchedules: {},
      settings: state.settings || normalizeSettings(null),
    };
    nav.selectedTags = [];
    batchState.selectedTags = [];
    batchState.drafts.clear();
    batchState.savedInSession.clear();
    saveState();
    goTo("students");
    showToast("已清空所有資料", { undoable: true });
  });

  // Close Quick Modals
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-close");
      const target = document.getElementById(targetId);
      if (target) target.classList.add("hidden");
    });
  });

  if (el.editModal) {
    el.editModal.addEventListener("click", (e) => {
      if (e.target === el.editModal) el.editModal.classList.add("hidden");
    });
  }

  // Register Service Worker for full offline gymnasium usage (with auto-refresh on update)
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof location !== "undefined" && (location.protocol === "https:" || location.protocol === "http:")) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !refreshing) {
        refreshing = true;
        location.reload();
      }
    });
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        swRegistered = true;
        updateOfflineStatusUI();
        if (reg && reg.update) reg.update().catch(() => {});
      })
      .catch((err) => {
        console.warn("SW registration skipped:", err);
      });
  }

  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("offline", () => {
      updateOfflineStatusUI();
      showToast("已進入離線模式，紀錄將繼續儲存在本機");
    });
    window.addEventListener("online", () => {
      updateOfflineStatusUI();
    });
    // Prevent accidental iOS Safari pinch-zoom on the page (cropper uses pointer events)
    document.addEventListener(
      "gesturestart",
      (e) => {
        if (!e.target || !e.target.closest || !e.target.closest("#cropStage")) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
    // Desktop Cmd+Z / Ctrl+Z Undo shortcut when not typing in an input
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : "";
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          if (undoStack.length > 0) {
            e.preventDefault();
            performUndo();
          }
        }
      }
    });
  }

  // Re-render chart cleanly on resize
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (nav.view === "detail") {
        const s = getStudent(nav.studentId);
        const ev = getEvent(nav.eventId);
        if (s && ev) {
          const allRecs = getRecordsChronological(s.id, ev.id);
          renderLineChart(filterRecordsByRange(allRecs, nav.range), allRecs, s, ev);
        }
      }
    });
    ro.observe(el.chartContainer);
  }

  // --- v3.0 Controls: Bottom Tab Bar, Theme, Age Mode, Student Sort ---
  if (el.mobileBottomNav) {
    el.mobileBottomNav.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-nav-tab]");
      if (!btn) return;
      const tab = btn.getAttribute("data-nav-tab");
      if (tab === "students") goTo("students");
      else if (tab === "batch") goTo("batch");
      else if (tab === "benchmarks") goTo("benchmarks");
      else if (tab === "opponents") goTo("opponents");
      else if (tab === "settings") goTo("settings");
    });
  }

  if (el.studentSortSelect) {
    el.studentSortSelect.addEventListener("change", () => {
      if (!state.settings) state.settings = normalizeSettings(null);
      state.settings.studentSort = el.studentSortSelect.value;
      saveState();
      renderStudentsView();
    });
  }

  if (el.themeSegmented) {
    el.themeSegmented.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-theme-choice]");
      if (!btn) return;
      const choice = btn.getAttribute("data-theme-choice");
      if (!state.settings) state.settings = normalizeSettings(null);
      state.settings.theme = choice;
      saveState();
      applyTheme(choice);
      showToast(
        choice === "dark"
          ? "已切換為深色模式"
          : choice === "light"
          ? "已切換為淺色模式"
          : "已設定為自動跟隨系統外觀"
      );
    });
  }

  if (el.studentLayoutSegmented) {
    el.studentLayoutSegmented.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-student-layout]");
      if (!btn) return;
      const mode = btn.getAttribute("data-student-layout");
      if (!state.settings) state.settings = normalizeSettings(null);
      state.settings.studentLayout = mode === "grid" ? "grid" : "list";
      saveState();
      syncSettingsPreferencesUI();
      showToast(mode === "grid" ? "已切換為「卡片模式」" : "已切換為「列表模式」");
    });
  }

  function updateScrollToTopVisibility() {
    if (!el.scrollToTopBtn) return;
    const y = getCurrentScrollY();
    el.scrollToTopBtn.classList.toggle("hidden", y < 240);
  }

  if (el.scrollToTopBtn) {
    el.scrollToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("scroll", updateScrollToTopVisibility, { passive: true });
  }

  if (el.ageModeSegmented) {
    el.ageModeSegmented.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-age-mode]");
      if (!btn) return;
      const mode = btn.getAttribute("data-age-mode");
      if (!state.settings) state.settings = normalizeSettings(null);
      state.settings.ageMode = mode;
      saveState();
      syncSettingsPreferencesUI();
      showToast(
        mode === "birthYear"
          ? "已切換為「按出生年份」計齡（香港分齡賽制）"
          : "已切換為「按今日實歲」計齡"
      );
    });
  }

  if (typeof window !== "undefined" && window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq && mq.addEventListener) {
      mq.addEventListener("change", () => {
        if ((state.settings && state.settings.theme) === "auto") {
          applyTheme("auto");
        }
      });
    }
  }

  // iPhone-style Left/Right Edge Swipe Navigation (Back / Forward, silent without floating pill)
  if (typeof document !== "undefined" && document.addEventListener) {
    let swipeState = null;
    const EDGE_ZONE = 36;
    const TRIGGER_DIST = 68;

    const hasOpenModal = () =>
      [el.editModal, el.cropModal, el.opponentModal, el.avatarLightboxModal, el.batchSummaryModal].some(
        (m) => m && !m.classList.contains("hidden")
      );

    document.addEventListener(
      "touchstart",
      (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        if (hasOpenModal()) return;
        if (e.target && e.target.closest && e.target.closest("#cropStage, input, textarea, select")) return;
        const t = e.touches[0];
        const vw = window.innerWidth || 390;
        let edge = null;
        if (t.clientX <= EDGE_ZONE) edge = "left";
        else if (t.clientX >= vw - EDGE_ZONE) edge = "right";
        if (!edge) return;
        swipeState = { edge, startX: t.clientX, startY: t.clientY, dx: 0, active: false };
      },
      { passive: true }
    );

    document.addEventListener(
      "touchmove",
      (e) => {
        if (!swipeState || !e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dx = t.clientX - swipeState.startX;
        const dy = t.clientY - swipeState.startY;
        if (!swipeState.active) {
          if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) {
            swipeState = null;
            return;
          }
          if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            swipeState.active = true;
          }
        }
        if (!swipeState.active) return;
        swipeState.dx = dx;
      },
      { passive: true }
    );

    document.addEventListener(
      "touchend",
      () => {
        if (!swipeState) return;
        const { edge, dx, active } = swipeState;
        swipeState = null;
        if (!active) return;
        if (edge === "left" && dx >= TRIGGER_DIST) {
          navigateBack();
        } else if (edge === "right" && dx <= -TRIGGER_DIST) {
          navigateForward();
        }
      },
      { passive: true }
    );

    document.addEventListener("touchcancel", () => {
      swipeState = null;
    });
  }

  // --- Splash Screen Dismiss ---
  function dismissLaunchSplash() {
    const splash = document.getElementById("appSplashScreen");
    const fill = document.getElementById("splashProgressFill");
    if (fill) {
      fill.style.animation = "none";
      fill.style.width = "100%";
    }
    if (splash && !splash.classList.contains("is-done")) {
      setTimeout(() => {
        splash.classList.add("is-done");
      }, 140);
    }
  }

  // Init
  applyTheme((state.settings && state.settings.theme) || "auto");
  syncSettingsPreferencesUI();
  updateBackupReminderUI();
  goTo("students");
  Promise.resolve(hydrateFromIndexedDb()).finally(dismissLaunchSplash);
})();
