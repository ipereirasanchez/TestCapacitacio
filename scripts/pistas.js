#!/usr/bin/env node
// Genera data/pistas/<letra>.json: para cada pregunta o caso, el apartado de los
// apuntes que lo explica, una pista que no desvela la respuesta y una explicación.
// Este script no llama a ningún modelo: prepara las tandas de entrada para los
// agentes, y valida y une lo que devuelven.
//
//   node scripts/pistas.js prepare  <letra> <dir> [--size 80]   tandas map-in-NN.json + secciones.json
//   node scripts/pistas.js prepare2 <letra> <dir> [--size 60]   tandas txt-in-NN.json (lee map-out-NN.json)
//   node scripts/pistas.js merge    <letra> <dir>               escribe data/pistas/<letra>.json e index.json
//
// Formato de salida de los agentes:
//   map-out-NN.json  { "<clave>": <n de sección> }
//   txt-out-NN.json  { "<clave>": { "p": "pista", "e": "explicación" } }
const fs = require("node:fs");
const path = require("node:path");
const md = require("../js/app.markdown.js");
const { itemKey } = require("../js/app.scoring.js");

const ROOT = path.join(__dirname, "..");
const NOTES = path.join(ROOT, "docs", "apuntes");
const OUT = path.join(ROOT, "data", "pistas");
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const LIMITS = { p: 320, e: 900 };

const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJson = (f, data, pretty) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(data, null, pretty ? 1 : 0) + "\n");
};

// Ficheros de apuntes de un tema (E está partido en E1 y E2).
const noteFiles = (letter) => readJson(path.join(NOTES, "index.json"))
  .filter((e) => e.tag === letter || new RegExp(`^${letter}\\d$`).test(e.tag))
  .map((e) => e.file);

// Apartados de un fichero a los que puede apuntar una pista: los ### de cada
// "Bloque" (o el bloque entero si no tiene ###), menos las listas de práctica.
// El id es el que genera App.markdown, que es el que usa el lector para saltar.
const sectionsOf = (file) => {
  const text = fs.readFileSync(path.join(NOTES, file), "utf8");
  const ids = [...md.render(text).html.matchAll(/<h([23]) id="([^"]+)">/g)].map((m) => ({ level: +m[1], id: m[2] }));
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const heads = [];
  let fenced = false;
  lines.forEach((l, i) => {
    if (/^```/.test(l)) fenced = !fenced;
    const h = !fenced && /^(#{2,3})\s+(.*?)\s*#*\s*$/.exec(l);
    if (h) heads.push({ level: h[1].length, text: h[2].replace(/[*`]/g, ""), line: i });
  });
  if (heads.length !== ids.length || heads.some((h, i) => h.level !== ids[i].level)) {
    throw new Error(`${file}: los encabezados no casan con los que genera App.markdown`);
  }
  const out = [];
  let h2 = null;
  heads.forEach((h, i) => {
    const end = i + 1 < heads.length ? heads[i + 1].line : lines.length;
    const body = lines.slice(h.line + 1, end).join("\n").trim();
    if (h.level === 2) {
      h2 = h.text;
      const hasChildren = heads[i + 1] && heads[i + 1].level === 3;
      if (/^Bloque\b/.test(h2) && !hasChildren) out.push({ f: file, id: ids[i].id, h2, t: h2, body });
    } else if (h2 && /^(Bloque\b|Cómo resolver)/.test(h2) && !/^Practica\b/i.test(h.text)) {
      out.push({ f: file, id: ids[i].id, h2, t: h.text, body });
    }
  });
  return out;
};

const sectionsFor = (letter) => noteFiles(letter).flatMap(sectionsOf).map((s, n) => ({ n, ...s }));

// Título que ve el usuario: "Bloque 2 · Velocidad (arts. 46, 48, 49, 50)".
const sectionTitle = (s) => {
  const b = /^Bloque \d+/.exec(s.h2);
  return s.t === s.h2 ? s.t : `${b ? b[0] : s.h2} · ${s.t}`;
};

const itemsFor = (letter) => {
  const out = [];
  [["test", "preguntas.json"], ["caso", "casos.json"]].forEach(([kind, file]) => {
    readJson(path.join(ROOT, "data", file)).forEach((q) => {
      if (q.code[1] === letter) out.push({ k: itemKey(kind, q.code), kind, q });
    });
  });
  return out;
};

const cut = (s, n) => (s.length > n ? `${s.slice(0, n)} […]` : s);
const correctText = (q) => {
  const o = q.options.find((x) => x.key === q.answer);
  return o ? (o.items ? o.items.join(" / ") : o.text) : "";
};

const batches = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};
const pad = (i) => String(i + 1).padStart(2, "0");
const outFiles = (dir, prefix) => fs.readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith(".json")).sort();
const clean = (dir, prefix) => outFiles(dir, prefix).forEach((f) => fs.unlinkSync(path.join(dir, f)));

const prepare = (letter, dir, size) => {
  const secs = sectionsFor(letter);
  const items = itemsFor(letter);
  writeJson(path.join(dir, "secciones.json"), secs.map((s) => ({ n: s.n, bloque: s.h2, apartado: s.t })), true);
  clean(dir, "map-in-");
  const bs = batches(items, size);
  bs.forEach((b, i) => writeJson(path.join(dir, `map-in-${pad(i)}.json`), b.map(({ k, q }) => ({
    k,
    pregunta: q.scenario ? cut(q.scenario.join(" "), 1500) : q.question,
    correcta: cut(correctText(q), 600),
    norma: q.norma || "",
  })), true));
  console.log(`${letter}: ${items.length} elementos, ${secs.length} apartados, ${bs.length} tandas en ${dir}`);
};

