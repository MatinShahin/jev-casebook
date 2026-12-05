#!/usr/bin/env node
/* Run the Casebook's example cases on Jev from the command line.
 *
 *   OPENROUTER_API_KEY=sk-or-... node scripts/run-cases.js                 # all 8 modules
 *   OPENROUTER_API_KEY=sk-or-... node scripts/run-cases.js --module refund-gate
 *
 * Options: --module <id|all>  --model <slug> (default typesafe/jev-1.13)  --out <file.json>
 * Prints each case's business decision and the probabilities behind it, plus total cost. */
"use strict";
const fs = require("fs");
const path = require("path");
const { MODULES } = require(path.join(__dirname, "..", "src", "modules.js"));

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith("--") ? a.concat([[x.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true]]) : a), []));
const KEY = process.env.OPENROUTER_API_KEY;
const BASE = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai").replace(/\/$/, "");
const MODEL = args.model || "typesafe/jev-1.13";
if (!KEY) { console.error("Set OPENROUTER_API_KEY first."); process.exit(1); }
const mods = !args.module || args.module === "all" ? MODULES : MODULES.filter((m) => m.id === args.module);
if (!mods.length) { console.error("Unknown module. Choose one of: " + MODULES.map((m) => m.id).join(", ")); process.exit(1); }

const defaults = (m) => Object.fromEntries(m.fields.map((f) => [f.key, f.def]));
const questions = (m) => Object.fromEntries(Object.entries(m.questions).map(([k, q]) => [k, { type: q.type, instructions: q.instructions, ...(q.criteria ? { criteria: q.criteria } : {}) }]));
function normalize(m, answers) {
  const out = {};
  for (const [k, q] of Object.entries(m.questions)) {
    const a = answers[k];
    out[k] = q.type === "noul" ? a.noul : q.type === "choice" ? { choice: a.choice, confidence: a.confidence, probabilities: a.probabilities || {} } : { score: a.score, confidence: a.confidence, probabilities: a.probabilities || {} };
  }
  return out;
}
const fmt = (a) => (typeof a === "number" ? a.toFixed(2) : a.choice != null ? `${a.choice} (${Number(a.confidence).toFixed(2)})` : Number(a.score).toFixed(2));

(async () => {
  const log = { model: MODEL, ran: new Date().toISOString(), modules: {} }; let total = 0;
  for (const m of mods) {
    const th = Object.fromEntries(m.thresholds.map((t) => [t.key, t.def]));
    console.log(`\n${m.title}  (${m.industry})`);
    log.modules[m.id] = [];
    for (const c of m.cases) {
      const v = { ...defaults(m), ...c.values };
      let decision, answers = null, cost = 0;
      const pre = m.precheck && m.precheck(v);
      if (pre) decision = pre;
      else {
        const r = await fetch(BASE + "/api/alpha/decisions", { method: "POST", headers: { Authorization: "Bearer " + KEY, "Content-Type": "application/json", "X-Title": "Jev Casebook CLI" }, body: JSON.stringify({ model: MODEL, state: m.state(v), questions: questions(m) }) });
        const text = await r.text();
        if (!r.ok) { console.error(`  ${c.name}: HTTP ${r.status} ${text.slice(0, 200)}`); if (r.status === 401 || r.status === 402) process.exit(1); continue; }
        const d = JSON.parse(text); answers = normalize(m, d.answers); cost = (d.usage && d.usage.cost) || 0; total += cost;
        decision = m.decide(answers, v, th);
      }
      const probs = answers ? Object.entries(answers).map(([k, a]) => `${k}=${fmt(a)}`).join("  ") : "rule check, no Jev call";
      console.log(`  ${decision.auto ? "AUTO " : "HUMAN"}  ${decision.label.padEnd(28)} ${c.name}\n         ${probs}`);
      log.modules[m.id].push({ case: c.id, name: c.name, decision: decision.label, outcome: decision.outcome, automated: decision.auto, answers, cost });
    }
  }
  console.log(`\nTotal Jev cost: $${total.toFixed(6)}`);
  if (args.out) { fs.writeFileSync(args.out, JSON.stringify(log, null, 2)); console.log("Saved " + args.out); }
})();
