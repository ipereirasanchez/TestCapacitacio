const test = require("node:test");
const assert = require("node:assert/strict");
const scoring = require("../js/app.scoring.js");

test("test scoring: +1 per correct, -1/3 per wrong, blank 0", () => {
  const r = scoring.score("test", [{ selected: "A", correct: true }, { selected: "B", correct: false }, null]);
  assert.equal(r.points.toFixed(4), (1 - 1 / 3).toFixed(4));
  assert.equal(r.max, 3);
  assert.equal(r.correct, 1);
  assert.equal(r.wrong, 1);
  assert.equal(r.blank, 1);
});

test("caso scoring: +50 per correct, -50/3 per wrong, pass at 50%", () => {
  const r = scoring.score("caso", [{ correct: true }, { correct: true }, { correct: false }, null]);
  assert.equal(r.max, 200);
  assert.equal(r.points.toFixed(2), (100 - 50 / 3).toFixed(2));
  assert.equal(r.pct, 41.7);
  assert.equal(r.passed, false);
});

test("exactly 50% passes", () => {
  const r = scoring.score("test", [{ correct: true }, null]);
  assert.equal(r.pct, 50);
  assert.equal(r.passed, true);
});

test("all blank gives zero and no NaN", () => {
  const r = scoring.score("test", [null, null]);
  assert.equal(r.points, 0);
  assert.equal(r.pct, 0);
  assert.equal(r.passed, false);
  const b = scoring.topicBreakdown([{ topic: "A" }, { topic: "A" }], [null, null]);
  assert.deepEqual(b, [{ topic: "A", total: 2, correct: 0, wrong: 0, blank: 2 }]);
});

test("empty answer list does not divide by zero", () => {
  const r = scoring.score("test", []);
  assert.equal(r.max, 0);
  assert.equal(r.pct, 0);
  assert.equal(r.passed, false);
});

test("points never below zero", () => {
  assert.equal(scoring.score("test", [{ correct: false }]).points, 0);
});

test("topicBreakdown groups and sorts by topic", () => {
  const items = [{ topic: "B. x" }, { topic: "A. y" }, { topic: "B. x" }];
  const answers = [{ correct: true }, { correct: false }, null];
  assert.deepEqual(scoring.topicBreakdown(items, answers), [
    { topic: "A. y", total: 1, correct: 0, wrong: 1, blank: 0 },
    { topic: "B. x", total: 2, correct: 1, wrong: 0, blank: 1 },
  ]);
});

test("itemKey namespaces by kind", () => {
  assert.equal(scoring.itemKey("caso", "1A02001"), "caso:1A02001");
  assert.equal(scoring.itemKey("test", "1A02001"), "test:1A02001");
});

test("TIME_LIMIT_MS is two hours", () => {
  assert.equal(scoring.TIME_LIMIT_MS, 7200000);
});

test("timeLimit adds 40 minutes only when extra time is asked for", () => {
  assert.equal(scoring.EXTRA_TIME_MS, 2400000);
  assert.equal(scoring.timeLimit(false), 7200000);
  assert.equal(scoring.timeLimit(), 7200000);
  assert.equal(scoring.timeLimit(true), 9600000);
  assert.equal(scoring.timeLimit({}), 7200000); // un evento del DOM no cuenta como "sí"
});

test("examQuota reproduces the official split and stays proportional", () => {
  const { examQuota, EXAM_BLOCKS } = scoring;
  assert.deepEqual(examQuota(200), EXAM_BLOCKS);
  assert.deepEqual(examQuota(50), { A: 7, B: 6, C: 6, D: 6, E: 9, F: 7, G: 6, H: 3 });
  assert.deepEqual(examQuota(100), { A: 14, B: 12, C: 12, D: 12, E: 18, F: 14, G: 12, H: 6 });
  // 20: A, F y E ganan por resto; el cuarto sobrante es un empate entre B, C, D y G.
  assert.deepEqual(examQuota(20), { A: 3, B: 3, C: 2, D: 2, E: 4, F: 3, G: 2, H: 1 });
  const seq = [0, 0, 0, 0.9, 0, 0, 0, 0];
  let i = 0;
  assert.deepEqual(examQuota(20, () => seq[i++]), { A: 3, B: 2, C: 2, D: 3, E: 4, F: 3, G: 2, H: 1 });
  [0, 1, 7, 20, 33, 199].forEach((n) => {
    const q = examQuota(n, Math.random);
    assert.equal(Object.values(q).reduce((a, b) => a + b, 0), n);
    Object.entries(q).forEach(([b, c]) => assert.ok(Math.abs(c - (n * EXAM_BLOCKS[b]) / 200) < 1, `${n} ${b}`));
  });
});
