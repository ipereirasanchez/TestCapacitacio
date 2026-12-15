// js/app.markdown.js
// Conversor de Markdown a HTML para los apuntes (docs/apuntes/*.md). PURO, sin DOM:
// también se carga desde Node para los tests. Solo cubre el subconjunto que usan los
// apuntes: encabezados, párrafos, listas (anidadas), tablas, citas, reglas, bloques de
// código y, en línea, negrita, cursiva, código y enlaces. Todo el texto se escapa.
(function (root) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  const safeUrl = (u) => /^(https?:\/\/|#|[\w./-]+$)/i.test(u);

  // Texto en línea. Los tramos de código se apartan primero para no tocar su contenido.
  const inline = (text) => {
    const codes = [];
    let s = text.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    s = esc(s);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
      const url = u.replace(/&amp;/g, "&");
      if (!safeUrl(url)) return t;
      const ext = /^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${esc(url)}"${ext}>${t}</a>`;
    });
    s = s.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*\w])\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*(?![*\w])/g, "$1<em>$2</em>");
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  };

  const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const isSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || "");
  const cells = (l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));

  const renderItems = (items) => {
    if (!items.length) return "";
    const first = items[0];
    const tag = first.ordered ? "ol" : "ul";
    const start = first.ordered && first.num !== 1 ? ` start="${first.num}"` : "";
    const body = items.map((it) => `<li>${it.parts.map(inline).join("<br>")}${renderItems(it.children)}</li>`).join("");
    return `<${tag}${start}>${body}</${tag}>`;
  };

  const render = (md) => {
    const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    const toc = [];
    const used = {};
    let i = 0;

    const startsBlock = (l, next) =>
      /^#{1,6}\s/.test(l) || /^```/.test(l) || /^>/.test(l) || /^\s*(-{3,}|\*{3,})\s*$/.test(l) ||
      LIST.test(l) || (l.includes("|") && isSep(next));

    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }

      if (/^```/.test(l)) {
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
        continue;
      }

      const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
      if (h) {
        const level = h[1].length;
        const text = h[2];
        let id = slug(text) || "seccion";
        if (used[id]) id = `${id}-${++used[id]}`; else used[id] = 1;
        if (level === 2) toc.push({ id, text: text.replace(/[*`]/g, "") });
        out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
        i++;
        continue;
      }

      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out.push("<hr>"); i++; continue; }

      if (l.includes("|") && isSep(lines[i + 1])) {
        const head = cells(l);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(cells(lines[i++]));
        const th = head.map((c) => `<th>${inline(c)}</th>`).join("");
        const tb = rows.map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] || "")}</td>`).join("")}</tr>`).join("");
        out.push(`<div class="md-table"><table><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`);
        continue;
      }

      if (/^>/.test(l)) {
        const buf = [];
        while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
        out.push(`<blockquote>${render(buf.join("\n")).html}</blockquote>`);
        continue;
      }

      if (LIST.test(l)) {
        const rootItems = [];
        const stack = []; // {indent, item}
        while (i < lines.length) {
          const cur = lines[i];
          if (!cur.trim()) {
            // Una línea en blanco solo continúa la lista si después sigue un elemento o texto sangrado.
            const nxt = lines[i + 1] || "";
            if (nxt.trim() && (LIST.test(nxt) || /^\s{2,}/.test(nxt)) && stack.length) { i++; continue; }
            break;
          }
          const m = LIST.exec(cur);
          if (m) {
            const indent = m[1].length;
            const ordered = /\d/.test(m[2]);
            const item = { ordered, num: ordered ? parseInt(m[2], 10) : 0, parts: [m[3]], children: [] };
            while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
            // Cambio de tipo de lista al mismo nivel raíz: termina esta lista.
            if (!stack.length && rootItems.length && rootItems[0].ordered !== ordered) break;
            (stack.length ? stack[stack.length - 1].item.children : rootItems).push(item);
            stack.push({ indent, item });
            i++;
          } else if (/^\s{2,}/.test(cur) && stack.length) {
            const it = stack[stack.length - 1].item;
            if (!lines[i - 1].trim()) it.parts.push(cur.trim());
            else it.parts[it.parts.length - 1] += " " + cur.trim();
            i++;
          } else if (!startsBlock(cur, lines[i + 1]) && lines[i - 1].trim() && stack.length) {
            // Continuación perezosa de un elemento.
            const it = stack[stack.length - 1].item;
            it.parts[it.parts.length - 1] += " " + cur.trim();
            i++;
          } else break;
        }
        out.push(renderItems(rootItems));
        continue;
      }

      const buf = [];
      while (i < lines.length && lines[i].trim() && !(buf.length && startsBlock(lines[i], lines[i + 1]))) buf.push(lines[i++].trim());
      out.push(`<p>${inline(buf.join(" "))}</p>`);
    }
    return { html: out.join("\n"), toc };
  };

  const markdown = { render, inline, slug };

  if (typeof module !== "undefined" && module.exports) module.exports = markdown;
  root.App = root.App || {};
  root.App.markdown = markdown;
})(typeof window !== "undefined" ? window : globalThis);
