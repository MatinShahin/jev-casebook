#!/usr/bin/env node
/* Offline checks for every module: no API calls. Run with `npm test`. */
"use strict";
const assert = require("assert");
const path = require("path");
const { MODULES, GROUPS } = require(path.join(__dirname, "..", "src", "modules.js"));
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("  ok  " + name); };
const defaults = (m) => Object.fromEntries(m.fields.map((f) => [f.key, f.def]));

// Build a synthetic Jev answer where every yes/no is p and every choice/score is the given option.
function answers(m, p, pick) {
  const a = {};
  for (const [k, q] of Object.entries(m.questions)) {
    if (q.type === "noul") a[k] = p;
    else if (q.type === "choice") { const o = Object.keys(q.criteria), c = pick === "last" ? o[o.length - 1] : o[0]; a[k] = { choice: c, confidence: p, probabilities: Object.fromEntries(o.map((x) => [x, x === c ? p : (1 - p) / (o.length - 1)])) }; }
    else a[k] = { score: p * (q.criteria.length - 1), confidence: 0.9, probabilities: {} };
  }
  return a;
}

console.log("Jev Casebook self-test");
ok("8 modules in 4 groups", () => { assert.strictEqual(MODULES.length, 8); assert.deepStrictEqual(GROUPS.length, 4); MODULES.forEach((m) => assert.ok(GROUPS.includes(m.group), m.id)); });
ok("module ids are unique", () => assert.strictEqual(new Set(MODULES.map((m) => m.id)).size, 8));
for (const m of MODULES) {
  ok(`${m.id}: business story is complete`, () => ["title", "industry", "problem", "today", "withJev", "buyer"].forEach((k) => assert.ok(m[k] && m[k].length > 10, k)));
  ok(`${m.id}: questions are valid Jev types`, () => {
    for (const [k, q] of Object.entries(m.questions)) {
      assert.ok(/^[a-z_]+$/.test(k), k); assert.ok(["noul", "choice", "score"].includes(q.type)); assert.ok(q.instructions.includes("`"), k + " should name a state field in backticks");
      if (q.type === "choice") assert.ok(Object.keys(q.criteria).length >= 2);
      if (q.type === "score") assert.ok(Array.isArray(q.criteria) && q.criteria.length >= 2);
    }
  });
  ok(`${m.id}: every example case builds a request`, () => {
    for (const c of m.cases) {
      const v = { ...defaults(m), ...c.values };
      Object.keys(c.values).forEach((k) => assert.ok(m.fields.some((f) => f.key === k), `${c.id} uses unknown field ${k}`));
      if (m.precheck && m.precheck(v)) continue;
      const s = m.state(v); assert.ok(s && typeof s === "object");
    }
  });
  ok(`${m.id}: decision rule covers confident, doubtful and negative answers`, () => {
    const th = Object.fromEntries(m.thresholds.map((t) => [t.key, t.def]));
    const v = { ...defaults(m), ...m.cases[0].values };
    const outs = new Set();
    for (const p of [0.02, 0.5, 0.98]) for (const pick of ["first", "last"]) {
      const d = m.decide(answers(m, p, pick), v, th);
      assert.ok(d.label && d.action && typeof d.auto === "boolean" && ["go", "stop", "hold", "info"].includes(d.tone), JSON.stringify(d));
      outs.add(d.outcome);
    }
    assert.ok(outs.size >= 2, "decide should produce more than one outcome");
  });
  ok(`${m.id}: thresholds have sane ranges`, () => m.thresholds.forEach((t) => assert.ok(t.min < t.max && t.def >= t.min && t.def <= t.max, t.key)));
}
ok("refund precheck blocks unknown orders and over-refunds without calling Jev", () => {
  const m = MODULES.find((x) => x.id === "refund-gate"), v = defaults(m);
  assert.strictEqual(m.precheck({ ...v, order_id: "ORD-0000", amount: 1 }).outcome, "block");
  assert.strictEqual(m.precheck({ ...v, order_id: "ORD-1234", amount: 80 }).outcome, "block");
  assert.strictEqual(m.precheck({ ...v, order_id: "ORD-1234", amount: 12 }), null);
});
console.log(`\n${n} checks passed`);
