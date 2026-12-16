// js/app.scoring.js
// Baremo oficial (RD 1211/1990, Anexo II, apdo. 8):
//  - Prueba de preguntas: 1 punto por acierto, -1/3 por fallo, 0 en blanco. Máximo = nº preguntas.
//  - Prueba de casos prácticos: 50 puntos por acierto, -50/3 por fallo. Máximo = 50 · nº casos.
//  - Cada parte se supera con el 50 % de su máximo (el examen exige además el 60 % del total).
// Módulo puro: sin DOM, usable desde Node para tests.
(function (root) {
  const VALUE = { test: 1, caso: 50 };
  const TIME_LIMIT_MS = 2 * 60 * 60 * 1000;
  // Tiempo extra opcional del cronómetro (adaptación de tiempo): 40 minutos más.
  const EXTRA_TIME_MS = 40 * 60 * 1000;
  const timeLimit = (extra) => TIME_LIMIT_MS + (extra === true ? EXTRA_TIME_MS : 0);

  const round1 = (n) => Math.round(n * 10) / 10;

  const score = (kind, answers) => {
    const value = VALUE[kind] || VALUE.test;
    let correct = 0, wrong = 0, blank = 0;
    (answers || []).forEach((a) => {
      if (!a) blank += 1;
      else if (a.correct) correct += 1;
      else wrong += 1;
    });
    const max = (answers || []).length * value;
    const points = Math.max(0, correct * value - (wrong * value) / 3);
    const pct = max > 0 ? round1((points / max) * 100) : 0;
    return { correct, wrong, blank, points, max, pct, passed: max > 0 && pct >= 50 };
  };

  const topicBreakdown = (items, answers) => {
    const byTopic = new Map();
    (items || []).forEach((item, i) => {
      const t = item.topic;
      if (!byTopic.has(t)) byTopic.set(t, { topic: t, total: 0, correct: 0, wrong: 0, blank: 0 });
      const row = byTopic.get(t);
      row.total += 1;
      const a = answers ? answers[i] : null;
      if (!a) row.blank += 1;
      else if (a.correct) row.correct += 1;
      else row.wrong += 1;
    });
    return Array.from(byTopic.values()).sort((a, b) => a.topic.localeCompare(b.topic));
  };

  const itemKey = (kind, code) => `${kind}:${code}`;

  // Preguntas por bloque en la prueba oficial de 200 (A: 1-26 más 199 y 200; B: 27-50; C: 51-74;
  // D: 75-98; E: 99-134; F: 135-162; G: 163-186; H: 187-198). La letra es la del código (1A02044 → A).
  const EXAM_BLOCKS = { A: 28, B: 24, C: 24, D: 24, E: 36, F: 28, G: 24, H: 12 };
  const EXAM_TAIL = { A: 2 }; // preguntas del bloque que van al final del examen completo

  // Reparto de n preguntas con las proporciones oficiales (método del resto mayor). Solo es
  // exacto en múltiplos de 50; en el resto, los empates de resto se deciden con rng (por
  // defecto, por orden de bloque) para que no gane siempre el mismo bloque.
  const examQuota = (n, rng) => {
    const total = Object.values(EXAM_BLOCKS).reduce((a, b) => a + b, 0);
    const rows = Object.entries(EXAM_BLOCKS).map(([block, w], i) => {
      const exact = (Math.max(0, n) * w) / total;
      return { block, count: Math.floor(exact), rest: exact - Math.floor(exact), tie: rng ? rng() : -i };
    });
    let left = Math.max(0, n) - rows.reduce((a, r) => a + r.count, 0);
    rows.slice().sort((a, b) => (Math.abs(b.rest - a.rest) > 1e-9 ? b.rest - a.rest : b.tie - a.tie))
      .forEach((r) => { if (left > 0) { r.count += 1; left -= 1; } });
    return Object.fromEntries(rows.map((r) => [r.block, r.count]));
  };

  const scoring = { score, topicBreakdown, itemKey, examQuota, EXAM_BLOCKS, EXAM_TAIL, TIME_LIMIT_MS, EXTRA_TIME_MS, timeLimit };

  if (typeof module !== "undefined" && module.exports) module.exports = scoring;
  root.App = root.App || {};
  root.App.scoring = scoring;
})(typeof window !== "undefined" ? window : globalThis);