// Lee map-out-*.json y devuelve { clave: sección }, con la lista de problemas.
const readMap = (letter, dir) => {
  const secs = sectionsFor(letter);
  const items = itemsFor(letter);
  const map = {};
  const problems = [];
  outFiles(dir, "map-out-").forEach((f) => {
    Object.entries(readJson(path.join(dir, f))).forEach(([k, n]) => {
      if (Number.isInteger(n) && secs[n]) map[k] = n;
      else problems.push(`${f}: ${k} → sección inválida ${JSON.stringify(n)}`);
    });
  });
  const missing = items.filter((it) => !(it.k in map)).map((it) => it.k);
  return { secs, items, map, problems, missing };
};

const prepare2 = (letter, dir, size) => {
  const { secs, items, map, problems, missing } = readMap(letter, dir);
  problems.forEach((p) => console.warn(p));
  if (missing.length) {
    console.error(`Faltan ${missing.length} elementos sin apartado: ${missing.slice(0, 20).join(", ")}`);
    writeJson(path.join(dir, "map-missing.json"), missing, true);
    process.exit(1);
  }
  // Ordenados por apartado: cada tanda trata asuntos vecinos.
  const sorted = items.slice().sort((a, b) => map[a.k] - map[b.k]);
  clean(dir, "txt-in-");
  const bs = batches(sorted, size);
  bs.forEach((b, i) => writeJson(path.join(dir, `txt-in-${pad(i)}.json`), b.map(({ k, q }) => ({
    k,
    pregunta: q.scenario ? q.scenario.join("\n") : q.question,
    opciones: q.options.map((o) => ({ clave: o.key, texto: o.items ? o.items.join(" / ") : o.text })),
    correcta: q.answer,
    norma: q.norma || "",
    referencia: q.referencia || "",
    apartado: sectionTitle(secs[map[k]]),
    apuntes: cut(secs[map[k]].body, 3000),
  })), true));
  console.log(`${letter}: ${bs.length} tandas txt-in-NN.json en ${dir}`);
};

// Comprobaciones de un texto generado. Devuelve la lista de problemas.
const checkText = (k, v, q) => {
  const out = [];
  if (!v || typeof v.p !== "string" || typeof v.e !== "string") return [`${k}: faltan "p" o "e"`];
  ["p", "e"].forEach((f) => {
    const s = v[f].trim();
    if (s.length < 15) out.push(`${k}: "${f}" demasiado corto`);
    if (s.length > LIMITS[f]) out.push(`${k}: "${f}" demasiado largo (${s.length})`);
  });
  // La pista no puede decir qué opción es ni copiar la respuesta correcta.
  if (/\b(opci[oó]n|respuesta|alternativa)\s+(correcta\s+es\s+la\s+)?[A-H]\b/.test(v.p)) out.push(`${k}: la pista nombra una opción`);
  const right = correctText(q).trim().toLowerCase();
  if (right.length > 12 && !q.scenario && v.p.toLowerCase().includes(right)) out.push(`${k}: la pista copia la respuesta correcta`);
  return out;
};

const merge = (letter, dir) => {
  const { secs, items, map, problems, missing } = readMap(letter, dir);
  const texts = {};
  outFiles(dir, "txt-out-").forEach((f) => Object.assign(texts, readJson(path.join(dir, f))));
  const used = [...new Set(items.filter((it) => it.k in map).map((it) => map[it.k]))].sort((a, b) => a - b);
  const pos = new Map(used.map((n, i) => [n, i]));
  const out = { secciones: used.map((n) => ({ f: secs[n].f, id: secs[n].id, t: sectionTitle(secs[n]) })), items: {} };
  let withText = 0;
  items.forEach(({ k, q }) => {
    if (!(k in map)) return;
    const entry = { s: pos.get(map[k]) };
    const v = texts[k];
    if (v) {
      const bad = checkText(k, v, q);
      if (bad.length) problems.push(...bad);
      else { entry.p = v.p.trim(); entry.e = v.e.trim(); withText++; }
    }
    out.items[k] = entry;
  });
  Object.keys(texts).filter((k) => !items.some((it) => it.k === k)).forEach((k) => problems.push(`${k}: clave que no está en el banco`));
  problems.forEach((p) => console.warn(p));
  writeJson(path.join(OUT, `${letter}.json`), out);
  const done = LETTERS.filter((l) => fs.existsSync(path.join(OUT, `${l}.json`)));
  writeJson(path.join(OUT, "index.json"), done);
  console.log(`${letter}: ${Object.keys(out.items).length}/${items.length} con apartado, ${withText} con texto, ` +
    `${missing.length} sin apartado, ${problems.length} avisos`);
  if (problems.length) writeJson(path.join(dir, "merge-problems.json"), problems, true);
};

if (require.main === module) {
  const [cmd, letter, dir, ...rest] = process.argv.slice(2);
  const sizeAt = rest.indexOf("--size");
  const size = sizeAt >= 0 ? parseInt(rest[sizeAt + 1], 10) : null;
  if (!LETTERS.includes(letter) || !dir || !["prepare", "prepare2", "merge"].includes(cmd)) {
    console.error("Uso: node scripts/pistas.js prepare|prepare2|merge <A-H> <dir de trabajo> [--size N]");
    process.exit(2);
  }
  if (cmd === "prepare") prepare(letter, dir, size || 80);
  else if (cmd === "prepare2") prepare2(letter, dir, size || 60);
  else merge(letter, dir);
}

module.exports = { sectionsFor, sectionTitle, itemsFor, checkText, LETTERS };
