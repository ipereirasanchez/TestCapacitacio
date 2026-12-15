const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const md = require("../js/app.markdown.js");
const { sectionsFor, sectionTitle, itemsFor, checkText, LETTERS } = require("../scripts/pistas.js");

const DIR = path.join(__dirname, "..", "data", "pistas");
const NOTES = path.join(__dirname, "..", "docs", "apuntes");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

test("every topic has sections to point at, with ids the reader can jump to", () => {
  LETTERS.forEach((l) => {
    const secs = sectionsFor(l);
    assert.ok(secs.length > 20, `${l}: ${secs.length} apartados`);
    secs.forEach((s) => assert.ok(!/^Practica/i.test(s.t) && s.id && s.body, `${l}: ${s.t}`));
    assert.equal(new Set(secs.map((s) => `${s.f}#${s.id}`)).size, secs.length);
  });
  const s = sectionsFor("H")[1];
  assert.match(sectionTitle(s), /^Bloque 1 · /);
});

test("checkText rejects hints that give the answer away", () => {
  const q = { options: [{ key: "A", text: "Tres años de vigencia." }, { key: "B", text: "5 años." }], answer: "A" };
  const e = "Explicación suficientemente larga para pasar el mínimo.";
  assert.deepEqual(checkText("k", { p: "Piensa en cómo cambia la vigencia con la edad.", e }, q), []);
  assert.equal(checkText("k", { p: "Es la opción A, sin duda ninguna.", e }, q).length, 1);
  assert.equal(checkText("k", { p: "Recuerda: tres años de vigencia. Nada más.", e }, q).length, 1);
  assert.equal(checkText("k", { p: "corta", e }, q).length, 1);
  assert.equal(checkText("k", { p: "x" }, q).length, 1);
});

// Los ficheros generados deben seguir casando con el banco y con los apuntes:
// falla si se reimporta el banco o se renombra un encabezado sin regenerar las pistas.
test("generated hint files match the bank and the notes", () => {
  const index = read(path.join(DIR, "index.json"));
  const ids = {};
  const idsOf = (f) => (ids[f] ||= new Set([...md.render(fs.readFileSync(path.join(NOTES, f), "utf8")).html
    .matchAll(/<h[23] id="([^"]+)">/g)].map((m) => m[1])));
  index.forEach((l) => {
    const data = read(path.join(DIR, `${l}.json`));
    data.secciones.forEach((s) => assert.ok(idsOf(s.f).has(s.id) && s.t, `${l}: ${s.f}#${s.id}`));
    const bank = new Map(itemsFor(l).map((it) => [it.k, it.q]));
    Object.entries(data.items).forEach(([k, v]) => {
      assert.ok(bank.has(k), `${k} no está en el banco`);
      assert.ok(data.secciones[v.s], `${k}: sección ${v.s}`);
      if (v.p || v.e) assert.deepEqual(checkText(k, v, bank.get(k)), []);
    });
  });
});
