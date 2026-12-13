(function () {
  "use strict";

  var Store = window.XingyuStore;
  var Md = window.XingyuMarkdown;

  var state = Store.loadState();
  var currentCategory = "全部";
  var searchQuery = "";
  var currentTaskFilter = "all";
  var viewMode = "split";

  // Pomodoro runtime state
  var CIRCLE_CIRCUMFERENCE = 2 * Math.PI * 104;
  var focusMode = "work";
  var focusTotalSeconds = 25 * 60;
  var focusRemainingSeconds = 25 * 60;
  var focusRunning = false;
  var focusTimerId = null;

  var MODE_META = {
    work: { label: "深度专注", hint: "保持呼吸，一次只做一件事", minutes: 25 },
    short: { label: "短休恢复", hint: "起身喝口水，放松肩颈与双眼", minutes: 5 },
    long: { label: "长休放松", hint: "完成一轮专注，好好充个电", minutes: 15 }
  };

  // DOM Elements
  var el = {
    navTabs: document.querySelectorAll(".nav-tab"),
    tabPanels: document.querySelectorAll(".tab-panel"),
    pendingTaskBadge: document.getElementById("pendingTaskBadge"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    backupBtn: document.getElementById("backupBtn"),
    mobileSidebarBtn: document.getElementById("mobileSidebarBtn"),
    notesSidebar: document.getElementById("notesSidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    brandHomeLink: document.getElementById("brandHomeLink"),

    // Notes
    newNoteBtn: document.getElementById("newNoteBtn"),
    noteSearchInput: document.getElementById("noteSearchInput"),
    categoryPills: document.getElementById("categoryPills"),
    noteList: document.getElementById("noteList"),
    noteTitleInput: document.getElementById("noteTitleInput"),
    noteCategorySelect: document.getElementById("noteCategorySelect"),
    pinNoteBtn: document.getElementById("pinNoteBtn"),
    pinNoteText: document.getElementById("pinNoteText"),
    viewModeGroup: document.getElementById("viewModeGroup"),
    mdToolbar: document.getElementById("mdToolbar"),
    exportMdBtn: document.getElementById("exportMdBtn"),
    exportHtmlBtn: document.getElementById("exportHtmlBtn"),
    deleteNoteBtn: document.getElementById("deleteNoteBtn"),
    editorPanes: document.getElementById("editorPanes"),
    noteContentInput: document.getElementById("noteContentInput"),
    notePreview: document.getElementById("notePreview"),
    wordCountStat: document.getElementById("wordCountStat"),
    readTimeStat: document.getElementById("readTimeStat"),
    saveStateText: document.getElementById("saveStateText"),
    noteUpdatedAt: document.getElementById("noteUpdatedAt"),

    // Focus
    focusModeButtons: document.getElementById("focusModeButtons"),
    timerProgressCircle: document.getElementById("timerProgressCircle"),
    timerModeLabel: document.getElementById("timerModeLabel"),
    timerDisplay: document.getElementById("timerDisplay"),
    timerHint: document.getElementById("timerHint"),
    focusTaskSelect: document.getElementById("focusTaskSelect"),
    customMinutesInput: document.getElementById("customMinutesInput"),
    timerStartPauseBtn: document.getElementById("timerStartPauseBtn"),
    timerResetBtn: document.getElementById("timerResetBtn"),
    timerCompleteNowBtn: document.getElementById("timerCompleteNowBtn"),
    soundToggleInput: document.getElementById("soundToggleInput"),
    statTodayCount: document.getElementById("statTodayCount"),
    statTotalMinutes: document.getElementById("statTotalMinutes"),
    statStreakDays: document.getElementById("statStreakDays"),
    focusLogList: document.getElementById("focusLogList"),
    clearFocusLogBtn: document.getElementById("clearFocusLogBtn"),

    // Tasks
    taskAddForm: document.getElementById("taskAddForm"),
    taskTitleInput: document.getElementById("taskTitleInput"),
    taskPrioritySelect: document.getElementById("taskPrioritySelect"),
    taskTagSelect: document.getElementById("taskTagSelect"),
    taskFilterPills: document.getElementById("taskFilterPills"),
    clearDoneTasksBtn: document.getElementById("clearDoneTasksBtn"),
    taskList: document.getElementById("taskList"),
    tasksProgressLabel: document.getElementById("tasksProgressLabel"),
    tasksProgressPercent: document.getElementById("tasksProgressPercent"),
    tasksProgressFill: document.getElementById("tasksProgressFill"),

    // Modal & Toast
    infoModalBackdrop: document.getElementById("infoModalBackdrop"),
    infoModalTitle: document.getElementById("infoModalTitle"),
    infoModalBody: document.getElementById("infoModalBody"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    importBackupInput: document.getElementById("importBackupInput"),
    toast: document.getElementById("toast")
  };

  var toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.remove("is-visible");
    }, 2400);
  }

  function formatDateTime(ts) {
    if (!ts) return "--";
    var d = new Date(ts);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    return m + "-" + day + " " + hh + ":" + mm;
  }

  function applyTheme(theme) {
    var next = theme === "dark" ? "dark" : "light";
    state.theme = next;
    document.documentElement.setAttribute("data-theme", next);
    Store.saveState(state);
  }

  function switchTab(tabName) {
    var valid = ["notes", "focus", "tasks"];
    if (valid.indexOf(tabName) === -1) tabName = "notes";
    state.activeTab = tabName;
    Store.saveState(state);

    el.navTabs.forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-tab") === tabName);
    });
    el.tabPanels.forEach(function (panel) {
      panel.classList.toggle("is-active", panel.id === "panel-" + tabName);
    });
    closeMobileSidebar();
  }

  function openMobileSidebar() {
    el.notesSidebar.classList.add("is-open");
    el.sidebarBackdrop.classList.add("is-open");
  }

  function closeMobileSidebar() {
    el.notesSidebar.classList.remove("is-open");
    el.sidebarBackdrop.classList.remove("is-open");
  }

  /* ==================== NOTES LOGIC ==================== */
  function getActiveNote() {
    var found = state.notes.find(function (n) {
      return n.id === state.activeNoteId;
    });
    if (!found && state.notes.length > 0) {
      found = state.notes[0];
      state.activeNoteId = found.id;
    }
    return found || null;
  }

  function stripMarkdownPreview(mdText) {
    return String(mdText || "")
      .replace(/```[\s\S]*?```/g, " [代码片段] ")
      .replace(/[#>*`~\-|]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function renderNoteList() {
    var q = searchQuery.trim().toLowerCase();
    var list = state.notes
      .filter(function (n) {
        if (currentCategory === "星标收藏" && !n.pinned) return false;
        if (
          currentCategory !== "全部" &&
          currentCategory !== "星标收藏" &&
          n.category !== currentCategory
        ) {
          return false;
        }
        if (q) {
          var hay = (n.title + " " + n.content).toLowerCase();
          return hay.indexOf(q) !== -1;
        }
        return true;
      })
      .slice()
      .sort(function (a, b) {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1;
        }
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });

    el.noteList.innerHTML = "";
    if (list.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "没有找到匹配的笔记，点击上方按钮新建一篇吧。";
      el.noteList.appendChild(empty);
      return;
    }

    list.forEach(function (note) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "note-item" + (note.id === state.activeNoteId ? " is-active" : "");
      item.setAttribute("data-note-id", note.id);

      var top = document.createElement("div");
      top.className = "note-item-top";

      var title = document.createElement("span");
      title.className = "note-item-title";
      title.textContent = note.title || "未命名轻笺";
      top.appendChild(title);

      if (note.pinned) {
        var star = document.createElement("span");
        star.className = "note-pin-star";
        star.textContent = "★";
        top.appendChild(star);
      }

      var snippet = document.createElement("div");
      snippet.className = "note-item-snippet";
      snippet.textContent = stripMarkdownPreview(note.content) || "空白笔记";

      var meta = document.createElement("div");
      meta.className = "note-item-meta";

      var cat = document.createElement("span");
      cat.className = "note-cat-tag";
      cat.textContent = note.category || "知识笔记";

      var time = document.createElement("span");
      time.textContent = formatDateTime(note.updatedAt);

      meta.appendChild(cat);
      meta.appendChild(time);

      item.appendChild(top);
      item.appendChild(snippet);
      item.appendChild(meta);

      item.addEventListener("click", function () {
        state.activeNoteId = note.id;
        Store.saveState(state);
        renderNoteList();
        renderActiveNote();
        closeMobileSidebar();
      });

      el.noteList.appendChild(item);
    });
  }

  function updateEditorStats(text) {
    var clean = String(text || "").replace(/\s+/g, "");
    var count = clean.length;
    var mins = Math.max(1, Math.ceil(count / 320));
    el.wordCountStat.textContent = count + " 字";
    el.readTimeStat.textContent = "约 " + mins + " 分钟阅读";
  }

  function renderActiveNote() {
    var note = getActiveNote();
    if (!note) {
      el.noteTitleInput.value = "";
      el.noteContentInput.value = "";
      el.notePreview.innerHTML = '<p class="muted-text">当前暂无笔记，请点击左侧「新建轻笺笔记」。</p>';
      updateEditorStats("");
      el.noteUpdatedAt.textContent = "--";
      return;
    }

    el.noteTitleInput.value = note.title;
    el.noteCategorySelect.value = note.category || "知识笔记";
    el.pinNoteBtn.classList.toggle("is-pinned", Boolean(note.pinned));
    el.pinNoteText.textContent = note.pinned ? "已星标" : "星标";
    el.noteContentInput.value = note.content;
    el.notePreview.innerHTML = Md.render(note.content);
    updateEditorStats(note.content);
    el.noteUpdatedAt.textContent = "最近更新：" + formatDateTime(note.updatedAt);
  }

  function createNewNote() {
    var id = "note-" + Date.now();
    var newNote = {
      id: id,
      title: "新的轻笺笔记",
      category: currentCategory === "全部" || currentCategory === "星标收藏" ? "知识笔记" : currentCategory,
      pinned: false,
      updatedAt: Date.now(),
      content: "# 新的轻笺笔记\n\n在这里写下你的灵感、要点或待办事项：\n\n- [ ] 第一项记录\n- [ ] 第二项记录\n"
    };
    state.notes.unshift(newNote);
    state.activeNoteId = id;
    Store.saveState(state);
    renderNoteList();
    renderActiveNote();
    closeMobileSidebar();
    el.noteTitleInput.focus();
    el.noteTitleInput.select();
    showToast("已创建新笔记");
  }

  function insertMarkdownSnippet(type) {
    var note = getActiveNote();
    if (!note) return;
    var textarea = el.noteContentInput;
    var start = textarea.selectionStart;
    var end = textarea.selectionEnd;
    var val = textarea.value;
    var selected = val.slice(start, end);
    var insert = "";
    var cursorOffset = 0;

    switch (type) {
      case "h1":
        insert = "\n# " + (selected || "一级标题") + "\n";
        cursorOffset = insert.length - 1;
        break;
      case "h2":
        insert = "\n## " + (selected || "二级标题") + "\n";
        cursorOffset = insert.length - 1;
        break;
      case "bold":
        insert = "**" + (selected || "重点文字") + "**";
        cursorOffset = insert.length - 2;
        break;
      case "italic":
        insert = "*" + (selected || "斜体文字") + "*";
        cursorOffset = insert.length - 1;
        break;
      case "code":
        insert = "\n```javascript\n" + (selected || "// 在此输入代码") + "\n```\n";
        cursorOffset = insert.length - 5;
        break;
      case "quote":
        insert = "\n> " + (selected || "引用内容") + "\n";
        cursorOffset = insert.length - 1;
        break;
      case "task":
        insert = "\n- [ ] " + (selected || "待办事项") + "\n";
        cursorOffset = insert.length - 1;
        break;
      case "table":
        insert = "\n| 项目 | 说明 | 状态 |\n| :--- | :--- | :--- |\n| 示例项 | 补充描述 | 进行中 |\n";
        cursorOffset = insert.length;
        break;
      case "hr":
        insert = "\n---\n";
        cursorOffset = insert.length;
        break;
      default:
        return;
    }

    textarea.value = val.slice(0, start) + insert + val.slice(end);
    textarea.focus();
    textarea.setSelectionRange(start + cursorOffset, start + cursorOffset);
    handleNoteContentChange();
  }

  function handleNoteContentChange() {
    var note = getActiveNote();
    if (!note) return;
    note.content = el.noteContentInput.value;
    note.updatedAt = Date.now();
    el.notePreview.innerHTML = Md.render(note.content);
    updateEditorStats(note.content);
    el.noteUpdatedAt.textContent = "最近更新：" + formatDateTime(note.updatedAt);
    el.saveStateText.textContent = "已自动保存于本地";
    Store.saveState(state);
    renderNoteList();
  }

  function triggerDownload(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ==================== FOCUS POMODORO LOGIC ==================== */
  function playChime() {
    if (!el.soundToggleInput.checked) return;
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      [523.25, 659.25, 783.99].forEach(function (freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.14 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.14);
        osc.stop(ctx.currentTime + idx * 0.14 + 0.46);
      });
    } catch (e) {
      // 忽略浏览器音频自动播放限制
    }
  }

  function updateTimerDisplay() {
    var mins = Math.floor(focusRemainingSeconds / 60);
    var secs = focusRemainingSeconds % 60;
    el.timerDisplay.textContent = String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");

    var ratio = focusTotalSeconds > 0 ? focusRemainingSeconds / focusTotalSeconds : 0;
    var offset = CIRCLE_CIRCUMFERENCE * (1 - ratio);
    el.timerProgressCircle.style.strokeDasharray = String(CIRCLE_CIRCUMFERENCE);
    el.timerProgressCircle.style.strokeDashoffset = String(offset);
    el.timerStartPauseBtn.textContent = focusRunning ? "暂停计时" : "开始专注";
  }

  function setFocusMode(mode, customMins) {
    stopFocusTimer();
    focusMode = mode;
    var meta = MODE_META[mode] || MODE_META.work;
    var minutes = customMins || meta.minutes;
    focusTotalSeconds = minutes * 60;
    focusRemainingSeconds = focusTotalSeconds;
    el.customMinutesInput.value = String(minutes);
    el.timerModeLabel.textContent = meta.label;
    el.timerHint.textContent = meta.hint;

    el.focusModeButtons.querySelectorAll(".pill").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-focus-mode") === mode);
    });
    updateTimerDisplay();
  }

  function recordFocusSession() {
    var taskLabel = el.focusTaskSelect.value || "自由专注周期";
    var mins = Math.max(1, Math.round(focusTotalSeconds / 60));
    var now = new Date();
    var timeLabel = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");

    state.focus.logs.unshift({
      id: "log-" + Date.now(),
      taskTitle: taskLabel,
      minutes: mins,
      date: Store.todayStr(),
      timeLabel: timeLabel
    });
    if (state.focus.logs.length > 50) {
      state.focus.logs = state.focus.logs.slice(0, 50);
    }
    Store.saveState(state);
    renderFocusStats();
    playChime();
    showToast("已完成一次 " + mins + " 分钟专注！");
  }

  function stopFocusTimer() {
    if (focusTimerId) {
      clearInterval(focusTimerId);
      focusTimerId = null;
    }
    focusRunning = false;
    updateTimerDisplay();
  }

  function toggleFocusTimer() {
    if (focusRunning) {
      stopFocusTimer();
      return;
    }
    focusRunning = true;
    updateTimerDisplay();
    focusTimerId = setInterval(function () {
      if (focusRemainingSeconds > 0) {
        focusRemainingSeconds--;
        updateTimerDisplay();
      } else {
        stopFocusTimer();
        if (focusMode === "work") {
          recordFocusSession();
        } else {
          playChime();
          showToast("休息时间结束，准备开始下一轮专注吧！");
        }
        focusRemainingSeconds = focusTotalSeconds;
        updateTimerDisplay();
      }
    }, 1000);
  }

  function renderFocusStats() {
    var today = Store.todayStr();
    var todayLogs = state.focus.logs.filter(function (l) {
      return l.date === today;
    });
    var totalMinutes = state.focus.logs.reduce(function (sum, l) {
      return sum + (Number(l.minutes) || 0);
    }, 0);
    var uniqueDays = {};
    state.focus.logs.forEach(function (l) {
      if (l.date) uniqueDays[l.date] = true;
    });

    el.statTodayCount.textContent = String(todayLogs.length);
    el.statTotalMinutes.textContent = String(totalMinutes);
    el.statStreakDays.textContent = String(Math.max(1, Object.keys(uniqueDays).length));

    el.focusLogList.innerHTML = "";
    if (state.focus.logs.length === 0) {
      var empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "暂无专注记录，点击左侧「开始专注」或「记为完成」即可生成。";
      el.focusLogList.appendChild(empty);
      return;
    }

    state.focus.logs.slice(0, 12).forEach(function (log) {
      var li = document.createElement("li");
      li.className = "focus-log-item";

      var title = document.createElement("span");
      title.className = "focus-log-title";
      title.textContent = log.taskTitle;

      var meta = document.createElement("span");
      meta.className = "focus-log-meta";
      meta.textContent = log.minutes + " 分钟 · " + log.date + " " + log.timeLabel;

      li.appendChild(title);
      li.appendChild(meta);
      el.focusLogList.appendChild(li);
    });
  }

  function syncFocusTaskOptions() {
    var prev = el.focusTaskSelect.value;
    el.focusTaskSelect.innerHTML = '<option value="">自由专注（不绑定具体任务）</option>';
    state.tasks
      .filter(function (t) {
        return !t.done;
      })
      .forEach(function (task) {
        var opt = document.createElement("option");
        opt.value = task.title;
        opt.textContent = "[" + task.priority + "] " + task.title;
        el.focusTaskSelect.appendChild(opt);
      });
    el.focusTaskSelect.value = prev;
  }

  /* ==================== TASKS LOGIC ==================== */
  function renderTasks() {
    var total = state.tasks.length;
    var doneCount = state.tasks.filter(function (t) {
      return t.done;
    }).length;
    var pendingCount = total - doneCount;
    var percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    el.pendingTaskBadge.textContent = String(pendingCount);
    el.tasksProgressLabel.textContent = "已完成 " + doneCount + " / " + total;
    el.tasksProgressPercent.textContent = percent + "%";
    el.tasksProgressFill.style.width = percent + "%";

    var filtered = state.tasks.filter(function (t) {
      if (currentTaskFilter === "pending") return !t.done;
      if (currentTaskFilter === "done") return t.done;
      return true;
    });

    el.taskList.innerHTML = "";
    if (filtered.length === 0) {
      var empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "当前视图下暂无待办事项。";
      el.taskList.appendChild(empty);
      syncFocusTaskOptions();
      return;
    }

    filtered.forEach(function (task) {
      var li = document.createElement("li");
      li.className = "task-item" + (task.done ? " is-done" : "");

      var left = document.createElement("div");
      left.className = "task-left";

      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "task-checkbox";
      cb.checked = Boolean(task.done);
      cb.addEventListener("change", function () {
        task.done = cb.checked;
        Store.saveState(state);
        renderTasks();
      });

      var title = document.createElement("span");
      title.className = "task-title";
      title.textContent = task.title;

      left.appendChild(cb);
      left.appendChild(title);

      var right = document.createElement("div");
      right.className = "task-right";

      var priBadge = document.createElement("span");
      var priClass = task.priority === "高" ? "badge-high" : task.priority === "低" ? "badge-low" : "badge-mid";
      priBadge.className = "badge " + priClass;
      priBadge.textContent = task.priority + "优先";

      var tagBadge = document.createElement("span");
      tagBadge.className = "badge badge-tag";
      tagBadge.textContent = task.tag || "工作";

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "chip-btn danger";
      delBtn.textContent = "删除";
      delBtn.addEventListener("click", function () {
        state.tasks = state.tasks.filter(function (item) {
          return item.id !== task.id;
        });
        Store.saveState(state);
        renderTasks();
        showToast("已删除待办事项");
      });

      right.appendChild(priBadge);
      right.appendChild(tagBadge);
      right.appendChild(delBtn);

      li.appendChild(left);
      li.appendChild(right);
      el.taskList.appendChild(li);
    });

    syncFocusTaskOptions();
  }

  /* ==================== MODALS & BACKUP ==================== */
  var MODAL_CONTENT = {
    about: {
      title: "关于「星屿轻笺」",
      html: [
        "<p><strong>星屿轻笺</strong>是一款面向个人用户的轻量级在线笔记与专注工作台，提供 Markdown 实时预览编辑、番茄专注计时、待办事项管理与本地数据导出功能，帮助日常高效记录与时间管理。</p>",
        "<h3>核心特性</h3>",
        "<p>1. <strong>零门槛即开即用</strong>：无需繁琐注册流程，打开网页即可记录灵感与任务。</p>",
        "<p>2. <strong>纯本地存储架构</strong>：所有数据保存在浏览器 localStorage，支持导出 .md、.html 与 .json 全量备份。</p>",
        "<p>3. <strong>多端自适应体验</strong>：支持桌面双栏编辑与移动端抽屉浏览，深浅双色主题随心切换。</p>"
      ].join("")
    },
    privacy: {
      title: "隐私政策",
      html: [
        "<p><strong>星屿轻笺</strong>高度重视个人隐私与数据自主权：</p>",
        "<h3>1. 数据存储方式</h3>",
        "<p>您在本站撰写的全部 Markdown 笔记、待办清单及番茄专注日志，仅存储在您当前设备的浏览器本地（<code>localStorage</code>）中，本站不设中心数据库，也不会主动上传或收集您的个人笔记正文。</p>",
        "<h3>2. 第三方追踪说明</h3>",
        "<p>本站为纯静态前端工具应用，未接入广告追踪代码或第三方行为分析脚本。</p>",
        "<h3>3. 数据清理与迁移</h3>",
        "<p>您可随时通过右上角「数据备份与恢复」功能导出 JSON 备份文件，或通过浏览器清除站点数据彻底移除本地内容。</p>"
      ].join("")
    },
    terms: {
      title: "用户使用协议",
      html: [
        "<p>欢迎使用<strong>星屿轻笺</strong>个人效率工作台：</p>",
        "<p>1. 本站提供免费、非商业化的个人笔记编辑、番茄计时与待办清单功能，供日常学习、创作与效率管理使用。</p>",
        "<p>2. 请妥善使用右上角「导出备份」功能保存重要文本，避免因清理浏览器缓存导致本地数据丢失。</p>",
        "<p>3. 使用者应遵守所在地区法律法规，不得利用本站导出或传播任何违法违规内容。</p>"
      ].join("")
    },
    contact: {
      title: "联系作者",
      html: [
        "<p>如果您在使用「星屿轻笺」过程中遇到任何问题、有功能建议或合作交流需求，欢迎通过以下方式联系：</p>",
        "<p><strong>电子邮箱：</strong>star_xer@163.com</p>",
        "<p><strong>开源主页：</strong><a href=\"https://github.com/StarGZZ\" target=\"_blank\" rel=\"noopener noreferrer\">https://github.com/StarGZZ</a></p>"
      ].join("")
    }
  };

  function openModal(key) {
    if (key === "backup") {
      el.infoModalTitle.textContent = "数据备份与恢复";
      el.infoModalBody.innerHTML = [
        "<p>您的所有笔记、待办事项与专注记录均存储在当前浏览器本地。您可以随时导出 JSON 全量备份，或从本地备份文件恢复。</p>",
        '<div class="modal-actions">',
        '  <button class="primary-btn" id="modalExportJsonBtn" type="button">导出全量 JSON 备份</button>',
        '  <button class="secondary-btn" id="modalImportJsonBtn" type="button">导入 JSON 备份恢复</button>',
        '  <button class="chip-btn danger" id="modalResetSampleBtn" type="button">恢复默认示例数据</button>',
        "</div>"
      ].join("");

      document.getElementById("modalExportJsonBtn").addEventListener("click", function () {
        triggerDownload(
          "xingyu-note-backup-" + Store.todayStr() + ".json",
          JSON.stringify(state, null, 2),
          "application/json;charset=utf-8"
        );
        showToast("已导出全量 JSON 备份");
      });

      document.getElementById("modalImportJsonBtn").addEventListener("click", function () {
        el.importBackupInput.click();
      });

      document.getElementById("modalResetSampleBtn").addEventListener("click", function () {
        state = Store.createInitialState();
        Store.saveState(state);
        applyTheme(state.theme);
        renderNoteList();
        renderActiveNote();
        renderTasks();
        renderFocusStats();
        closeModal();
        showToast("已恢复默认示例数据");
      });

      el.infoModalBackdrop.hidden = false;
      return;
    }

    var item = MODAL_CONTENT[key];
    if (!item) return;
    el.infoModalTitle.textContent = item.title;
    el.infoModalBody.innerHTML = item.html;
    el.infoModalBackdrop.hidden = false;
  }

  function closeModal() {
    el.infoModalBackdrop.hidden = true;
  }

  /* ==================== EVENT WIRING ==================== */
  function bindEvents() {
    el.navTabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        switchTab(tab.getAttribute("data-tab"));
      });
    });

    el.brandHomeLink.addEventListener("click", function (e) {
      e.preventDefault();
      switchTab("notes");
    });

    el.themeToggleBtn.addEventListener("click", function () {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    el.backupBtn.addEventListener("click", function () {
      openModal("backup");
    });

    el.mobileSidebarBtn.addEventListener("click", function () {
      if (state.activeTab !== "notes") switchTab("notes");
      openMobileSidebar();
    });
    el.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

    // Notes events
    el.newNoteBtn.addEventListener("click", createNewNote);

    el.noteSearchInput.addEventListener("input", function () {
      searchQuery = el.noteSearchInput.value;
      renderNoteList();
    });

    el.categoryPills.querySelectorAll(".pill").forEach(function (pill) {
      pill.addEventListener("click", function () {
        currentCategory = pill.getAttribute("data-category");
        el.categoryPills.querySelectorAll(".pill").forEach(function (p) {
          p.classList.toggle("is-active", p === pill);
        });
        renderNoteList();
      });
    });

    el.noteTitleInput.addEventListener("input", function () {
      var note = getActiveNote();
      if (!note) return;
      note.title = el.noteTitleInput.value;
      note.updatedAt = Date.now();
      Store.saveState(state);
      renderNoteList();
    });

    el.noteCategorySelect.addEventListener("change", function () {
      var note = getActiveNote();
      if (!note) return;
      note.category = el.noteCategorySelect.value;
      note.updatedAt = Date.now();
      Store.saveState(state);
      renderNoteList();
    });

    el.pinNoteBtn.addEventListener("click", function () {
      var note = getActiveNote();
      if (!note) return;
      note.pinned = !note.pinned;
      note.updatedAt = Date.now();
      Store.saveState(state);
      renderActiveNote();
      renderNoteList();
      showToast(note.pinned ? "已加入星标置顶" : "已取消星标");
    });

    el.viewModeGroup.querySelectorAll(".seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        viewMode = btn.getAttribute("data-mode");
        el.viewModeGroup.querySelectorAll(".seg-btn").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        el.editorPanes.className = "editor-panes mode-" + viewMode;
      });
    });

    el.mdToolbar.querySelectorAll(".tool-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        insertMarkdownSnippet(btn.getAttribute("data-md"));
      });
    });

    el.noteContentInput.addEventListener("input", handleNoteContentChange);

    el.exportMdBtn.addEventListener("click", function () {
      var note = getActiveNote();
      if (!note) return;
      var safeName = (note.title || "星屿轻笺").replace(/[\\/:*?"<>|]/g, "_");
      triggerDownload(safeName + ".md", note.content, "text/markdown;charset=utf-8");
      showToast("已导出 Markdown 文件");
    });

    el.exportHtmlBtn.addEventListener("click", function () {
      var note = getActiveNote();
      if (!note) return;
      var safeName = (note.title || "星屿轻笺").replace(/[\\/:*?"<>|]/g, "_");
      var htmlDoc = [
        "<!DOCTYPE html><html lang='zh-CN'><head><meta charset='UTF-8'>",
        "<title>" + Md.escapeHtml(note.title || "星屿轻笺") + "</title>",
        "<style>body{max-width:780px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif;line-height:1.8;color:#1d2433}pre{background:#1a202e;color:#e6edf7;padding:14px;border-radius:8px;overflow:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px 12px;text-align:left}blockquote{border-left:4px solid #3b4cca;margin:0;padding:8px 14px;background:#f7f6f2}</style>",
        "</head><body>" + Md.render(note.content) + "</body></html>"
      ].join("");
      triggerDownload(safeName + ".html", htmlDoc, "text/html;charset=utf-8");
      showToast("已导出独立 HTML 文档");
    });

    el.deleteNoteBtn.addEventListener("click", function () {
      var note = getActiveNote();
      if (!note) return;
      state.notes = state.notes.filter(function (n) {
        return n.id !== note.id;
      });
      state.activeNoteId = state.notes.length > 0 ? state.notes[0].id : null;
      Store.saveState(state);
      renderNoteList();
      renderActiveNote();
      showToast("已删除该篇笔记");
    });

    // Focus events
    el.focusModeButtons.querySelectorAll(".pill").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var mode = btn.getAttribute("data-focus-mode");
        var mins = Number(btn.getAttribute("data-minutes")) || 25;
        setFocusMode(mode, mins);
      });
    });

    el.customMinutesInput.addEventListener("change", function () {
      var val = Math.min(120, Math.max(1, Number(el.customMinutesInput.value) || 25));
      el.customMinutesInput.value = String(val);
      setFocusMode(focusMode, val);
    });

    el.timerStartPauseBtn.addEventListener("click", toggleFocusTimer);
    el.timerResetBtn.addEventListener("click", function () {
      stopFocusTimer();
      focusRemainingSeconds = focusTotalSeconds;
      updateTimerDisplay();
      showToast("计时器已重置");
    });
    el.timerCompleteNowBtn.addEventListener("click", function () {
      stopFocusTimer();
      recordFocusSession();
      focusRemainingSeconds = focusTotalSeconds;
      updateTimerDisplay();
    });
    el.clearFocusLogBtn.addEventListener("click", function () {
      state.focus.logs = [];
      Store.saveState(state);
      renderFocusStats();
      showToast("已清空专注记录");
    });

    // Tasks events
    el.taskAddForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var title = el.taskTitleInput.value.trim();
      if (!title) return;
      state.tasks.unshift({
        id: "task-" + Date.now(),
        title: title,
        priority: el.taskPrioritySelect.value,
        tag: el.taskTagSelect.value,
        done: false,
        createdAt: Date.now()
      });
      el.taskTitleInput.value = "";
      Store.saveState(state);
      renderTasks();
      showToast("已添加待办事项");
    });

    el.taskFilterPills.querySelectorAll(".pill").forEach(function (pill) {
      pill.addEventListener("click", function () {
        currentTaskFilter = pill.getAttribute("data-task-filter");
        el.taskFilterPills.querySelectorAll(".pill").forEach(function (p) {
          p.classList.toggle("is-active", p === pill);
        });
        renderTasks();
      });
    });

    el.clearDoneTasksBtn.addEventListener("click", function () {
      var before = state.tasks.length;
      state.tasks = state.tasks.filter(function (t) {
        return !t.done;
      });
      if (state.tasks.length === before) {
        showToast("当前没有已完成的待办");
        return;
      }
      Store.saveState(state);
      renderTasks();
      showToast("已清理完成项");
    });

    // Modals & backup restore
    document.querySelectorAll("[data-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openModal(btn.getAttribute("data-modal"));
      });
    });
    el.closeModalBtn.addEventListener("click", closeModal);
    el.infoModalBackdrop.addEventListener("click", function (e) {
      if (e.target === el.infoModalBackdrop) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !el.infoModalBackdrop.hidden) {
        closeModal();
      }
    });

    el.importBackupInput.addEventListener("change", function () {
      var file = el.importBackupInput.files && el.importBackupInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var imported = JSON.parse(String(reader.result));
          if (!imported || !Array.isArray(imported.notes) || !Array.isArray(imported.tasks)) {
            throw new Error("格式无效");
          }
          state = imported;
          if (!state.focus || !Array.isArray(state.focus.logs)) {
            state.focus = { logs: [] };
          }
          Store.saveState(state);
          applyTheme(state.theme);
          renderNoteList();
          renderActiveNote();
          renderTasks();
          renderFocusStats();
          closeModal();
          showToast("备份数据导入成功");
        } catch (err) {
          showToast("备份文件格式有误，未能导入");
        }
      };
      reader.readAsText(file, "utf-8");
      el.importBackupInput.value = "";
    });
  }

  function init() {
    applyTheme(state.theme || "light");
    bindEvents();
    renderNoteList();
    renderActiveNote();
    renderTasks();
    renderFocusStats();
    updateTimerDisplay();
    switchTab(state.activeTab || "notes");
  }

  init();
})();
