# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Single-page quiz app ("Test Capacitació") for the Spanish road-haulage professional-competence exam. Vanilla HTML/CSS/JS, no framework, no build step, no npm dependencies. The only tooling is Python 3 (stdlib) for the data import script and Node for unit tests of pure modules. UI strings are in Spanish; keep new UI text in Spanish.

## Domain: Spanish road-haulage "competencia profesional" exam

The app trains for the certificate of professional competence for road transport issued under RD 1211/1990 (Ministerio de Transportes). Scope is the **mercancías** (goods) variant only, not viajeros. Official page: https://www.transportes.gob.es/transporte-terrestre/examenes-y-formacion/competencia-profesional

The real exam has two parts, 2 hours each (RD 1211/1990, Anexo II, apdos. 7–8):
1. **Preguntas**: 200 multiple-choice questions, 4 options. Scoring: +1 correct, −1/3 wrong, 0 blank, max 200.
2. **Casos prácticos**: 4 practical cases, each a long scenario with 8 alternative answer bundles (A–H); each bundle holds one answer per sub-question (1–3). Scoring: +50 correct, −50/3 wrong, max 200.
Each part passes at 50 % of its max; the exam also requires 60 % of the combined total. The app models each part separately and only mentions the 60 % rule as text.

### Official sources and import

The ministry publishes both banks per topic as HTML and as ZIPs of plain-text files. The site refuses generic User-Agents. ZIP names carry the publication date (`pm_260326.zip` = 2026-03-26) and change on every revision; the current links are on the "Preguntas mercancías" / "Casos prácticos mercancías" pages, with change-log PDFs on the main page.

```bash
python3 scripts/import_bank.py --pm <pm_*.zip or URL> --cm <cm_*.zip or URL> [--out data]
```

Regenerates `data/preguntas.json`, `data/casos.json`, `data/meta.json` from scratch (never patch them by hand). Parser rules worth knowing: records split on `^COD:` lines (case scenarios contain blank lines, so blank-line splitting breaks); a line without a label continues the previous field (real case: `1F03040`); `SOLUCION: RESPUESTA B` → `"B"`; duplicated case codes keep the first record and warn (the 2026-03 ZIP has `1A02074` twice, identical). Topic names come from the file letter (`pm1A.txt` → `A. Elementos de Derecho civil`).

Question codes are **not unique across banks**: 650 of 659 cases share a code with a question. Anything keyed by code must namespace by kind via `App.scoring.itemKey(kind, code)` → `"test:1A02044"` / `"caso:1A02001"`.

## Commands

```bash
python3 -m http.server 8000                   # serve (fetch() fails on file:// in Chromium)
python3 -I -m unittest discover -s scripts    # import-script tests (scripts/test_import_bank.py)
node --test                                   # tests/*.test.js (bare command; Node 25 rejects a dir arg)
```

There are no UI tests in the repo. Verify UI changes in a browser; the question/case flows, timer, summary and fallos are all exercised from the home dashboard.

## Architecture

### Script load order and the `App` namespace

Every file in `js/` is an IIFE attaching one namespace to `window.App`; cross-file calls resolve at call time through `App.<ns>.<fn>`. `index.html` loads them in this order, which must be preserved (later files capture `App.dom.byId` at load time):

```
app.state.js   → App.state    single mutable state object
app.utils.js   → App.utils    shuffle/sample, duration, localStorage wrapper (prefix test_cap_)
app.dom.js     → App.dom      byId, setHidden, show
app.scoring.js → App.scoring  PURE: score(kind, answers), topicBreakdown(items, answers), itemKey, TIME_LIMIT_MS, timeLimit(extra)
                              (also module.exports for Node; keep it DOM-free)
app.pistas.js  → App.pistas   load() (background, optional), get(q) → {file, id, title, pista, exp} | null from data/pistas/
app.markdown.js→ App.markdown PURE: render(md) → {html, toc}; Markdown subset for the study notes (also Node-exported)
app.render.js  → App.render   renderQuestion, renderTimer, renderSummary, renderHistoryTable, renderBankMeta, nav grid
app.actions.js → App.actions  test lifecycle, setup/dashboard navigation, timer, persistence, fallos
app.apuntes.js → App.apuntes  study-notes screen: topic list + Markdown reader (open, openDoc, back, bind)
app.events.js  → App.events   bindEvents: one-time listeners for static buttons
app.init.js    → registers sw.js, bindEvents, loads data/preguntas.json + data/meta.json, initDashboard
```

`data/casos.json` (~2 MB) is loaded lazily by `App.actions.ensureCasosLoaded()` the first time the casos setup or a casos test is opened. `App.actions.bankFor(kind)` returns the right array.

