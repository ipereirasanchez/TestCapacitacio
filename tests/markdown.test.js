const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const md = require("../js/app.markdown.js");

const html = (s) => md.render(s).html;

test("headings get ids and only level 2 feeds the toc", () => {
  const r = md.render("# Título\n\n## Qué pesa en este tema\n\n### Detalle\n\n## Qué pesa en este tema");
  assert.match(r.html, /<h1 id="titulo">Título<\/h1>/);
  assert.match(r.html, /<h2 id="que-pesa-en-este-tema">/);
  assert.match(r.html, /<h2 id="que-pesa-en-este-tema-2">/);
  assert.deepEqual(r.toc.map((t) => t.id), ["que-pesa-en-este-tema", "que-pesa-en-este-tema-2"]);
});

test("html in the source is escaped", () => {
  assert.equal(html("a <script>x</script> & b"), "<p>a &lt;script&gt;x&lt;/script&gt; &amp; b</p>");
});

test("inline: bold, italic, code and links", () => {
  assert.equal(md.inline("**uno** y *dos* y `1F01023`"), "<strong>uno</strong> y <em>dos</em> y <code>1F01023</code>");
  assert.equal(md.inline("[BOE](https://www.boe.es/a?b=1&c=2)"),
    '<a href="https://www.boe.es/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">BOE</a>');
  assert.equal(md.inline("[x](javascript:alert(1))"), "x)");
});

test("arithmetic asterisks are not italics; code content is untouched", () => {
  assert.equal(md.inline("2 * 3 * 4 = 24"), "2 * 3 * 4 = 24");
  assert.equal(md.inline("`a * b * c` y `<b>`"), "<code>a * b * c</code> y <code>&lt;b&gt;</code>");
});

test("paragraph lines are joined; a list right after a paragraph starts a list", () => {
  assert.equal(html("uno\ndos\n- a\n- b"), "<p>uno dos</p>\n<ul><li>a</li><li>b</li></ul>");
});

test("nested and ordered lists, with continuation lines", () => {
  const out = html("1. Paso uno\n   sigue\n2. Paso dos\n   - sub a\n   - sub b\n3. Paso tres");
  assert.equal(out, "<ol><li>Paso uno sigue</li><li>Paso dos<ul><li>sub a</li><li>sub b</li></ul></li><li>Paso tres</li></ol>");
});

test("a blank line between items keeps one list; ordered list keeps its start", () => {
  assert.equal(html("- a\n\n- b\n\ntexto"), "<ul><li>a</li><li>b</li></ul>\n<p>texto</p>");
  assert.equal(html("3. tres\n4. cuatro"), '<ol start="3"><li>tres</li><li>cuatro</li></ol>');
});

test("tables with inline formatting and escaped pipes", () => {
  const out = html("| Plazo | Regla |\n|---|:--|\n| **7 días** | a \\| b |\n| 1 año |");
  assert.match(out, /<th>Plazo<\/th><th>Regla<\/th>/);
  assert.match(out, /<td><strong>7 días<\/strong><\/td><td>a \| b<\/td>/);
  assert.match(out, /<tr><td>1 año<\/td><td><\/td><\/tr>/);
});

test("blockquote, rule and fenced code", () => {
  assert.equal(html("> ojo\n> con esto"), "<blockquote><p>ojo con esto</p></blockquote>");
  assert.equal(html("---"), "<hr>");
  assert.equal(html("```\n4.5 h + 45 min\n<x>\n```"), "<pre><code>4.5 h + 45 min\n&lt;x&gt;</code></pre>");
});

test("every published note renders: index entries exist, no raw markup leaks", () => {
  const dir = path.join(__dirname, "..", "docs", "apuntes");
  const index = JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8"));
  assert.ok(index.length > 0);
  for (const entry of index) {
    const r = md.render(fs.readFileSync(path.join(dir, entry.file), "utf8"));
    assert.ok(r.toc.length > 0, `${entry.file}: sin secciones`);
    const text = r.html.replace(/<pre>[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>/g, "").replace(/<[^>]+>/g, "");
    assert.doesNotMatch(text, /\*\*|^\s*\|.*\|\s*$|^#{1,6}\s/m, `${entry.file}: Markdown sin convertir`);
  }
});
