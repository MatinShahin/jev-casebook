#!/usr/bin/env node
/* Generate docs/MODULES.md from src/modules.js so the docs never drift from the code. */
"use strict";
const fs = require("fs");
const path = require("path");
const { MODULES, GROUPS } = require(path.join(__dirname, "..", "src", "modules.js"));
const TYPE = { noul: "yes / no + probability", choice: "choice + probabilities", score: "scale position" };
const tick = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
let md = "# Module reference\n\n_Generated from `src/modules.js` by `npm run docs`. Do not edit by hand._\n\n";
md += GROUPS.map((g) => `- **${g}**: ` + MODULES.filter((m) => m.group === g).map((m) => `[${m.title}](#${m.id})`).join(", ")).join("\n") + "\n\n";
for (const m of MODULES) {
  md += `---\n\n<a id="${m.id}"></a>\n## ${m.title}\n\n**${m.group}** · ${m.industry} · id \`${m.id}\`\n\n`;
  md += `| | |\n|---|---|\n| Problem | ${tick(m.problem)} |\n| Today | ${tick(m.today)} |\n| With Jev | ${tick(m.withJev)} |\n| Buyer | ${tick(m.buyer)} |\n\n`;
  md += `### Inputs\n\n${m.fields.map((f) => `- \`${f.key}\`: ${f.label}${f.type === "select" ? " (" + f.options.join(", ") + ")" : ""}`).join("\n")}\n\n`;
  md += `### Questions sent to Jev\n\n| Key | Type | Instruction |\n|---|---|---|\n`;
  for (const [k, q] of Object.entries(m.questions)) {
    let ins = tick(q.instructions);
    if (q.type === "choice") ins += "<br>" + Object.entries(q.criteria).map(([o, d]) => `\`${o}\`: ${tick(d)}`).join("<br>");
    if (q.type === "score") ins += "<br>" + q.criteria.map((d, i) => `${i}: ${tick(d)}`).join("<br>");
    md += `| \`${k}\` | ${TYPE[q.type]} | ${ins} |\n`;
  }
  md += `\n### Decision thresholds (defaults)\n\n${m.thresholds.map((t) => `- ${t.label}: **${t.money ? "$" + t.def.toLocaleString("en-US") : t.def}** (range ${t.min}–${t.max})`).join("\n")}\n\n`;
  md += m.precheck ? "A fixed rule runs before Jev and blocks impossible requests (unknown order, amount above what is left) without an API call.\n\n" : "";
  md += `### Example cases\n\n${m.cases.map((c) => `- ${c.name}`).join("\n")}\n\n`;
  md += `### Value model defaults\n\n${m.value.volume.toLocaleString("en-US")} ${m.value.unit} a month · ${m.value.minutes} min of staff time each · $${m.value.rate}/hour\n\n`;
}
fs.writeFileSync(path.join(__dirname, "..", "docs", "MODULES.md"), md);
console.log("Wrote docs/MODULES.md (" + md.length + " chars)");