### Items: questions vs cases

A test's `App.state.currentSet` holds either questions or cases; `App.state.kind` (`"test"` | `"caso"`) says which. Renderers detect a case by `Array.isArray(item.scenario)`.

```json
// data/preguntas.json entry
{ "topic": "A. Elementos de Derecho civil", "code": "1A01001", "question": "...",
  "options": [{"key": "A", "text": "..."}, ...4], "answer": "B", "norma": "RD 1211/1990, art. 6",
  "referencia": "..." | null }
// data/casos.json entry
{ "topic": "...", "code": "1A02001", "scenario": ["párrafo", ...],
  "options": [{"key": "A", "items": ["resp. a)", "resp. b)", "resp. c)"]}, ...8],
  "answer": "B", "norma": "...", "referencia": "..." | null }
```

`answer` is an option key compared by string equality. `norma` doubles as hint and post-answer explanation; `referencia` (doctrinal reference: ~21 % of questions, ~8 % of cases) is appended to the feedback. Text is injected with `innerHTML`, so the bank is trusted content.

### Screens

All screens are `<div>`s in `index.html` toggled with the `hidden` class (`screen-home`, `screen-setup`, `screen-history`, `screen-apuntes`, `screen-question`, `screen-summary`). Two toggling paths coexist: `App.dom.show(id)` hides only setup/question/summary, while `initDashboard`, `goToSetup`, `goToHistory` toggle screens individually with `setHidden`. A new screen must be handled in both. The generic rule is `.hidden:not(.bottom-nav) { display:none !important }`; the bottom nav hides by sliding instead.

Setup form controls carry `autocomplete="off"` on purpose: Chromium restores select state across reloads otherwise, which desynchronises the form from the app's defaults.

### Entry points and test configuration

Every way of starting a test goes through `App.actions.startTest(opts)`, which reads the setup form and lets `opts` override it: `{kind, source ("all"|"fallos"), mode ("themes"|"all"), n, topics (array | null = all), examMode, timer, extraTime}`. Dashboard cards are presets: Nuevo Test → setup `{kind:"test", source:"all"}`; Casos Prácticos → setup `{kind:"caso", source:"all", n:4}`; Repasar fallos → setup `{source:"fallos"}`; Examen Rápido → opens the `quickModeModal` chooser, where the user also picks 25 or 50 questions (remembered in `localStorage` as `quickN`, default 50; only 50 gives the exact block split and the modal says so), then `startQuickExam(examMode)` runs `startTest` with that many questions, no timer, in study mode (feedback after each answer) or exam mode (feedback at the end); Simulacro → opens the `simulacroModal` chooser (official 2 h or 2 h 40 min with extra time), then `startSimulacro(extraTime)` runs 200 questions, exam mode, timer. The setup form has the same choice as the `timerExtra` checkbox, enabled only while `timerMode` is checked (`syncTimerExtra`). `mode:"all"` means 200 questions or 4 cases. A question test over the whole syllabus (`source:"all"`, all topics) is not a flat random sample: `sampleLikeExam` takes `App.scoring.examQuota(n)` questions per block (official split per 200: A 28, B 24, C 24, D 24, E 36, F 28, G 24, H 12; largest-remainder for other sizes, exact only at multiples of 50, ties broken at random) and orders them by block like the real paper, with the last two A questions at positions 199-200 in the full exam. Tests restricted to some topics, `fallos` and cases keep plain random sampling.

`goToSetup(preset)` applies synchronous defaults (labels, `n`) before awaiting the casos load so user input is never overwritten; `startBtn` is disabled while casos load. Keep that ordering if you touch it.

### Test state, timer, finishing

`answers[i]` / `results[i]` are parallel arrays indexed by position (`null` = blank). `userSelected` is the transient radio choice; it is cleared on next/skip/jump (a stale value used to be submitted on a fresh question).

`isExamMode` defers feedback and hides the hint. `timeLimitMs` (`null`, 7 200 000 or 9 600 000 with the optional 40 min of extra time; always from `App.scoring.timeLimit(extra)`) drives a countdown computed from `startTime` on every tick, so it survives resume; `startTimer()` is called from `renderQuestion`, `stopTimer()` from `renderSummary`/`initDashboard`/`finishTest`. Expiry calls `finishTest(true)`; `loadSession` on an already-expired session finishes immediately.

`finishTest(force)`: with blanks and `force !== true` it shows a warning plus a "Finalizar con ... en blanco" button; the strict `=== true` check exists because DOM handlers pass an `event`. Always call it as `() => finishTest()` from listeners. On finish: `updateFallos`, `addToHistory`, `renderSummary`.

