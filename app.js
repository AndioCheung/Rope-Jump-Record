(() => {
  "use strict";

  const STORAGE_KEY = "jump_rope_coach_v1";
  const LAST_SYNC_KEY = "jump_rope_last_sync_v1";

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

  // App state
  let state = loadState();
  let nav = {
    view: "students", // 'students' | 'events' | 'detail' | 'batch' | 'studentForm' | 'settings' | 'manageEvents' | 'manageTags' | 'benchmarks' | 'data'
    studentId: null,
    eventId: null,
    range: "all", // 'all' | '10' | '30d'
    selectedTags: [],
    historyStack: [],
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
  let swRegistered = false;

  // DOM Elements
  const el = {
    topbarBrandGroup: document.getElementById("topbarBrandGroup"),
    backBtn: document.getElementById("backBtn"),
    homeLogoBtn: document.getElementById("homeLogoBtn"),
    breadcrumbText: document.getElementById("breadcrumbText"),
    benchmarksBtn: document.getElementById("benchmarksBtn"),
    settingsBtn: document.getElementById("settingsBtn"),

    viewStudents: document.getElementById("viewStudents"),
    viewEvents: document.getElementById("viewEvents"),
    viewEventDetail: document.getElementById("viewEventDetail"),
    viewBatch: document.getElementById("viewBatch"),
    viewStudentForm: document.getElementById("viewStudentForm"),
    viewSettings: document.getElementById("viewSettings"),
    viewManageEvents: document.getElementById("viewManageEvents"),
    viewManageTags: document.getElementById("viewManageTags"),
    viewBenchmarks: document.getElementById("viewBenchmarks"),
    viewData: document.getElementById("viewData"),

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
    homeBatchBtn: document.getElementById("homeBatchBtn"),
    studentSearchInput: document.getElementById("studentSearchInput"),
    studentCountPill: document.getElementById("studentCountPill"),
    tagFilterBar: document.getElementById("tagFilterBar"),
    studentsGrid: document.getElementById("studentsGrid"),
    studentsEmpty: document.getElementById("studentsEmpty"),
    loadDemoBtn: document.getElementById("loadDemoBtn"),

    activeStudentAvatarBtn: document.getElementById("activeStudentAvatarBtn"),
    activeStudentAvatar: document.getElementById("activeStudentAvatar"),
    activeStudentName: document.getElementById("activeStudentName"),
    activeStudentBio: document.getElementById("activeStudentBio"),
    activeStudentTags: document.getElementById("activeStudentTags"),
    activeStudentMeta: document.getElementById("activeStudentMeta"),
    editStudentBtn: document.getElementById("editStudentBtn"),
    deleteStudentBtn: document.getElementById("deleteStudentBtn"),
    quickAddEventBtn: document.getElementById("quickAddEventBtn"),
    eventsGrid: document.getElementById("eventsGrid"),

    detailStudentLabel: document.getElementById("detailStudentLabel"),
    detailEventName: document.getElementById("detailEventName"),
    quickSwitchStudent: document.getElementById("quickSwitchStudent"),
    quickSwitchEvent: document.getElementById("quickSwitchEvent"),
    liveClockBadge: document.getElementById("liveClockBadge"),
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
    addBenchmarkFromDetailBtn: document.getElementById("addBenchmarkFromDetailBtn"),
    compareSummaryBanner: document.getElementById("compareSummaryBanner"),
    compareList: document.getElementById("compareList"),

    historyTableWrap: document.getElementById("historyTableWrap"),
    historyTableBody: document.getElementById("historyTableBody"),
    historyEmpty: document.getElementById("historyEmpty"),
    exportStudentCsvBtn: document.getElementById("exportStudentCsvBtn"),

    // Batch view
    batchSessionCounter: document.getElementById("batchSessionCounter"),
    batchEventSelect: document.getElementById("batchEventSelect"),
    batchDateTime: document.getElementById("batchDateTime"),
    batchResetNowBtn: document.getElementById("batchResetNowBtn"),
    batchSearchInput: document.getElementById("batchSearchInput"),
    batchTagFilterBar: document.getElementById("batchTagFilterBar"),
    batchStudentsList: document.getElementById("batchStudentsList"),
    batchEmpty: document.getElementById("batchEmpty"),
    batchPendingHint: document.getElementById("batchPendingHint"),
    batchClearInputsBtn: document.getElementById("batchClearInputsBtn"),
    batchSaveAllBtn: document.getElementById("batchSaveAllBtn"),

    // Benchmarks page
    benchmarkForm: document.getElementById("benchmarkForm"),
    bmYear: document.getElementById("bmYear"),
    bmName: document.getElementById("bmName"),
    bmEvent: document.getElementById("bmEvent"),
    bmGender: document.getElementById("bmGender"),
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

    addEventForm: document.getElementById("addEventForm"),
    newEventName: document.getElementById("newEventName"),
    manageEventsList: document.getElementById("manageEventsList"),

    offlineStatusBox: document.getElementById("offlineStatusBox"),
    offlineStatusTitle: document.getElementById("offlineStatusTitle"),
    lastSyncInfo: document.getElementById("lastSyncInfo"),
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

    toast: document.getElementById("toast"),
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
    return clean.slice(0, 1).toUpperCase();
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
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  }

  function formatShortDate(ts) {
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()}`;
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
    let age = refDate.getFullYear() - y;
    const monthDiff = refDate.getMonth() + 1 - m;
    if (monthDiff < 0 || (monthDiff === 0 && refDate.getDate() < d)) {
      age--;
    }
    return age >= 0 ? age : null;
  }

  function formatGender(g) {
    if (g === "M") return "男";
    if (g === "F") return "女";
    return "";
  }

  function formatDivisionGender(g) {
    if (g === "M") return "男子組";
    if (g === "F") return "女子組";
    return "混合組";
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

  function showToast(msg) {
    clearTimeout(toastTimer);
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, 2600);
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

  // --- Persistence ---
  function migrateState(parsed) {
    const students = Array.isArray(parsed.students)
      ? parsed.students.map((s) => ({
          ...s,
          tags: normalizeTags(s.tags, s.group),
          gender: s.gender || "",
          birthday: s.birthday || "",
        }))
      : [];
    const events =
      Array.isArray(parsed.events) && parsed.events.length > 0
        ? parsed.events
        : DEFAULT_EVENTS.map((e) => ({ ...e }));
    const records = Array.isArray(parsed.records) ? parsed.records : [];
    const benchmarks = Array.isArray(parsed.benchmarks) ? parsed.benchmarks : [];
    return {
      version: 2,
      students,
      events,
      records,
      benchmarks,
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
      version: 2,
      students: [],
      events: DEFAULT_EVENTS.map((e) => ({ ...e })),
      records: [],
      benchmarks: [],
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save state:", err);
      showToast("儲存空間不足，建議匯出備份。");
    }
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
  function getMatchingBenchmarks(student, eventId, includeAll = false) {
    const eventBenchmarks = state.benchmarks
      .filter((b) => b.eventId === eventId && Array.isArray(b.results) && b.results.length > 0)
      .slice()
      .sort((a, b) => b.year - a.year || b.createdAt - a.createdAt);

    if (includeAll || !student) return eventBenchmarks;

    const age = calculateAge(student.birthday);
    const gender = student.gender || "";

    return eventBenchmarks.filter((bm) => {
      const ageOk = age !== null ? age >= bm.ageMin && age <= bm.ageMax : true;
      const genderOk = gender ? bm.gender === "ALL" || bm.gender === gender : true;
      return ageOk && genderOk;
    });
  }

  function evaluateScoreAgainstBenchmark(score, bm) {
    const sorted = bm.results.slice().sort((a, b) => a.rank - b.rank);
    if (sorted.length === 0) return null;

    const first = sorted[0];
    const third = sorted.find((r) => r.rank === 3) || sorted[Math.min(2, sorted.length - 1)];
    const last = sorted[sorted.length - 1];

    const diffFirst = roundHalf(score - first.score);
    const diffThird = roundHalf(score - third.score);
    const diffLast = roundHalf(score - last.score);

    let verdictClass = "verdict-gap";
    let label = "";
    let shortLabel = "";
    let achievedRank = null;

    for (const r of sorted) {
      if (score >= r.score) {
        achievedRank = r.rank;
        break;
      }
    }

    if (achievedRank === 1) {
      verdictClass = "verdict-gold";
      label = diffFirst > 0 ? `🏆 超越第 1 名 (+${diffFirst} 下)` : `🏆 並列第 1 名水準`;
      shortLabel = diffFirst > 0 ? `超第1名 +${diffFirst}` : `達第1名`;
    } else if (achievedRank !== null && achievedRank <= 3) {
      verdictClass = "verdict-up";
      label = `🥇 相當於第 ${achievedRank} 名（三甲水準）`;
      shortLabel = `達第${achievedRank}名`;
    } else if (achievedRank !== null) {
      verdictClass = "verdict-mid";
      label = `🔥 相當於第 ${achievedRank} 名水準`;
      shortLabel = `達第${achievedRank}名`;
    } else {
      verdictClass = "verdict-gap";
      const gap = roundHalf(last.score - score);
      label = `📈 未入前 ${last.rank} 名（差 ${gap} 下）`;
      shortLabel = `距前${last.rank}差 ${gap}`;
    }

    return {
      sorted,
      first,
      third,
      last,
      diffFirst,
      diffThird,
      diffLast,
      achievedRank,
      verdictClass,
      label,
      shortLabel,
    };
  }

  // --- Navigation ---
  const SUB_UTILITY_VIEWS = new Set(["studentForm", "settings", "manageEvents", "manageTags", "benchmarks", "data"]);
  const SETTINGS_GROUP_VIEWS = new Set(["settings", "manageEvents", "manageTags", "data"]);

  function navigateBack() {
    if (nav.historyStack.length > 0) {
      const prev = nav.historyStack.pop();
      goTo(prev.view, { studentId: prev.studentId, eventId: prev.eventId, fromBack: true });
      return;
    }
    if (nav.view === "detail") {
      goTo("events", { studentId: nav.studentId, fromBack: true });
    } else {
      goTo("students", { fromBack: true });
    }
  }

  function renderSettingsHub() {
    const tagCount = getAllUniqueTags().length;
    el.settingsEventsSummary.textContent = `目前共 ${state.events.length} 個跳繩項目（新增、改名或刪除）`;
    el.settingsTagsSummary.textContent =
      tagCount > 0 ? `目前共 ${tagCount} 個標籤（可改名、合併或批次刪除）` : "尚未建立標籤";
    el.settingsDataSummary.textContent = `${state.students.length} 位學生 · ${state.records.length} 筆紀錄（iCloud 智慧合併／匯出）`;
  }

  function goTo(view, opts = {}) {
    if (!opts.fromBack) {
      if (view === "students") {
        nav.historyStack = [];
      } else if (SUB_UTILITY_VIEWS.has(view) && nav.view !== view) {
        nav.historyStack.push({ view: nav.view, studentId: nav.studentId, eventId: nav.eventId });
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
      data: el.viewData,
    };

    Object.entries(viewsMap).forEach(([key, section]) => {
      if (!section) return;
      section.classList.toggle("hidden", view !== key);
      section.classList.toggle("active", view === key);
    });

    el.backBtn.classList.toggle("hidden", view === "students");
    if (el.topbarBrandGroup) {
      el.topbarBrandGroup.classList.toggle("has-back", view !== "students");
    }

    el.benchmarksBtn.classList.toggle("is-active", view === "benchmarks");
    el.settingsBtn.classList.toggle("is-active", SETTINGS_GROUP_VIEWS.has(view));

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
      batchState.isTimeEdited = false;
      el.batchDateTime.value = toDatetimeLocalValue(Date.now());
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
      setupBenchmarksPage(opts.preselectEventId || null, opts.defaultStudent || null);
    } else if (view === "data") {
      el.breadcrumbText.textContent = "資料備份與匯出";
      stopClock();
      pendingImportPlan = null;
      el.mergePreviewCard.classList.add("hidden");
      updateOfflineStatusUI();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startClock() {
    stopClock();
    const tick = () => {
      const now = Date.now();
      el.liveClockBadge.textContent = `目前時間：${formatDate(now)} ${formatTime(now)}`;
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

    const filterNote =
      list.length !== state.students.length ? `顯示 ${list.length} / ${state.students.length} 位學生` : `共 ${state.students.length} 位學生`;
    el.studentCountPill.textContent = filterNote;

    if (state.students.length === 0) {
      el.studentsGrid.innerHTML = "";
      el.studentsEmpty.classList.remove("hidden");
      return;
    }

    el.studentsEmpty.classList.add("hidden");

    if (list.length === 0) {
      el.studentsGrid.innerHTML = `<div class="empty-inline">沒有符合目前搜尋或標籤篩選條件的學生</div>`;
      return;
    }

    el.studentsGrid.innerHTML = list
      .map((s) => {
        const recs = getStudentTotalRecords(s.id).sort((a, b) => b.ts - a.ts);
        const latest = recs[0];
        const latestInfo = latest
          ? `最近：${formatShortDate(latest.ts)} (${escapeHtml(getEvent(latest.eventId)?.name || "項目")})`
          : "尚未有訓練紀錄";
        const firstTag = (s.tags || [])[0];
        const accentStyle = firstTag ? `style="border-left:4px solid ${getTagTheme(firstTag).accent};"` : "";

        return `
          <article class="student-card" data-student-id="${s.id}" ${accentStyle} tabindex="0" role="button" aria-label="進入學生 ${escapeHtml(s.name)}">
            <button type="button" class="student-card-edit-btn" data-edit-stu="${s.id}" title="編輯資料／頭像／標籤" aria-label="編輯學生 ${escapeHtml(s.name)}">✎</button>
            <div class="student-card-top">
              <div class="avatar" style="background:${s.color || pickColor(s.name)}">${renderAvatarInner(s)}</div>
              <div>
                <h3 class="student-card-name">${escapeHtml(s.name)}</h3>
                <div class="student-meta-row">
                  ${renderBioPillHtml(s)}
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

    el.activeStudentAvatar.style.background = s.color || pickColor(s.name);
    el.activeStudentAvatar.innerHTML = renderAvatarInner(s);
    el.activeStudentName.textContent = s.name;

    const gLabel = formatGender(s.gender);
    const age = calculateAge(s.birthday);
    if (gLabel || age !== null) {
      const parts = [];
      if (gLabel) parts.push(gLabel);
      if (age !== null) parts.push(`${age} 歲`);
      if (s.birthday) parts.push(`生日 ${s.birthday.replace(/-/g, "/")}`);
      el.activeStudentBio.textContent = parts.join(" · ");
      el.activeStudentBio.className = `bio-pill ${s.gender === "M" ? "gender-m" : s.gender === "F" ? "gender-f" : ""}`;
    } else {
      el.activeStudentBio.className = "bio-pill hidden";
    }

    el.activeStudentTags.innerHTML = renderTagsListHtml(s.tags);

    const totalRecs = getStudentTotalRecords(s.id).length;
    el.activeStudentMeta.textContent = `累計完成 ${totalRecs} 次跳繩紀錄 · 點擊下方項目輸入下數、查看折線圖及比賽水準對比`;

    el.eventsGrid.innerHTML = state.events
      .map((ev) => {
        const recs = getRecordsChronological(s.id, ev.id);
        const count = recs.length;
        const latest = count > 0 ? recs[count - 1] : null;
        const prev = count > 1 ? recs[count - 2] : null;
        const pb = count > 0 ? Math.max(...recs.map((r) => r.count)) : null;
        const delta = latest && prev ? roundHalf(latest.count - prev.count) : null;

        // Mini benchmark indicator
        let benchMini = "";
        if (pb !== null && calculateAge(s.birthday) !== null) {
          const matched = getMatchingBenchmarks(s, ev.id, false);
          if (matched.length > 0) {
            const evalRes = evaluateScoreAgainstBenchmark(pb, matched[0]);
            if (evalRes) {
              benchMini = `<div class="event-bench-mini">PB 對比 ${matched[0].year} ${escapeHtml(matched[0].competitionName)}：${evalRes.shortLabel}</div>`;
            }
          }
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
              ${benchMini}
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
    if (range === "30d") {
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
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
    const gridSteps = 4;
    const fineScale = maxVal - minVal <= 8;
    let gridMarkup = "";
    for (let i = 0; i <= gridSteps; i++) {
      const t = i / gridSteps;
      const y = padTop + plotH - t * plotH;
      const rawTick = minVal + t * (maxVal - minVal);
      const val = fineScale ? Math.round(rawTick * 2) / 2 : Math.round(rawTick);
      gridMarkup += `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#e5ecea" stroke-dasharray="${i === 0 ? "0" : "4 4"}" stroke-width="1" />
        <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${val}</text>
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
        xLabelsMarkup += `<text x="${p.x.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#64748b">${escapeHtml(label)}</text>`;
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

    const allEventBenchmarks = getMatchingBenchmarks(student, ev.id, true);
    const matched = getMatchingBenchmarks(student, ev.id, showAll);

    if (age !== null && gender) {
      el.compareSubtitle.textContent = showAll
        ? `目前顯示「${ev.name}」所有年齡／性別組別的歷年比賽成績`
        : `自動配對：${age} 歲・${formatDivisionGender(gender)}（${ev.name}）`;
    } else {
      el.compareSubtitle.textContent = `設定學生性別與出生日期後，可自動配對同齡同組別的歷年比賽成績`;
    }

    el.compareSummaryBanner.classList.add("hidden");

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
      el.compareList.innerHTML = `
        <div class="compare-prompt">
          <span>尚未輸入「${escapeHtml(ev.name)}」的歷年比賽成績。新增後即可即時比較學生能否追上比賽水準！</span>
          <button type="button" class="secondary-btn" id="quickAddBmInlineBtn">+ 輸入此項目比賽成績</button>
        </div>
      `;
      const btn = document.getElementById("quickAddBmInlineBtn");
      if (btn) btn.addEventListener("click", () => goTo("benchmarks", { preselectEventId: ev.id }));
      return;
    }

    if (matched.length === 0) {
      el.compareList.innerHTML = `
        <div class="compare-prompt">
          <span>目前比賽成績庫未有符合「${age} 歲 ${formatDivisionGender(gender)}」的「${escapeHtml(
        ev.name
      )}」比賽紀錄（此項目共有 ${allEventBenchmarks.length} 筆其他組別資料）。</span>
          <button type="button" class="secondary-btn" id="quickAddMatchedBmBtn">+ 新增此組別比賽成績</button>
        </div>
      `;
      const btn = document.getElementById("quickAddMatchedBmBtn");
      if (btn) btn.addEventListener("click", () => goTo("benchmarks", { preselectEventId: ev.id, defaultStudent: student }));
      return;
    }

    const latest = allRecs.length ? allRecs[allRecs.length - 1] : null;
    const pb = allRecs.length ? Math.max(...allRecs.map((r) => r.count)) : null;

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

    el.compareList.innerHTML = matched
      .map((bm) => {
        const sorted = bm.results.slice().sort((a, b) => a.rank - b.rank);
        const pbEval = pb !== null ? evaluateScoreAgainstBenchmark(pb, bm) : null;
        const latestEval = latest !== null ? evaluateScoreAgainstBenchmark(latest.count, bm) : null;

        const rankChips = sorted
          .map((r) => {
            const beaten = pb !== null && pb >= r.score;
            return `<span class="rank-chip ${beaten ? "beaten" : ""}">第${r.rank}名 <strong>${r.score}</strong>${
              beaten ? " ✓" : ""
            }</span>`;
          })
          .join("");

        let gapLine = `<div class="compare-gaps">請先記錄學生此項目的下數，即可自動計算差距。</div>`;
        if (pbEval) {
          const fmtGap = (diff) => (diff >= 0 ? `超越 +${diff} 下` : `尚差 ${Math.abs(diff)} 下`);
          gapLine = `
            <div class="compare-gaps">
              <span><strong>PB (${pb} 下)</strong> 距第 1 名 (${pbEval.first.score})：${fmtGap(pbEval.diffFirst)}</span>
              ${
                pbEval.third && pbEval.third.rank !== 1
                  ? `<span>距第 ${pbEval.third.rank} 名 (${pbEval.third.score})：${fmtGap(pbEval.diffThird)}</span>`
                  : ""
              }
              <span>最近一次 (${latest.count} 下)：${latestEval.shortLabel}</span>
            </div>
          `;
        }

        return `
          <div class="compare-item">
            <div class="compare-item-head">
              <div class="compare-item-title">
                <span>${bm.year}年 ${escapeHtml(bm.competitionName)}</span>
                <span class="compare-div-badge">${bm.ageMin}–${bm.ageMax}歲 ${formatDivisionGender(bm.gender)}</span>
              </div>
              ${pbEval ? `<span class="verdict-pill ${pbEval.verdictClass}">${pbEval.label}</span>` : ""}
            </div>
            <div class="rank-chips">${rankChips}</div>
            ${gapLine}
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
        renderBatchList();
      },
      () => {
        batchState.selectedTags = [];
        renderBatchList();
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

  function renderBatchList() {
    const students = filterStudentsByQueryAndTags(el.batchSearchInput.value, batchState.selectedTags);
    const evId = batchState.eventId;

    if (students.length === 0) {
      el.batchStudentsList.innerHTML = "";
      el.batchEmpty.classList.remove("hidden");
      updateBatchFooterStats();
      return;
    }

    el.batchEmpty.classList.add("hidden");

    el.batchStudentsList.innerHTML = students
      .map((s) => {
        const recs = getRecordsChronological(s.id, evId);
        const latest = recs.length ? recs[recs.length - 1] : null;
        const pb = recs.length ? Math.max(...recs.map((r) => r.count)) : null;
        const refText = latest ? `上次：${latest.count} 下（PB：${pb}）` : "尚未有此項目紀錄";

        const draft = batchState.drafts.get(s.id) || { raw: "", falseStart: false };
        const saved = batchState.savedInSession.get(s.id);
        const hasVal = draft.raw.trim() !== "";
        const rowClass = `batch-row ${saved ? "is-saved" : hasVal ? "has-value" : ""}`;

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

        return `
          <div class="${rowClass}" data-batch-stu="${s.id}">
            <div class="batch-student-info">
              <div class="avatar" style="background:${s.color || pickColor(s.name)}">${renderAvatarInner(s)}</div>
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

    let ts = Date.now();
    if (batchState.isTimeEdited && el.batchDateTime.value) {
      const parsedTs = new Date(el.batchDateTime.value).getTime();
      if (!Number.isNaN(parsedTs)) ts = parsedTs;
    }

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
    batchState.savedInSession.set(studentId, {
      count,
      delta: prevLast !== null ? roundHalf(count - prevLast) : null,
      isPb: prevBest !== null && count > prevBest,
      falseStart: draft.falseStart,
    });
    batchState.drafts.delete(studentId);
    return true;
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
      color: s ? s.color || pickColor(s.name) : AVATAR_COLORS[state.students.length % AVATAR_COLORS.length],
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

    const colorSwatches = AVATAR_COLORS.map(
      (c) =>
        `<button type="button" class="color-swatch ${draftAvatar.color === c ? "selected" : ""}" data-pick-color="${c}" style="background:${c};" aria-label="選擇背景顏色"></button>`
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
          <label class="field-label">班別／組別標籤（可加多個，如「進階班」「TeamA」）</label>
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
            <div id="editAvatarPreview" class="avatar-lg" style="background:${draftAvatar.color}">${
        s ? renderAvatarInner(s) : "?"
      }</div>
            <div class="avatar-upload-actions">
              <label class="secondary-btn" style="cursor:pointer;">
                <span>上傳相片頭像</span>
                <input id="editAvatarFileInput" type="file" accept="image/*" hidden />
              </label>
              <button type="button" id="resetAvatarTextBtn" class="ghost-btn">文字首字</button>
            </div>
          </div>
          <div>
            <div class="avatar-picker-label">選擇圖示頭像</div>
            <div class="emoji-grid" id="editEmojiGrid">
              <button type="button" class="emoji-choice ${draftAvatar.avatarType === "text" ? "selected" : ""}" data-pick-text="1" title="使用名字首字">字</button>
              ${emojiButtons}
            </div>
          </div>
          <div>
            <div class="avatar-picker-label">頭像背景顏色</div>
            <div class="color-swatches" id="editColorSwatches">${colorSwatches}</div>
          </div>
        </div>
      `;

    const previewEl = document.getElementById("editAvatarPreview");
    const nameInput = document.getElementById("editStuName");
    const bdayInput = document.getElementById("editStuBirthday");
    const agePreviewEl = document.getElementById("editAgePreview");
    const selectedTagsEl = document.getElementById("editSelectedTags");
    const tagInput = document.getElementById("editTagInput");
    const addTagBtn = document.getElementById("editAddTagBtn");
    const suggestionsEl = document.getElementById("editTagSuggestions");

    const refreshPreview = () => {
      previewEl.style.background = draftAvatar.color;
      previewEl.innerHTML = renderAvatarInner({
        name: nameInput.value.trim() || (s ? s.name : "?"),
        ...draftAvatar,
      });
      document.querySelectorAll("#editEmojiGrid .emoji-choice").forEach((btn) => {
        const isText = btn.hasAttribute("data-pick-text") && draftAvatar.avatarType === "text";
        const isEmo =
          btn.getAttribute("data-pick-emoji") === draftAvatar.avatarEmoji && draftAvatar.avatarType === "emoji";
        btn.classList.toggle("selected", isText || isEmo);
      });
      document.querySelectorAll("#editColorSwatches .color-swatch").forEach((btn) => {
        btn.classList.toggle("selected", btn.getAttribute("data-pick-color") === draftAvatar.color);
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

    document.getElementById("resetAvatarTextBtn").addEventListener("click", () => {
      draftAvatar.avatarType = "text";
      draftAvatar.avatarEmoji = "";
      draftAvatar.avatarImage = "";
      refreshPreview();
    });

    document.getElementById("editColorSwatches").addEventListener("click", (e) => {
      const sw = e.target.closest("[data-pick-color]");
      if (!sw) return;
      draftAvatar.color = sw.getAttribute("data-pick-color");
      refreshPreview();
    });

    document.getElementById("editAvatarFileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      openPhotoCropper(file, (croppedDataUrl) => {
        draftAvatar.avatarType = "image";
        draftAvatar.avatarImage = croppedDataUrl;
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

  function openPhotoCropper(file, onApply) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const baseScale = Math.max(CROP_STAGE_SIZE / w, CROP_STAGE_SIZE / h);
        cropSession = {
          img,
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
      img.src = String(reader.result);
    };
    reader.onerror = () => showToast("無法讀取圖片，請換另一張相片");
    reader.readAsDataURL(file);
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
    const { img, baseScale, zoom, offsetX, offsetY, onApply } = cropSession;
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
    if (typeof onApply === "function") onApply(dataUrl);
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

  // --- Benchmarks Manager Modal ---
  let bmDraftRanks = ["", "", "", ""];

  function renderBmRanksGrid() {
    el.bmRanksGrid.innerHTML = bmDraftRanks
      .map(
        (val, i) => `
        <div class="rank-input-card">
          <span class="rank-input-label">第${i + 1}名</span>
          <input
            type="number"
            inputmode="decimal"
            min="0"
            max="9999"
            step="0.5"
            data-rank-idx="${i}"
            value="${escapeHtml(val)}"
            placeholder="下數"
          />
          ${
            bmDraftRanks.length > 1
              ? `<button type="button" class="rank-remove-btn" data-remove-rank="${i}" title="移除此名次">✕</button>`
              : ""
          }
        </div>
      `
      )
      .join("");
  }

  function resetBenchmarkForm(defaultEventId = null, defaultStudent = null) {
    editingBenchmarkId = null;
    el.bmYear.value = String(new Date().getFullYear());
    el.bmName.value = "";
    el.bmEvent.value = defaultEventId || state.events[0]?.id || "";
    el.bmGender.value = defaultStudent && defaultStudent.gender ? defaultStudent.gender : "M";
    const stuAge = defaultStudent ? calculateAge(defaultStudent.birthday) : null;
    if (stuAge !== null) {
      el.bmAgeMin.value = String(Math.max(4, stuAge - 1));
      el.bmAgeMax.value = String(stuAge + 2);
    } else {
      el.bmAgeMin.value = "12";
      el.bmAgeMax.value = "15";
    }
    el.bmQuickPaste.value = "";
    bmDraftRanks = ["", "", "", ""];
    el.bmSubmitBtn.textContent = "儲存比賽成績";
    el.bmCancelEditBtn.classList.add("hidden");
    renderBmRanksGrid();
  }

  function setupBenchmarksPage(preselectEventId = null, defaultStudent = null) {
    const eventOptions = state.events
      .map((ev) => `<option value="${ev.id}">${escapeHtml(ev.name)}</option>`)
      .join("");
    el.bmEvent.innerHTML = eventOptions;
    el.bmFilterEvent.innerHTML = `<option value="ALL">全部項目</option>${eventOptions}`;
    if (preselectEventId) {
      el.bmFilterEvent.value = preselectEventId;
    }

    resetBenchmarkForm(preselectEventId, defaultStudent);
    renderBenchmarksList();
  }

  function renderBenchmarksList() {
    const filterEvt = el.bmFilterEvent.value;
    const list = state.benchmarks
      .filter((b) => filterEvt === "ALL" || b.eventId === filterEvt)
      .slice()
      .sort((a, b) => b.year - a.year || b.createdAt - a.createdAt);

    if (list.length === 0) {
      el.benchmarksList.innerHTML = `<div class="empty-inline">尚未有相關比賽基準成績，請於上方輸入並儲存。</div>`;
      return;
    }

    el.benchmarksList.innerHTML = list
      .map((bm) => {
        const evName = getEvent(bm.eventId)?.name || "已刪除項目";
        const chips = bm.results
          .slice()
          .sort((a, b) => a.rank - b.rank)
          .map((r) => `<span class="rank-chip">第${r.rank}名 <strong>${r.score}</strong></span>`)
          .join("");
        return `
          <div class="bm-card">
            <div class="bm-card-top">
              <div>
                <strong>${bm.year}年 ${escapeHtml(bm.competitionName)}</strong>
                <div class="muted-text">${escapeHtml(evName)} · ${bm.ageMin}至${bm.ageMax}歲 ${formatDivisionGender(bm.gender)}</div>
              </div>
              <div class="row-actions">
                <button type="button" class="mini-btn" data-edit-bm="${bm.id}">編輯</button>
                <button type="button" class="mini-btn" data-del-bm="${bm.id}">刪除</button>
              </div>
            </div>
            <div class="rank-chips">${chips}</div>
          </div>
        `;
      })
      .join("");
  }

  // --- Event Handlers ---
  el.backBtn.addEventListener("click", navigateBack);

  el.homeLogoBtn.addEventListener("click", () => goTo("students"));
  el.homeLogoBtn.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      goTo("students");
    }
  });

  el.openAddStudentBtn.addEventListener("click", () => goTo("studentForm", { editStudentId: null }));
  el.emptyAddStudentBtn.addEventListener("click", () => goTo("studentForm", { editStudentId: null }));
  el.cancelStudentFormBtn.addEventListener("click", navigateBack);
  el.homeBatchBtn.addEventListener("click", () => goTo("batch"));

  el.benchmarksBtn.addEventListener("click", () => {
    goTo("benchmarks", { preselectEventId: nav.view === "detail" ? nav.eventId : null });
  });

  el.addBenchmarkFromDetailBtn.addEventListener("click", () => {
    goTo("benchmarks", { preselectEventId: nav.eventId, defaultStudent: getStudent(nav.studentId) });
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
  el.activeStudentAvatarBtn.addEventListener("click", () => goTo("studentForm", { editStudentId: nav.studentId }));

  el.deleteStudentBtn.addEventListener("click", () => {
    const s = getStudent(nav.studentId);
    if (!s) return;
    const count = getStudentTotalRecords(s.id).length;
    if (!confirm(`確定要刪除學生「${s.name}」及其 ${count} 筆訓練紀錄嗎？此動作無法復原。`)) return;
    state.students = state.students.filter((item) => item.id !== s.id);
    state.records = state.records.filter((r) => r.studentId !== s.id);
    saveState();
    showToast(`已刪除學生「${s.name}」`);
    goTo("students");
  });

  // Record Form (Detail View)
  document.querySelectorAll(".step-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const delta = Number(btn.getAttribute("data-delta"));
      const cur = parseFloat(el.scoreInput.value || "0");
      const next = Math.max(0, roundHalf((Number.isNaN(cur) ? 0 : cur) + delta));
      el.scoreInput.value = String(next);
      updateFalseStartPreview();
      el.scoreInput.focus();
    });
  });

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

    state.records.push(newRec);
    saveState();

    const afterRecs = getRecordsChronological(nav.studentId, nav.eventId);
    const idx = afterRecs.findIndex((r) => r.id === newRec.id);
    let feedbackMsg = appliedFalseStart
      ? `已儲存 ${count} 下（原跳 ${rawCount} 下，偷步扣 10 下｜${formatDate(ts)} ${formatTime(ts)}）`
      : `已儲存 ${count} 下（${formatDate(ts)} ${formatTime(ts)}）`;
    if (prevBest !== null && count > prevBest) {
      feedbackMsg += ` · 突破個人最佳紀錄 PB！`;
    } else if (idx > 0) {
      const diff = roundHalf(count - afterRecs[idx - 1].count);
      if (diff > 0) feedbackMsg += ` · 比前次進步 +${diff} 下`;
      else if (diff < 0) feedbackMsg += ` · 比前次少 ${Math.abs(diff)} 下`;
      else feedbackMsg += ` · 與前次持平`;
    }

    el.lastSaveFeedback.textContent = feedbackMsg;
    el.lastSaveFeedback.classList.remove("hidden");

    resetRecordInputs();
    renderDetailView();
    el.scoreInput.focus();
    showToast(appliedFalseStart ? "已扣減偷步 10 下並儲存" : "紀錄已儲存");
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
      state.records = state.records.filter((r) => r.id !== id);
      saveState();
      renderDetailView();
      showToast("已刪除紀錄");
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
    batchState.drafts.clear();
    batchState.savedInSession.clear();
    renderBatchList();
  });

  el.batchDateTime.addEventListener("input", () => {
    batchState.isTimeEdited = true;
  });

  el.batchResetNowBtn.addEventListener("click", () => {
    batchState.isTimeEdited = false;
    el.batchDateTime.value = toDatetimeLocalValue(Date.now());
  });

  el.batchSearchInput.addEventListener("input", renderBatchList);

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
      if (saveBatchStudentRecord(stuId)) {
        saveState();
        renderBatchList();
        showToast("已記錄成績");
      } else {
        showToast("請先輸入該學生的下數");
      }
    }
  });

  el.batchSaveAllBtn.addEventListener("click", () => {
    const ids = Array.from(batchState.drafts.keys());
    let savedCount = 0;
    for (const stuId of ids) {
      if (saveBatchStudentRecord(stuId)) savedCount++;
    }
    if (savedCount > 0) {
      saveState();
      renderBatchList();
      showToast(`已一次儲存 ${savedCount} 位學生的成績！`);
    }
  });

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
    bmDraftRanks[idx] = inp.value;
  });

  el.bmRanksGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-rank]");
    if (!btn) return;
    const idx = Number(btn.getAttribute("data-remove-rank"));
    bmDraftRanks.splice(idx, 1);
    renderBmRanksGrid();
  });

  el.bmAddRankBtn.addEventListener("click", () => {
    bmDraftRanks.push("");
    renderBmRanksGrid();
  });

  el.bmApplyQuickPasteBtn.addEventListener("click", () => {
    const raw = el.bmQuickPaste.value.trim();
    if (!raw) return;
    const nums = raw
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter((s) => s !== "" && !Number.isNaN(parseFloat(s)) && parseFloat(s) >= 0)
      .map((s) => String(roundHalf(parseFloat(s))));
    if (nums.length === 0) {
      showToast("請輸入有效數字，例如：80, 79, 69, 68");
      return;
    }
    // Trim trailing empty slots so new quick-paste entries append right after the last filled rank
    const existing = bmDraftRanks.slice();
    while (existing.length > 0 && String(existing[existing.length - 1]).trim() === "") {
      existing.pop();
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
  });

  el.bmFilterEvent.addEventListener("change", renderBenchmarksList);

  el.benchmarkForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const year = parseInt(el.bmYear.value, 10);
    const competitionName = el.bmName.value.trim();
    const eventId = el.bmEvent.value;
    const gender = el.bmGender.value;
    const ageMin = parseInt(el.bmAgeMin.value, 10);
    const ageMax = parseInt(el.bmAgeMax.value, 10);

    if (!competitionName || Number.isNaN(year) || Number.isNaN(ageMin) || Number.isNaN(ageMax) || ageMin > ageMax) {
      showToast("請檢查年份、比賽名稱及年齡範圍（最小年齡不可大於最大年齡）");
      return;
    }

    const results = [];
    bmDraftRanks.forEach((val, idx) => {
      const str = String(val).trim();
      if (str !== "") {
        const num = parseFloat(str);
        if (isValidHalfStep(num)) {
          results.push({ rank: idx + 1, score: roundHalf(num) });
        }
      }
    });

    if (results.length === 0) {
      showToast("請至少輸入一個名次的下數");
      return;
    }

    if (editingBenchmarkId) {
      const existing = state.benchmarks.find((b) => b.id === editingBenchmarkId);
      if (existing) {
        existing.year = year;
        existing.competitionName = competitionName;
        existing.eventId = eventId;
        existing.gender = gender;
        existing.ageMin = ageMin;
        existing.ageMax = ageMax;
        existing.results = results;
        existing.updatedAt = Date.now();
      }
      showToast("已更新比賽成績");
    } else {
      state.benchmarks.push({
        id: uid("bm"),
        year,
        competitionName,
        eventId,
        gender,
        ageMin,
        ageMax,
        results,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      showToast("已儲存比賽成績");
    }

    saveState();
    resetBenchmarkForm(eventId);
    renderBenchmarksList();
    if (nav.view === "detail") renderDetailView();
    if (nav.view === "events") renderEventsView();
  });

  el.benchmarksList.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-bm]");
    const delBtn = e.target.closest("[data-del-bm]");

    if (delBtn) {
      const id = delBtn.getAttribute("data-del-bm");
      if (!confirm("確定刪除這筆比賽成績基準嗎？")) return;
      state.benchmarks = state.benchmarks.filter((b) => b.id !== id);
      saveState();
      renderBenchmarksList();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "events") renderEventsView();
      showToast("已刪除比賽基準");
      return;
    }

    if (editBtn) {
      const id = editBtn.getAttribute("data-edit-bm");
      const bm = state.benchmarks.find((b) => b.id === id);
      if (!bm) return;
      editingBenchmarkId = bm.id;
      el.bmYear.value = String(bm.year);
      el.bmName.value = bm.competitionName;
      el.bmEvent.value = bm.eventId;
      el.bmGender.value = bm.gender;
      el.bmAgeMin.value = String(bm.ageMin);
      el.bmAgeMax.value = String(bm.ageMax);
      const maxRank = Math.max(...bm.results.map((r) => r.rank), 1);
      bmDraftRanks = Array.from({ length: maxRank }, (_, i) => {
        const found = bm.results.find((r) => r.rank === i + 1);
        return found ? String(found.score) : "";
      });
      renderBmRanksGrid();
      el.bmSubmitBtn.textContent = "更新比賽成績";
      el.bmCancelEditBtn.classList.remove("hidden");
      el.bmName.focus();
    }
  });

  // --- Manage Events Page ---
  function renderManageEventsList() {
    el.manageEventsList.innerHTML = state.events
      .map((ev) => {
        const recCount = state.records.filter((r) => r.eventId === ev.id).length;
        return `
          <li class="manage-item">
            <div>
              <div class="manage-item-title">${escapeHtml(ev.name)}</div>
              <div class="muted-text">${recCount} 筆紀錄</div>
            </div>
            <div class="row-actions">
              <button type="button" class="mini-btn" data-rename-evt="${ev.id}">改名</button>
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
      .map(
        ({ name, count }) => `
        <li class="manage-item">
          <div class="tags-wrap">
            ${renderTagHtml(name, "font-size:0.86rem;padding:4px 11px;")}
            <span class="muted-text" style="margin-left:6px;">${count} 位學生</span>
          </div>
          <div class="row-actions">
            <button type="button" class="mini-btn" data-rename-tag="${escapeHtml(name)}">改名</button>
            <button type="button" class="mini-btn" data-del-tag="${escapeHtml(name)}">刪除</button>
          </div>
        </li>
      `
      )
      .join("");
  }

  el.manageTagsList.addEventListener("click", (e) => {
    const renameBtn = e.target.closest("[data-rename-tag]");
    const delBtn = e.target.closest("[data-del-tag]");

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
      const nowTs = Date.now();
      state.students.forEach((s) => {
        if ((s.tags || []).includes(tagName)) {
          s.tags = s.tags.filter((t) => t !== tagName);
          s.updatedAt = nowTs;
        }
      });
      nav.selectedTags = nav.selectedTags.filter((t) => t !== tagName);
      batchState.selectedTags = batchState.selectedTags.filter((t) => t !== tagName);
      saveState();
      renderManageTagsList();
      showToast(`已刪除標籤「${tagName}」`);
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
      openEditModal({
        type: "event",
        id: ev.id,
        title: "修改項目名稱",
        submitText: "儲存變更",
        fieldsHtml: `
          <div class="field-box">
            <label class="field-label" for="editEvtName">項目名稱</label>
            <input id="editEvtName" type="text" maxlength="40" value="${escapeHtml(ev.name)}" required />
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
      const newStu = {
        id: uid("stu"),
        name,
        gender,
        birthday,
        tags: [...studentFormContext.draftTags],
        color: studentFormContext.draftAvatar.color,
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
      showToast(`已新增學生「${name}」`);
    } else {
      const stu = getStudent(studentFormContext.id);
      if (!stu) return;
      stu.name = name;
      stu.gender = gender;
      stu.birthday = birthday;
      stu.tags = [...studentFormContext.draftTags];
      stu.color = studentFormContext.draftAvatar.color;
      stu.avatarType = studentFormContext.draftAvatar.avatarType;
      stu.avatarEmoji = studentFormContext.draftAvatar.avatarEmoji;
      stu.avatarImage = studentFormContext.draftAvatar.avatarImage;
      stu.updatedAt = Date.now();
      saveState();
      studentFormContext = null;
      navigateBack();
      showToast("已更新學生資料");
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
      rec.count = roundHalf(rawCount);
      if (!Number.isNaN(ts)) rec.ts = ts;
      rec.note = note;
      rec.updatedAt = Date.now();
      saveState();
      renderDetailView();
      showToast("已更新訓練紀錄");
    } else if (editContext.type === "event") {
      const ev = getEvent(editContext.id);
      if (!ev) return;
      const name = document.getElementById("editEvtName").value.trim();
      if (!name) return;
      ev.name = name;
      ev.updatedAt = Date.now();
      saveState();
      renderManageEventsList();
      if (nav.view === "events") renderEventsView();
      if (nav.view === "detail") renderDetailView();
      if (nav.view === "batch") renderBatchView();
      showToast("已更新項目名稱");
    } else if (editContext.type === "tag-rename") {
      const oldName = editContext.oldName;
      const newName = document.getElementById("editTagNewName").value.trim();
      if (!newName || newName === oldName) {
        el.editModal.classList.add("hidden");
        editContext = null;
        return;
      }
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
      nav.selectedTags = Array.from(new Set(nav.selectedTags.map((t) => (t === oldName ? newName : t))));
      batchState.selectedTags = Array.from(new Set(batchState.selectedTags.map((t) => (t === oldName ? newName : t))));
      saveState();
      renderManageTagsList();
      showToast(`已將標籤「${oldName}」改為「${newName}」`);
    }

    el.editModal.classList.add("hidden");
    editContext = null;
  });

  // --- Offline Status & Smart Merge Sync Engine ---
  function recordLastSync(actionLabel) {
    try {
      const payload = { ts: Date.now(), label: actionLabel };
      localStorage.setItem(LAST_SYNC_KEY, JSON.stringify(payload));
    } catch (e) {
      // ignore storage errors
    }
  }

  function updateOfflineStatusUI() {
    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    el.offlineStatusBox.classList.toggle("is-offline", isOffline);
    if (isOffline) {
      el.offlineStatusTitle.textContent = "目前處於離線模式（資料正常儲存在本機）";
    } else if (swRegistered) {
      el.offlineStatusTitle.textContent = "✓ 離線快取已就緒（無網絡亦可打開使用）";
    } else if (typeof location !== "undefined" && location.protocol === "file:") {
      el.offlineStatusTitle.textContent = "✓ 本機檔案模式（無須網絡即可使用）";
    } else {
      el.offlineStatusTitle.textContent = "✓ 所有資料儲存在這部裝置（支援離線使用）";
    }

    try {
      const raw = localStorage.getItem(LAST_SYNC_KEY);
      if (raw) {
        const info = JSON.parse(raw);
        el.lastSyncInfo.textContent = `上次${info.label || "同步"}：${formatDate(info.ts)} ${formatTime(info.ts)}`;
      } else {
        el.lastSyncInfo.textContent = "上次備份／同步：尚未記錄";
      }
    } catch (e) {
      el.lastSyncInfo.textContent = "上次備份／同步：尚未記錄";
    }
  }

  function itemTimestamp(item) {
    return Number(item && (item.updatedAt || item.createdAt || 0));
  }

  function computeSmartMerge(currentState, incomingRaw) {
    const incoming = migrateState(incomingRaw);
    const merged = {
      version: 2,
      students: currentState.students.map((s) => ({ ...s, tags: [...(s.tags || [])] })),
      events: currentState.events.map((e) => ({ ...e })),
      records: currentState.records.map((r) => ({ ...r })),
      benchmarks: currentState.benchmarks.map((b) => ({
        ...b,
        results: Array.isArray(b.results) ? b.results.map((x) => ({ ...x })) : [],
      })),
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
        if (itemTimestamp(inEv) > itemTimestamp(byId) && inEv.name !== byId.name) {
          byId.name = inEv.name;
          byId.updatedAt = itemTimestamp(inEv);
          summary.events.updated++;
        } else {
          summary.events.skipped++;
        }
        continue;
      }
      const normName = (inEv.name || "").trim().toLowerCase();
      const byName = eventByName.get(normName);
      if (byName) {
        eventIdRemap.set(inEv.id, byName.id);
        summary.events.skipped++;
      } else {
        const copy = { ...inEv };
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
        const copy = { ...inStu, tags: [...(inStu.tags || [])] };
        merged.students.push(copy);
        stuById.set(copy.id, copy);
        summary.students.added++;
      } else {
        const inTs = itemTimestamp(inStu);
        const locTs = itemTimestamp(localStu);
        let changed = false;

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

    // 4. Merge Benchmarks
    const bmById = new Map(merged.benchmarks.map((b) => [b.id, b]));
    for (const inBm of incoming.benchmarks) {
      const mappedEventId = eventIdRemap.get(inBm.eventId) || inBm.eventId;
      const normalizedBm = {
        ...inBm,
        eventId: mappedEventId,
        results: Array.isArray(inBm.results) ? inBm.results.map((x) => ({ ...x })) : [],
      };
      const localBm = bmById.get(normalizedBm.id);
      if (localBm) {
        if (itemTimestamp(normalizedBm) > itemTimestamp(localBm)) {
          Object.assign(localBm, normalizedBm);
          summary.benchmarks.updated++;
        } else {
          summary.benchmarks.skipped++;
        }
      } else {
        merged.benchmarks.push(normalizedBm);
        bmById.set(normalizedBm.id, normalizedBm);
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
    const { mergedState, summary } = pendingImportPlan;
    state = mergedState;
    saveState();
    recordLastSync("智慧合併同步");
    el.mergePreviewCard.classList.add("hidden");
    pendingImportPlan = null;
    goTo("students");
    const totalAdded = summary.students.added + summary.records.added + summary.events.added + summary.benchmarks.added;
    const totalUpdated = summary.students.updated + summary.records.updated + summary.events.updated + summary.benchmarks.updated;
    showToast(`合併完成！新增 ${totalAdded} 項、更新 ${totalUpdated} 項`);
  });

  el.confirmOverwriteImportBtn.addEventListener("click", () => {
    if (!pendingImportPlan) return;
    const { incomingState } = pendingImportPlan;
    if (!confirm(`確定要完全覆蓋這部裝置現有資料嗎？（將會改為檔案中的 ${incomingState.students.length} 位學生與 ${incomingState.records.length} 筆紀錄）`)) {
      return;
    }
    state = incomingState;
    saveState();
    recordLastSync("完整覆蓋還原");
    el.mergePreviewCard.classList.add("hidden");
    pendingImportPlan = null;
    goTo("students");
    showToast("已完整覆蓋並還原備份資料");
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
    state = {
      version: 2,
      students: [],
      events: DEFAULT_EVENTS.map((e) => ({ ...e })),
      records: [],
      benchmarks: [],
    };
    nav.selectedTags = [];
    batchState.selectedTags = [];
    batchState.drafts.clear();
    batchState.savedInSession.clear();
    saveState();
    goTo("students");
    showToast("已清空所有資料");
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

  // Init
  goTo("students");
})();
