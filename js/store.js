/**
 * 星屿轻笺 - 本地持久化数据层 (localStorage)
 * 首次访问自动初始化真实可用示例内容，支持导入导出与恢复示例。
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "xingyu_note_state_v1";

  function todayStr() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function createInitialState() {
    var now = Date.now();
    var dayMs = 86400000;
    return {
      version: 1,
      theme: "light",
      activeTab: "notes",
      activeNoteId: "note-welcome",
      notes: [
        {
          id: "note-welcome",
          title: "欢迎使用「星屿轻笺」",
          category: "知识笔记",
          pinned: true,
          updatedAt: now - 120000,
          content: [
            "# 星屿轻笺 · 个人轻笔记与专注工作台",
            "",
            "> 让灵感随时落笔，让专注回归纯粹。所有笔记、待办与专注记录均保存在你的浏览器本地存储中，无需注册即可立即使用。",
            "",
            "## 核心功能一览",
            "",
            "- **实时双栏 Markdown 笔记**：支持标题、引用、代码块、表格、任务清单与一键导出 `.md` / `.html`",
            "- **番茄钟深度专注**：支持 25 分钟工作、5 分钟短休、15 分钟长休及自定义时长，可关联待办任务",
            "- **轻量待办清单**：支持优先级分级、标签分类与完成进度可视化统计",
            "- **隐私与离线友好**：零第三方追踪脚本，数据完全留存在本地，支持 JSON 全量备份与恢复",
            "",
            "## 今日计划示例",
            "",
            "- [x] 体验双栏实时 Markdown 预览效果",
            "- [x] 尝试切换顶部「番茄专注」与「待办清单」",
            "- [ ] 写下你的第一条原创笔记并导出备份",
            "",
            "## 常用语法速查表",
            "",
            "| 语法 | 写法示例 | 适用场景 |",
            "| :--- | :--- | :--- |",
            "| 标题 | `# 一级标题` / `## 二级标题` | 梳理文章结构 |",
            "| 加粗 | `**重点内容**` | 突出关键结论 |",
            "| 代码 | `` `console.log('hi')` `` | 记录命令或片段 |",
            "| 任务 | `- [ ] 待办事项` | 跟踪日常清单 |",
            "",
            "```javascript",
            "// 一行代码，开启高效记录之旅",
            "const workspace = { app: '星屿轻笺', mode: 'local-first', ready: true };",
            "console.log(workspace);",
            "```"
          ].join("\n")
        },
        {
          id: "note-weekly",
          title: "本周阅读与输出复盘模板",
          category: "灵感随笔",
          pinned: false,
          updatedAt: now - dayMs,
          content: [
            "# 本周阅读与输出复盘",
            "",
            "## 一、本周关键收获",
            "1. 把复杂问题拆解成 25 分钟可完成的最小动作，更容易进入心流状态。",
            "2. 记录笔记时先写结论，再补充背景和参考依据，回看效率会提高很多。",
            "",
            "## 二、灵感碎片",
            "> 好的工具应当像一张干净的书桌：打开就能直接写，不会用弹窗和多余功能打断思路。",
            "",
            "## 三、下周行动清单",
            "- [ ] 整理本月技术摘录 3 篇",
            "- [ ] 完成每日至少 2 个深度番茄专注周期"
          ].join("\n")
        },
        {
          id: "note-project",
          title: "轻量级个人工作流设计笔记",
          category: "项目记录",
          pinned: false,
          updatedAt: now - 2 * dayMs,
          content: [
            "# 个人知识与时间管理闭环",
            "",
            "将日常效率工具收敛为三个高频动作：",
            "",
            "1. **收集与沉淀**：在「笔记工坊」用 Markdown 结构化记录资料与想法。",
            "2. **拆解与排期**：把可执行条目放入「待办清单」，标明高/中/低优先级。",
            "3. **沉浸式执行**：在「番茄专注」选择对应任务，开启 25 分钟无干扰计时。",
            "",
            "---",
            "",
            "提示：点击右上角下载图标，可随时导出全部数据的 JSON 备份文件。"
          ].join("\n")
        }
      ],
      tasks: [
        {
          id: "task-1",
          title: "整理本周工作复盘与重点摘要",
          priority: "高",
          tag: "工作",
          done: false,
          createdAt: now - 3600000
        },
        {
          id: "task-2",
          title: "完成 2 个番茄钟的深度阅读学习",
          priority: "中",
          tag: "学习",
          done: false,
          createdAt: now - 7200000
        },
        {
          id: "task-3",
          title: "导出本周 Markdown 笔记到本地归档",
          priority: "低",
          tag: "生活",
          done: true,
          createdAt: now - 10800000
        }
      ],
      focus: {
        logs: [
          {
            id: "log-1",
            taskTitle: "梳理周度计划与待办拆解",
            minutes: 25,
            date: todayStr(),
            timeLabel: "09:30"
          },
          {
            id: "log-2",
            taskTitle: "Markdown 技术文档编写",
            minutes: 25,
            date: todayStr(),
            timeLabel: "11:00"
          }
        ]
      }
    };
  }

  function loadState() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        var init = createInitialState();
        saveState(init);
        return init;
      }
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.notes) || !Array.isArray(parsed.tasks)) {
        throw new Error("Invalid state shape");
      }
      if (!parsed.focus || !Array.isArray(parsed.focus.logs)) {
        parsed.focus = { logs: [] };
      }
      return parsed;
    } catch (e) {
      var fallback = createInitialState();
      saveState(fallback);
      return fallback;
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // 忽略无痕模式或配额限制异常
    }
  }

  global.XingyuStore = {
    STORAGE_KEY: STORAGE_KEY,
    todayStr: todayStr,
    createInitialState: createInitialState,
    loadState: loadState,
    saveState: saveState
  };
})(window);