### Rendering

`App.render.renderQuestion()` is the single re-render point for the question screen and rebuilds options, main button, progress bar, inline feedback, bottom nav and timer from state. Dynamic elements get handlers via `el.onclick = ...` (assignment, not `addEventListener`) so re-renders don't stack listeners; follow that pattern. `renderSummary` ends with `renderReview(filter)`, the full correction list (every item with the user's answer, the right answer and the justification, filterable by aciertos/fallos/blancos); it shares `optionHtml` and `justificationHtml` with the question screen. Case alternatives render as `.opt.caso` with an `<ol class="opt-items">` (lower-alpha) when they have more than one item.

### Persistence (`localStorage`, prefix `test_cap_`)

- `session`: in-progress test `{currentSet, idx, answers, results, startTime, isExamMode, kind, source, timeLimitMs}`; saved on every answer/navigation, removed on finish; drives the "Reanudar" card. Old sessions without `kind` load as test / no timer.
- `history`: last 50 finished tests `{date, duration, kind, total, correct, wrong, skipped, points, max, pct}`; old entries without `kind`/`points` render as "Test" with no points.
- `fallos`: `{ "<kind>:<code>": {count, last} }`; a wrong answer increments, a correct one deletes the key. Feeds `source:"fallos"` and the dashboard counter.

### Study notes (`docs/apuntes/`)

One Markdown file per exam topic (E is split in `E1`/`E2`), plus `00-plan-de-estudio.md` and `videos.md`; `index.json` lists them in display order (`{file, title, tag}`). The "Apuntes" dashboard card fetches them at runtime and renders them with `App.markdown` (source text is HTML-escaped; links between notes are plain `file.md` hrefs intercepted by `App.apuntes`). While a note is open, `#apuntesToc` (a body-level `<aside>`, outside `.card` because the card's `backdrop-filter` would trap a `position: fixed` child) shows a collapsible right-side index of the note's `##` headings with scroll-spy; it starts open only at ≥1480 px, where it fits beside the text, and must be hidden whenever the reader is left (`showList`, `initDashboard`). The notes are distilled from the official bank: every figure must come from a correct answer in `data/*.json` or from a legal text checked at writing time, and cited codes (`1F01023`) must exist in the bank. Where the bank looks wrong or outdated the notes still follow the bank and say so. After re-importing a new bank, review the "Datos que se preguntan literal" tables. A new note needs an `index.json` entry and a `PRECACHE` entry in `sw.js`; `tests/markdown.test.js` renders every indexed file. Keep to the supported subset: headings, paragraphs, nested lists, pipe tables, blockquotes, rules, fenced code, bold/italic/code/links; no raw HTML.

### Extended hints (`data/pistas/`)

`data/pistas/<letter>.json` (one per exam topic, listed in `data/pistas/index.json`) gives each item, keyed by `itemKey`, the notes section that explains it (`s` → `secciones[]` with `{f, id, t}`), a hint `p` that must not reveal the answer and an explanation `e`. They are generated, not hand-written: `scripts/pistas.js prepare|prepare2|merge <letter> <workdir>` builds batches for subagents (Haiku assigns sections, Sonnet writes the texts) and validates and merges their output; see `docs/superpowers/specs/2026-12-15-pistas-ampliadas-design.md`. The files are optional: a topic without one keeps `norma` as its only hint. Generated text is escaped before `innerHTML` (unlike the bank). `hintHtml` and `justificationHtml` in `app.render.js` emit a `[data-apuntes-doc][data-apuntes-sec]` button; a delegated listener in `App.apuntes` calls `openAt(file, id)`, which hides whatever was on screen (question or summary, bottom nav, header icons), shows the note at that heading and restores everything from `#apuntesReturnBtn` or the back arrow. `App.dom.show` and `initDashboard` hide that button. Section ids come from `App.markdown` heading slugs, so renaming a note heading or re-importing the bank can orphan entries: `tests/pistas.test.js` fails when that happens; regenerate the affected topic.

### Offline

`sw.js` precaches the app shell and the three data files at install (one `put` per file, failures tolerated) and then serves same-origin GETs network-first with cache fallback (cache `tc-v1`). The network fetch uses `cache: "no-cache"` so the browser HTTP cache cannot serve a stale mix of old and new files after an update (seen once: new `app.events.js` with old `app.render.js`, which broke the hint button). The precache exists because the first page load is not controlled by the worker, and the spec promises offline use after a single visit. Add any new file to `PRECACHE`. No manual versioning: online always refreshes the cache.
