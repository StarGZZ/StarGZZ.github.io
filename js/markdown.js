/**
 * 星屿轻笺 - 零依赖安全 Markdown 渲染引擎
 * 先进行 HTML 实体转义以防范 XSS，再解析块级与行内语法。
 */
(function (global) {
  "use strict";

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(url) {
    var trimmed = String(url || "").trim();
    if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
      return trimmed;
    }
    return "#";
  }

  function parseInline(text) {
    var codeTokens = [];
    // 提取行内代码避免内部符号被二次解析
    var safe = text.replace(/`([^`\n]+)`/g, function (_, code) {
      var token = "\u0000CODE" + codeTokens.length + "\u0000";
      codeTokens.push("<code>" + code + "</code>");
      return token;
    });

    // 链接 [label](url)
    safe = safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      var href = sanitizeUrl(url);
      return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
    });

    // 粗体与斜体
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    safe = safe.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    safe = safe.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    // 还原行内代码
    safe = safe.replace(/\u0000CODE(\d+)\u0000/g, function (_, idx) {
      return codeTokens[Number(idx)] || "";
    });

    return safe;
  }

  function isTableRow(line) {
    return /^\s*\|.+\|\s*$/.test(line);
  }

  function isTableSeparator(line) {
    return /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line);
  }

  function splitTableCells(line) {
    var trimmed = line.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
    return trimmed.split("|").map(function (cell) {
      return cell.trim();
    });
  }

  function renderMarkdown(raw) {
    if (!raw || !raw.trim()) {
      return '<p class="muted-text">暂无内容，开始在左侧输入 Markdown 吧...</p>';
    }

    var escaped = escapeHtml(raw.replace(/\r\n?/g, "\n"));
    var lines = escaped.split("\n");
    var html = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      // 1. 围栏代码块 ```
      var fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
      if (fenceMatch) {
        var lang = fenceMatch[1] ? ' data-lang="' + fenceMatch[1] + '"' : "";
        var codeLines = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        html.push("<pre><code" + lang + ">" + codeLines.join("\n") + "</code></pre>");
        continue;
      }

      // 空行跳过
      if (/^\s*$/.test(line)) {
        i++;
        continue;
      }

      // 2. 分割线
      if (/^\s*(?:---+|===+|\*\*\*+)\s*$/.test(line)) {
        html.push("<hr />");
        i++;
        continue;
      }

      // 3. 标题 H1 - H4
      var headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        var level = headingMatch[1].length;
        html.push("<h" + level + ">" + parseInline(headingMatch[2].trim()) + "</h" + level + ">");
        i++;
        continue;
      }

      // 4. 表格
      if (
        i + 1 < lines.length &&
        isTableRow(line) &&
        isTableSeparator(lines[i + 1])
      ) {
        var headers = splitTableCells(line);
        i += 2;
        var rows = [];
        while (i < lines.length && isTableRow(lines[i])) {
          rows.push(splitTableCells(lines[i]));
          i++;
        }
        var tableHtml = "<table><thead><tr>";
        headers.forEach(function (h) {
          tableHtml += "<th>" + parseInline(h) + "</th>";
        });
        tableHtml += "</tr></thead><tbody>";
        rows.forEach(function (row) {
          tableHtml += "<tr>";
          for (var c = 0; c < headers.length; c++) {
            tableHtml += "<td>" + parseInline(row[c] || "") + "</td>";
          }
          tableHtml += "</tr>";
        });
        tableHtml += "</tbody></table>";
        html.push(tableHtml);
        continue;
      }

      // 5. 引用块 >
      if (/^&gt;\s?/.test(line)) {
        var quoteLines = [];
        while (i < lines.length && /^&gt;\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^&gt;\s?/, ""));
          i++;
        }
        html.push("<blockquote><p>" + quoteLines.map(parseInline).join("<br />") + "</p></blockquote>");
        continue;
      }

      // 6. 无序 / 任务列表
      if (/^\s*[-*+]\s+/.test(line)) {
        var ulItems = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          var itemText = lines[i].replace(/^\s*[-*+]\s+/, "");
          var taskMatch = itemText.match(/^\[( |x|X)\]\s+(.*)$/);
          if (taskMatch) {
            var checked = taskMatch[1].toLowerCase() === "x" ? " checked" : "";
            ulItems.push(
              '<li class="task-li"><input type="checkbox" disabled' +
                checked +
                " /><span>" +
                parseInline(taskMatch[2]) +
                "</span></li>"
            );
          } else {
            ulItems.push("<li>" + parseInline(itemText) + "</li>");
          }
          i++;
        }
        html.push("<ul>" + ulItems.join("") + "</ul>");
        continue;
      }

      // 7. 有序列表
      if (/^\s*\d+\.\s+/.test(line)) {
        var olItems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          var olText = lines[i].replace(/^\s*\d+\.\s+/, "");
          olItems.push("<li>" + parseInline(olText) + "</li>");
          i++;
        }
        html.push("<ol>" + olItems.join("") + "</ol>");
        continue;
      }

      // 8. 普通段落
      var paraLines = [line];
      i++;
      while (
        i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^```/.test(lines[i]) &&
        !/^#{1,4}\s+/.test(lines[i]) &&
        !/^&gt;\s?/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\s*(?:---+|===+|\*\*\*+)\s*$/.test(lines[i])
      ) {
        paraLines.push(lines[i]);
        i++;
      }
      html.push("<p>" + paraLines.map(parseInline).join("<br />") + "</p>");
    }

    return html.join("\n");
  }

  global.XingyuMarkdown = {
    render: renderMarkdown,
    escapeHtml: escapeHtml
  };
})(window);
