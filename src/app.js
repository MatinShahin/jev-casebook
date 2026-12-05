(function () {
  "use strict";
  const { MODULES, GROUPS } = window.CASEBOOK;
  const app = document.getElementById("app");
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const f2 = (n) => Number(n).toFixed(2);
  const money = (n, d = 2) => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const tinyMoney = (n) => (n == null ? "n/a" : n === 0 ? "$0" : n < 0.01 ? "$" + Number(n).toPrecision(2) : money(n, 4));
  let toastT;
  const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2200); };

  /* ---------------- per-module saved state ---------------- */
  const mem = {};
  function S(m) {
    if (mem[m.id]) return mem[m.id];
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem("casebook:" + m.id) || "{}"); } catch (e) {}
    const th = {}; m.thresholds.forEach((t) => (th[t.key] = saved.th && saved.th[t.key] != null ? saved.th[t.key] : t.def));
    mem[m.id] = { th, results: saved.results || {}, own: saved.own || null, ownValues: saved.ownValues || null, calc: saved.calc || { ...m.value }, tab: "examples", open: {}, running: {}, csv: null };
    return mem[m.id];
  }
  function save(m) {
    const s = S(m);
    try { localStorage.setItem("casebook:" + m.id, JSON.stringify({ th: s.th, results: s.results, own: s.own, ownValues: s.ownValues, calc: s.calc })); } catch (e) {}
  }

  /* ---------------- settings and connection ---------------- */
  const ENDPOINT = "https://openrouter.ai/api/alpha/decisions";
  const MODELS = ["typesafe/jev-1.13", "~typesafe/jev-latest"];
  const cfg = { key: "", remember: false, model: MODELS[0], parallel: 3, tested: null };
  (function loadCfg() {
    try { Object.assign(cfg, JSON.parse(localStorage.getItem("casebook:settings") || "{}")); } catch (e) {}
    if (!cfg.key) { try { cfg.key = sessionStorage.getItem("casebook:key") || ""; } catch (e) {} }
  })();
  function saveCfg() {
    const keep = { remember: cfg.remember, model: cfg.model, parallel: cfg.parallel, tested: cfg.tested };
    if (cfg.remember) keep.key = cfg.key;
    try { localStorage.setItem("casebook:settings", JSON.stringify(keep)); } catch (e) {}
    try { if (cfg.remember || !cfg.key) sessionStorage.removeItem("casebook:key"); else sessionStorage.setItem("casebook:key", cfg.key); } catch (e) {}
  }
  const status = { get hasKey() { return !!cfg.key; } };
  const masked = (k) => (k ? k.slice(0, 9) + "…" + k.slice(-4) : "");
  function refreshStatus() {
    const b = $("#conn");
    b.dataset.state = cfg.key ? "ok" : "none";
    $("#conn-text").innerHTML = cfg.key ? 'Connected<span class="wide"> to ' + esc(cfg.model) + "</span>" : "Add OpenRouter key";
    return Promise.resolve();
  }
  function openKey() { toast("Add your OpenRouter API key in Settings first"); location.hash = "#/settings"; }
  function explain(code, text) {
    let msg = ""; try { const j = JSON.parse(text); msg = (j.error && (j.error.message || j.error)) || j.message || ""; } catch (e) { msg = String(text || "").slice(0, 300); }
    if (code === 401) return "OpenRouter rejected the API key. Check that it's copied completely and still active at openrouter.ai/settings/keys.";
    if (code === 402) return "Your OpenRouter account is out of credits. Add credits at openrouter.ai/settings/credits.";
    if (code === 429) return "OpenRouter is rate-limiting requests. Lower parallel requests in Settings or wait a few seconds.";
    return "OpenRouter returned " + code + (msg ? ": " + msg : "");
  }
  let relayOK = false;
  async function probeRelay() {
    if (!/^https?:$/.test(location.protocol) || !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
    try { const j = await (await fetch("/api/status", { cache: "no-store" })).json(); relayOK = !!j.relay; } catch (e) {}
  }
  async function callJev(state, questions) {
    const request = { model: cfg.model, state, questions };
    const t0 = performance.now();
    let r, text;
    try {
      r = relayOK
        ? await fetch("/api/relay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: cfg.key, body: request }) })
        : await fetch(ENDPOINT, { method: "POST", headers: { Authorization: "Bearer " + cfg.key, "Content-Type": "application/json", "X-Title": "Jev Casebook" }, body: JSON.stringify(request) });
      text = await r.text();
    } catch (e) {
      return { ok: false, request, error: relayOK ? "Can't reach the local Casebook server. Is it still running?" : "The browser couldn't reach openrouter.ai. Check your internet, VPN or proxy, or run `node server.js` and open http://localhost:4317 so requests go through the local server." };
    }
    const latency = Math.round(performance.now() - t0);
    if (!r.ok) return { ok: false, request, latency, error: explain(r.status, text) };
    let data; try { data = JSON.parse(text); } catch (e) { return { ok: false, request, latency, error: "OpenRouter sent a response that isn't JSON." }; }
    if (!data.answers) return { ok: false, request, latency, error: "The response has no answers." };
    return { ok: true, request, latency, data };
  }

  function settingsView() {
    document.title = "Settings · Jev Casebook";
    const opt = (v) => `<option value="${esc(v)}" ${cfg.model === v ? "selected" : ""}>${esc(v)}</option>`;
    app.innerHTML = `<a class="back" href="#/">All cases</a>
      <header class="mhead"><h1>Settings</h1><p class="prose">Connect your OpenRouter account. The key is used only by this page in your browser to call Jev at openrouter.ai.</p></header>
      <div class="layout"><div style="min-width:0;display:grid;gap:16px">
        <section class="panel form">
          <h3>OpenRouter API key</h3>
          <div class="field"><label for="set-key">API key</label>
            <div class="row" style="flex-wrap:nowrap"><input id="set-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-or-v1-…" value="${esc(cfg.key)}"><button type="button" class="btn quiet" id="set-show">Show</button></div>
            <p class="fine" id="set-keyinfo">${cfg.key ? "Saved key: " + esc(masked(cfg.key)) : "No key yet. Create one at openrouter.ai/settings/keys."}</p></div>
          <label class="check" for="set-remember"><input type="checkbox" id="set-remember" ${cfg.remember ? "checked" : ""}> Remember the key in this browser. Leave this off on a shared computer: the key is then kept only until you close the tab.</label>
          <div class="row"><button class="btn primary" id="set-save">Save and test</button><button class="btn" id="set-forget" ${cfg.key ? "" : "hidden"}>Remove key</button></div>
          <div id="set-msg"></div>
        </section>
        <section class="panel form">
          <h3>Model and speed</h3>
          <div class="two">
            <div class="field"><label for="set-model">Jev version</label><select id="set-model">${MODELS.map(opt).join("")}${MODELS.includes(cfg.model) ? "" : opt(cfg.model)}</select>
              <p class="fine">Pin 1.13 so your thresholds keep meaning the same thing. Latest follows new releases.</p></div>
            <div class="field"><label for="set-par">Requests at the same time</label><select id="set-par">${[1, 2, 3, 4, 5].map((n) => `<option ${cfg.parallel === n ? "selected" : ""}>${n}</option>`).join("")}</select>
              <p class="fine">Used by Run all and CSV uploads. Lower it if OpenRouter rate-limits you.</p></div>
          </div>
        </section>
        <section class="panel form">
          <h3>Saved results</h3>
          <p class="fine">Jev's answers and your thresholds are kept in this browser so you don't pay to run cases twice.</p>
          <div class="row"><button class="btn" id="set-clear">Delete all saved results</button></div>
        </section>
      </div>
      <aside class="rail"><div class="panel"><h3>About the key</h3>
        <p class="fine" style="margin-top:8px">Each case sends one request to openrouter.ai with your key. Calls are billed to your OpenRouter account; one decision usually costs well under $0.0001, and every result shows its real cost.</p>
        <p class="fine" style="margin-top:8px">Don't publish this file on a website with your key saved in it. To share the app with customers, use the server version, which keeps the key off the page.</p>
        ${cfg.tested ? `<p class="fine" style="margin-top:8px">Last successful test: ${esc(new Date(cfg.tested.at).toLocaleString())}, model ${esc(cfg.tested.model)}.</p>` : ""}</div></aside></div>`;
    $("#set-show").onclick = () => { const i = $("#set-key"); i.type = i.type === "password" ? "text" : "password"; $("#set-show").textContent = i.type === "password" ? "Show" : "Hide"; };
    $("#set-model").onchange = (e) => { cfg.model = e.target.value; saveCfg(); refreshStatus(); toast("Model set to " + cfg.model); };
    $("#set-par").onchange = (e) => { cfg.parallel = Number(e.target.value); saveCfg(); toast("Saved"); };
    $("#set-forget").onclick = () => { cfg.key = ""; cfg.tested = null; saveCfg(); refreshStatus(); settingsView(); toast("Key removed from this browser"); };
    $("#set-clear").onclick = () => { MODULES.forEach((m) => { try { localStorage.removeItem("casebook:" + m.id); } catch (e) {} delete mem[m.id]; }); toast("Saved results deleted"); };
    $("#set-save").onclick = async () => {
      const k = $("#set-key").value.trim(), msg = $("#set-msg");
      if (!/^sk-or-/.test(k)) { msg.innerHTML = `<p class="err">OpenRouter keys start with sk-or-. Copy the whole key from openrouter.ai/settings/keys.</p>`; return; }
      const b = $("#set-save"); b.disabled = true; b.textContent = "Testing";
      msg.innerHTML = `<p class="wait"><span class="spin"></span>Sending one test decision to Jev</p>`;
      const prev = cfg.key; cfg.key = k;
      const r = await callJev({ text: "Hello there" }, { greeting: { type: "noul", instructions: "`text` is a greeting." } });
      b.disabled = false; b.textContent = "Save and test";
      if (!r.ok) { cfg.key = prev; msg.innerHTML = `<p class="err">${esc(r.error)}</p>`; return; }
      cfg.remember = $("#set-remember").checked; cfg.tested = { at: new Date().toISOString(), model: r.data.model }; saveCfg(); refreshStatus(); $("#set-keyinfo").textContent = "Saved key: " + masked(cfg.key); $("#set-forget").hidden = false;
      msg.innerHTML = `<div class="verdict t-go"><span class="what">Connected</span><p>Jev answered in ${r.latency} ms (${esc(r.data.model)}). Test cost ${tinyMoney(r.data.usage && r.data.usage.cost)}. Open any case and run it.</p></div>`;
    };
  }

  /* ---------------- Jev calls ---------------- */
  const defaults = (m) => Object.fromEntries(m.fields.map((f) => [f.key, f.def]));
  const full = (m, v) => ({ ...defaults(m), ...v });
  const jevQuestions = (m) => Object.fromEntries(Object.entries(m.questions).map(([k, q]) => {
    const o = { type: q.type, instructions: q.instructions }; if (q.criteria) o.criteria = q.criteria; return [k, o];
  }));
  function normalize(m, answers) {
    const out = {};
    for (const [k, q] of Object.entries(m.questions)) {
      const a = answers[k];
      if (!a) throw new Error("Jev did not answer " + k);
      if (q.type === "noul") { if (typeof a.noul !== "number") throw new Error("Unexpected answer for " + k); out[k] = a.noul; }
      else if (q.type === "choice") out[k] = { choice: a.choice, confidence: a.confidence, probabilities: a.probabilities || {} };
      else out[k] = { score: a.score, confidence: a.confidence, probabilities: a.probabilities || {}, legend: a.legend || {} };
    }
    return out;
  }
  async function runOne(m, values) {
    const v = full(m, values);
    const at = new Date().toISOString();
    if (m.precheck) { const pre = m.precheck(v); if (pre) return { ok: true, pre, values: v, at, cost: 0 }; }
    if (!status.hasKey) return { ok: false, error: "Add your OpenRouter API key in Settings first.", values: v, at };
    let state;
    try { state = m.state(v); } catch (e) { return { ok: false, error: "An input isn't valid: " + e.message, values: v, at }; }
    const j = await callJev(state, jevQuestions(m));
    if (!j.ok) return { ok: false, error: j.error, values: v, at, request: j.request };
    try { return { ok: true, answers: normalize(m, j.data.answers), data: j.data, request: j.request, latency: j.latency, cost: j.data.usage && j.data.usage.cost, values: v, at }; }
    catch (e) { return { ok: false, error: e.message, values: v, at, request: j.request }; }
  }
  function decisionOf(m, res) {
    if (!res || !res.ok) return null;
    if (res.pre) return res.pre;
    try { return m.decide(res.answers, res.values, S(m).th); } catch (e) { return { outcome: "error", label: "Rule error", tone: "stop", auto: false, action: e.message, notes: [] }; }
  }
  async function pool(items, n, fn) {
    let i = 0; const workers = Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const idx = i++; await fn(items[idx], idx); } });
    await Promise.all(workers);
  }

  /* ---------------- rendering helpers ---------------- */
  function meter(q, k, a, th) {
    if (q.type === "noul") {
      const ticks = (q.ticks ? q.ticks(th) : []).map((t) => `<span class="tick" style="left:${t * 100}%" title="Your threshold ${f2(t)}"></span>`).join("");
      return `<div class="meter"><div class="meter-h"><span><b>${esc(q.label)}</b> <code>${esc(k)}</code></span><span class="v">${f2(a)}</span></div>
        <div class="scale" role="img" aria-label="${esc(q.label)} probability ${f2(a)}"><span class="fill" style="width:${a * 100}%"></span>${ticks}<span class="pin" style="left:${a * 100}%"></span></div>
        <div class="scale-l"><span>0 no</span><span>${ticks ? "lines mark your thresholds" : ""}</span><span>1 yes</span></div></div>`;
    }
    if (q.type === "choice") {
      const opts = Object.keys(q.criteria).map((o) => [o, Number(a.probabilities[o] || 0)]).sort((x, y) => y[1] - x[1]);
      return `<div class="meter"><div class="meter-h"><span><b>${esc(q.label)}</b> <code>${esc(k)}</code></span><span class="v">${esc(a.choice)}</span></div>
        <div class="opts">${opts.map(([o, p]) => `<div class="opt ${o === a.choice ? "on" : ""}"><span class="n">${esc(o)}</span><span class="bar"><i style="width:${p * 100}%"></i></span><span class="p">${f2(p)}</span></div>`).join("")}</div>
        <div class="scale-l"><span>Confidence ${a.confidence != null ? f2(a.confidence) : "n/a"}</span></div></div>`;
    }
    const n = q.criteria.length, pos = Math.max(0, Math.min(1, a.score / (n - 1))), on = Math.round(a.score);
    const ticks = q.criteria.map((_, i) => `<span class="tick" style="left:${(i / (n - 1)) * 100}%;opacity:.25"></span>`).join("");
    return `<div class="meter steps"><div class="meter-h"><span><b>${esc(q.label)}</b> <code>${esc(k)}</code></span><span class="v">${a.score.toFixed(2)}<span class="fine"> of ${n - 1}</span></span></div>
      <div class="scale" role="img" aria-label="${esc(q.label)} ${a.score.toFixed(2)}"><span class="fill" style="width:${pos * 100}%"></span>${ticks}<span class="pin" style="left:${pos * 100}%"></span></div>
      <div class="seglabels" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${q.criteria.map((c, i) => `<span class="${i === on ? "on" : ""}" style="text-align:${i === 0 ? "left" : i === n - 1 ? "right" : "center"}">${esc(c)}</span>`).join("")}</div></div>`;
  }
  function resultHTML(m, res) {
    if (!res) return "";
    if (!res.ok) return `<p class="err">${esc(res.error)}</p>`;
    const d = decisionOf(m, res), th = S(m).th;
    const v = `<div class="verdict t-${d.tone}"><span class="auto">${d.auto ? "Handled automatically" : "A person handles this"}</span><span class="what">${esc(d.label)}</span><p>${esc(d.action)}</p>${d.notes && d.notes.length ? `<ul>${d.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}</div>`;
    if (res.pre) return v + `<div class="foot"><span>Decided by a fixed rule before Jev. No API cost.</span></div>`;
    const meters = `<div class="meters">${Object.entries(m.questions).map(([k, q]) => meter(q, k, res.answers[k], th)).join("")}</div>`;
    const u = res.data.usage || {};
    const foot = `<div class="foot"><span>${esc(res.data.model)}</span><span>${res.latency} ms</span><span>${u.input_tokens != null ? u.input_tokens + " input tokens" : ""}</span><span>Cost ${tinyMoney(u.cost)}</span><span>${new Date(res.at).toLocaleString()}</span></div>
      <details><summary>Show request and Jev's response</summary><div class="form"><pre class="json">${esc(JSON.stringify(res.request, null, 2))}</pre><pre class="json">${esc(JSON.stringify(res.data, null, 2))}</pre></div></details>`;
    return v + meters + foot;
  }
  const longest = (o) => Object.values(o).map(String).sort((a, b) => b.length - a.length)[0] || "";
  const chipFor = (m, res) => { const d = decisionOf(m, res); if (!res) return ""; if (!res.ok) return `<span class="chip t-stop">Error</span>`; return `<span class="chip t-${d.tone}">${esc(d.label)}</span>`; };
  const qTypes = (m) => {
    const c = { choice: 0, noul: 0, score: 0 }; Object.values(m.questions).forEach((q) => c[q.type]++);
    const t = []; if (c.choice) t.push(c.choice > 1 ? c.choice + " choices" : "Choice"); if (c.score) t.push(c.score > 1 ? c.score + " scales" : "Scale"); if (c.noul) t.push(c.noul + " yes or no");
    return t;
  };

  /* ---------------- home ---------------- */
  function home() {
    document.title = "Jev Casebook";
    const groups = GROUPS.map((g) => {
      const ms = MODULES.filter((m) => m.group === g);
      return `<section class="group"><h2>${esc(g)}</h2><div class="cases-grid">${ms.map((m) => {
        const s = S(m), rs = Object.values(s.results).filter((r) => r && r.ok), auto = rs.filter((r) => decisionOf(m, r).auto).length;
        return `<a class="casefile" href="#/m/${m.id}"><span class="ind">${esc(m.industry)}</span><h3>${esc(m.title)}</h3>${rs.length ? `<span class="lastrun">${auto} of ${rs.length} automated</span>` : "<span></span>"}<p class="prose">${esc(m.problem)}</p><div class="qs">${qTypes(m).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}<span class="tag">${m.cases.length} example cases</span></div></a>`;
      }).join("")}</div></section>`;
    }).join("");
    app.innerHTML = `<section class="hero"><div><h1>Eight business cases, decided by Jev.</h1>
      <p class="prose">Each module is a real business process where a decision gets made thousands of times a month. Open one, run the cases, and see Jev's actual answers and what the business would do with them. Then try your own data.</p></div>
      <div class="how"><ol>
        <li><span class="n">1</span><div><b>Send the situation</b><p class="fine">The ticket, invoice or command, plus your policy, as structured data.</p></div></li>
        <li><span class="n">2</span><div><b>Jev answers typed questions</b><p class="fine">Pick a team, yes or no, or a position on a scale, each with a probability. No text to parse.</p></div></li>
        <li><span class="n">3</span><div><b>Your thresholds pick the action</b><p class="fine">Confident answers are handled automatically. Uncertain ones go to a person.</p></div></li>
      </ol></div></section>${groups}
      <p class="fine" style="margin-top:28px">Example inputs are written to mirror real situations in each industry. Every result is a live call to Jev through your OpenRouter account.</p>`;
  }

  /* ---------------- module page ---------------- */
  function moduleView(m) {
    const s = S(m);
    document.title = m.title + " · Jev Casebook";
    app.innerHTML = `<a class="back" href="#/">All cases</a>
      <header class="mhead"><span class="ind">${esc(m.industry)}</span><h1>${esc(m.title)}</h1><p class="prose">${esc(m.problem)}</p></header>
      <section class="story"><div><h3>How it's done today</h3><p class="prose">${esc(m.today)}</p></div><div><h3>With Jev</h3><p class="prose">${esc(m.withJev)}</p></div><div><h3>Who pays for this</h3><p class="prose">${esc(m.buyer)}</p></div></section>
      <div class="layout"><div style="min-width:0">
        <div class="tabs" role="tablist">
          <button role="tab" data-tab="examples" aria-selected="${s.tab === "examples"}">Example cases</button>
          <button role="tab" data-tab="own" aria-selected="${s.tab === "own"}">Your own case</button>
          <button role="tab" data-tab="csv" aria-selected="${s.tab === "csv"}">Upload a CSV</button>
        </div><div id="tabbody"></div></div>
        <aside class="rail"><div class="panel" id="rules"></div><div class="panel" id="calc"></div></aside></div>`;
    app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { s.tab = b.dataset.tab; app.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", x === b)); renderTab(m); }));
    renderRules(m); renderTab(m); renderCalc(m);
  }
  function renderTab(m) { const s = S(m); if (s.tab === "examples") renderExamples(m); else if (s.tab === "own") renderOwn(m); else renderCsv(m); }

  function statsHTML(m, list) {
    const rs = list.filter((r) => r && r.ok);
    if (!rs.length) return `<p class="fine">Run the cases to see Jev's real answers.</p>`;
    const ds = rs.map((r) => decisionOf(m, r)), auto = ds.filter((d) => d.auto).length;
    const costs = rs.map((r) => r.cost || 0), lat = rs.filter((r) => r.latency).map((r) => r.latency);
    return `<div class="stats"><div class="stat"><b>${auto} of ${rs.length}</b><span>handled automatically</span></div><div class="stat"><b>${rs.length - auto}</b><span>sent to a person</span></div><div class="stat"><b>${tinyMoney(costs.reduce((a, b) => a + b, 0))}</b><span>total Jev cost</span></div>${lat.length ? `<div class="stat"><b>${Math.round(lat.reduce((a, b) => a + b, 0) / lat.length)} ms</b><span>average response</span></div>` : ""}</div>`;
  }

  function renderExamples(m) {
    const s = S(m), body = $("#tabbody");
    const anyRunning = Object.values(s.running).some(Boolean);
    body.innerHTML = `<div class="runbar"><div id="exstats">${statsHTML(m, m.cases.map((c) => s.results[c.id]))}</div>
      <button class="btn primary" id="runall" ${anyRunning ? "disabled" : ""}>${anyRunning ? "Running" : "Run all " + m.cases.length + " cases"}</button></div>
      ${m.cases.map((c) => caseHTML(m, c)).join("")}`;
    $("#runall").onclick = async () => {
      if (!status.hasKey) return openKey();
      m.cases.forEach((c) => { s.running[c.id] = true; s.open[c.id] = true; }); renderExamples(m);
      await pool(m.cases, cfg.parallel, async (c) => { s.results[c.id] = await runOne(m, c.values); s.running[c.id] = false; save(m); updateCase(m, c); });
      renderExamples(m); renderCalc(m);
      const errs = m.cases.filter((c) => s.results[c.id] && !s.results[c.id].ok);
      toast(errs.length ? errs.length + " cases failed. See the error on each case." : "All cases ran on Jev.");
    };
    body.querySelectorAll("[data-run]").forEach((b) => (b.onclick = async () => {
      const c = m.cases.find((x) => x.id === b.dataset.run);
      if (!status.hasKey && !(m.precheck && m.precheck(full(m, c.values)))) return openKey();
      s.running[c.id] = true; s.open[c.id] = true; updateCase(m, c);
      s.results[c.id] = await runOne(m, c.values); s.running[c.id] = false; save(m);
      updateCase(m, c); $("#exstats").innerHTML = statsHTML(m, m.cases.map((x) => s.results[x.id])); renderCalc(m);
    }));
    body.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = () => { const c = m.cases.find((x) => x.id === b.dataset.toggle); s.open[c.id] = !s.open[c.id]; updateCase(m, c); }));
  }
  function caseInputs(m, c) {
    const own = Object.keys(c.values), shared = m.fields.filter((f) => !own.includes(f.key));
    const dl = (keys) => `<dl>${keys.map((k) => { const f = m.fields.find((x) => x.key === k); const v = full(m, c.values)[k]; return `<dt>${esc(f ? f.label : k)}</dt><dd>${esc(f && f.type === "number" && /amount|USD/.test(f.label) ? money(v) : v)}</dd>`; }).join("")}</dl>`;
    return `<div class="inputs">${dl(own)}${shared.length ? `<details><summary>Shared context sent with every case (${shared.map((f) => esc(f.label.toLowerCase())).join(", ")})</summary>${dl(shared.map((f) => f.key))}</details>` : ""}</div>`;
  }
  function caseHTML(m, c) {
    const s = S(m), res = s.results[c.id], open = s.open[c.id], run = s.running[c.id];
    const firstText = longest(c.values);
    return `<article class="case" id="case-${c.id}"><div class="case-top"><div style="min-width:0"><h4>${esc(c.name)}</h4><p class="snip">${esc(firstText)}</p></div>
      <div class="row">${run ? "" : chipFor(m, res)}<button class="btn quiet" data-toggle="${c.id}" aria-expanded="${!!open}">${open ? "Hide" : "Details"}</button><button class="btn" data-run="${c.id}" ${run ? "disabled" : ""}>${res ? "Run again" : "Run"}</button></div></div>
      ${open ? `<div class="case-body">${caseInputs(m, c)}${run ? `<p class="wait"><span class="spin"></span>Asking Jev</p>` : resultHTML(m, res) || `<p class="fine">Not run yet.</p>`}</div>` : ""}</article>`;
  }
  function updateCase(m, c) {
    const el = $("#case-" + c.id); if (!el) return;
    const tmp = document.createElement("div"); tmp.innerHTML = caseHTML(m, c); el.replaceWith(tmp.firstElementChild);
    renderExamplesHandlers(m, c);
  }
  function renderExamplesHandlers(m, c) {
    const s = S(m), el = $("#case-" + c.id);
    el.querySelector("[data-toggle]").onclick = () => { s.open[c.id] = !s.open[c.id]; updateCase(m, c); };
    el.querySelector("[data-run]").onclick = async () => {
      if (!status.hasKey && !(m.precheck && m.precheck(full(m, c.values)))) return openKey();
      s.running[c.id] = true; s.open[c.id] = true; updateCase(m, c);
      s.results[c.id] = await runOne(m, c.values); s.running[c.id] = false; save(m);
      updateCase(m, c); const st = $("#exstats"); if (st) st.innerHTML = statsHTML(m, m.cases.map((x) => s.results[x.id])); renderCalc(m);
    };
  }

  /* own case */
  function renderOwn(m) {
    const s = S(m), body = $("#tabbody"), v = full(m, s.ownValues || {});
    const field = (f) => {
      const id = "own-" + f.key, val = v[f.key];
      if (f.type === "textarea") return `<div class="field"><label for="${id}">${esc(f.label)}</label><textarea id="${id}" rows="${f.rows || 3}" class="${f.mono ? "mono" : ""}">${esc(val)}</textarea></div>`;
      if (f.type === "select") return `<div class="field"><label for="${id}">${esc(f.label)}</label><select id="${id}">${f.options.map((o) => `<option ${o === String(val) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>`;
      return `<div class="field"><label for="${id}">${esc(f.label)}</label><input id="${id}" type="${f.type === "number" ? "number" : "text"}" step="any" value="${esc(val)}"></div>`;
    };
    const small = m.fields.filter((f) => f.type !== "textarea"), big = m.fields.filter((f) => f.type === "textarea");
    body.innerHTML = `<div class="panel form"><div class="row" style="justify-content:space-between"><div><h3>Describe a real situation from your business</h3><p class="fine">Change any field, including the policy or ideal-customer text. Jev reads exactly what you write.</p></div>
      <select id="own-from" aria-label="Start from an example" style="width:auto"><option value="">Start from an example…</option>${m.cases.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
      ${small.length ? `<div class="two">${small.map(field).join("")}</div>` : ""}${big.map(field).join("")}
      <div class="row"><button class="btn primary" id="own-run">Ask Jev</button><button class="btn quiet" id="own-reset">Reset fields</button></div></div>
      <div class="panel" id="own-res" style="margin-top:14px;display:grid;gap:18px">${s.own ? resultHTML(m, s.own) : `<p class="fine">Your result appears here.</p>`}</div>`;
    $("#own-from").onchange = (e) => { const c = m.cases.find((x) => x.id === e.target.value); if (c) { s.ownValues = { ...c.values }; save(m); renderOwn(m); } };
    $("#own-reset").onclick = () => { s.ownValues = null; save(m); renderOwn(m); };
    $("#own-run").onclick = async () => {
      const vals = {}; m.fields.forEach((f) => (vals[f.key] = $("#own-" + f.key).value)); s.ownValues = vals;
      if (!status.hasKey && !(m.precheck && m.precheck(full(m, vals)))) return openKey();
      const b = $("#own-run"); b.disabled = true; b.textContent = "Asking Jev"; $("#own-res").innerHTML = `<p class="wait"><span class="spin"></span>Asking Jev</p>`;
      s.own = await runOne(m, vals); save(m);
      b.disabled = false; b.textContent = "Ask Jev"; $("#own-res").innerHTML = resultHTML(m, s.own);
    };
  }

  /* csv */
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
  }
  const csvCell = (v) => { const s = String(v == null ? "" : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function download(name, text) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function renderCsv(m) {
    const s = S(m), body = $("#tabbody"), c = s.csv;
    const keys = m.fields.map((f) => f.key);
    body.innerHTML = `<div class="panel form"><div><h3>Run your own records</h3><p class="fine">One row per ticket, invoice, lead or claim. Columns: <code>${keys.join(", ")}</code>. Missing columns use the module's default text, such as the policy. Header names can also be the field labels.</p></div>
      <div class="drop" id="drop"><b>Drop a CSV file here</b><span class="fine">or</span><label class="btn" for="csvfile">Choose file</label><input id="csvfile" type="file" accept=".csv,text/csv" hidden></div>
      <div class="row"><button class="btn quiet" id="tpl">Download a template with the example cases</button></div>
      <div id="csvinfo"></div></div><div id="csvres" style="margin-top:14px"></div>`;
    $("#tpl").onclick = () => download(m.id + "-template.csv", [keys.join(",")].concat(m.cases.map((cs) => keys.map((k) => csvCell(cs.values[k] != null ? cs.values[k] : "")).join(","))).join("\n"));
    const load = (file) => {
      const r = new FileReader();
      r.onload = () => {
        const rows = parseCSV(String(r.result));
        if (rows.length < 2) { $("#csvinfo").innerHTML = `<p class="err">The file needs a header row and at least one data row.</p>`; return; }
        const head = rows[0].map((h) => h.trim().toLowerCase());
        const map = {}; m.fields.forEach((f) => { const i = head.findIndex((h) => h === f.key.toLowerCase() || h === f.label.toLowerCase()); if (i >= 0) map[f.key] = i; });
        if (!Object.keys(map).length) { $("#csvinfo").innerHTML = `<p class="err">No columns match this module. Use the template to see the expected column names.</p>`; return; }
        const data = rows.slice(1).slice(0, 500).map((row) => { const v = {}; Object.entries(map).forEach(([k, i]) => { if (row[i] != null && row[i] !== "") v[k] = row[i]; }); return v; });
        s.csv = { name: file.name, header: rows[0], rows: rows.slice(1, 501), data, results: [], matched: Object.keys(map) };
        renderCsv(m);
      };
      r.readAsText(file);
    };
    $("#csvfile").onchange = (e) => e.target.files[0] && load(e.target.files[0]);
    const drop = $("#drop");
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) load(f); };
    if (!c) return;
    const missing = keys.filter((k) => !c.matched.includes(k));
    $("#csvinfo").innerHTML = `<p><b>${esc(c.name)}</b>: ${c.data.length} rows. Matched columns: ${c.matched.map(esc).join(", ")}.${missing.length ? " Using defaults for: " + missing.map(esc).join(", ") + "." : ""}</p>
      <div class="row"><button class="btn primary" id="csvrun" ${c.running ? "disabled" : ""}>${c.running ? "Running" : "Run " + c.data.length + " rows on Jev"}</button>${c.results.length ? `<button class="btn" id="csvdl">Download results</button>` : ""}</div>
      ${c.running ? `<div class="progress" style="margin-top:12px"><i style="width:${(c.done / c.data.length) * 100}%"></i></div><p class="fine">${c.done} of ${c.data.length} done</p>` : ""}`;
    $("#csvrun").onclick = async () => {
      if (!status.hasKey) return openKey();
      c.running = true; c.done = 0; c.results = []; renderCsv(m);
      await pool(c.data, cfg.parallel, async (v, i) => { c.results[i] = await runOne(m, v); c.done++; const bar = $("#csvinfo .progress i"); if (bar) bar.style.width = (c.done / c.data.length) * 100 + "%"; const p = $("#csvinfo .progress + .fine"); if (p) p.textContent = c.done + " of " + c.data.length + " done"; });
      c.running = false; renderCsv(m); renderCalc(m); toast("Finished " + c.data.length + " rows");
    };
    const dl = $("#csvdl");
    if (dl) dl.onclick = () => {
      const qk = Object.keys(m.questions);
      const head = c.header.concat(["outcome", "action", "automated"], qk, ["jev_cost_usd", "latency_ms", "error"]);
      const lines = [head.map(csvCell).join(",")];
      c.rows.forEach((row, i) => {
        const r = c.results[i], d = decisionOf(m, r);
        const qv = qk.map((k) => { if (!r || !r.ok || r.pre) return ""; const a = r.answers[k]; return typeof a === "number" ? f2(a) : a.choice != null ? a.choice + " (" + f2(a.confidence) + ")" : f2(a.score); });
        lines.push(row.concat([d ? d.label : "", d ? d.action : "", d ? (d.auto ? "yes" : "no") : ""], qv, [r && r.cost != null ? r.cost : "", r && r.latency || "", r && !r.ok ? r.error : ""]).map(csvCell).join(","));
      });
      download(m.id + "-jev-results.csv", lines.join("\n"));
    };
    if (c.results.length) {
      const qk = Object.keys(m.questions).slice(0, 3);
      $("#csvres").innerHTML = `<div class="runbar">${statsHTML(m, c.results)}</div><div class="tbl"><table><thead><tr><th class="num">Row</th><th>Input</th><th>Decision</th>${qk.map((k) => `<th>${esc(m.questions[k].label)}</th>`).join("")}<th class="num">Cost</th></tr></thead><tbody>
        ${c.data.map((v, i) => { const r = c.results[i]; if (!r) return ""; const txt = longest(v);
          const cells = qk.map((k) => { if (!r.ok || r.pre) return "<td></td>"; const a = r.answers[k]; return `<td class="${a && a.choice != null ? "" : "num"}">${typeof a === "number" ? f2(a) : a.choice != null ? esc(a.choice) : a.score.toFixed(2)}</td>`; }).join("");
          return `<tr><td class="num">${i + 1}</td><td style="max-width:320px">${esc(String(txt).slice(0, 140))}</td><td>${r.ok ? chipFor(m, r) : `<span class="err">${esc(r.error)}</span>`}</td>${cells}<td class="num">${tinyMoney(r.cost)}</td></tr>`; }).join("")}
        </tbody></table></div>`;
    }
  }

  /* rules + value */
  function renderRules(m) {
    const s = S(m), el = $("#rules");
    el.innerHTML = `<h3>Your decision rules</h3><p class="fine">Move a threshold and every result on this page is re-decided instantly from Jev's saved answers, with no new API calls.</p>
      <div style="margin-top:8px">${m.thresholds.map((t) => `<div class="th"><div class="th-h"><label for="th-${t.key}">${esc(t.label)}</label><output id="tho-${t.key}">${t.money ? money(s.th[t.key], 0) : (t.step || 0.01) < 0.1 ? f2(s.th[t.key]) : Number(s.th[t.key]).toFixed(1)}</output></div>
        <input type="range" id="th-${t.key}" data-th="${t.key}" min="${t.min}" max="${t.max}" step="${t.step || 0.01}" value="${s.th[t.key]}"></div>`).join("")}</div>
      <button class="btn quiet" id="threset" style="margin-top:6px">Restore defaults</button>`;
    el.querySelectorAll("[data-th]").forEach((inp) => (inp.oninput = () => {
      const t = m.thresholds.find((x) => x.key === inp.dataset.th); s.th[t.key] = Number(inp.value);
      $("#tho-" + t.key).textContent = t.money ? money(s.th[t.key], 0) : (t.step || 0.01) < 0.1 ? f2(s.th[t.key]) : Number(s.th[t.key]).toFixed(1);
      save(m); redecide(m);
    }));
    $("#threset").onclick = () => { m.thresholds.forEach((t) => (s.th[t.key] = t.def)); save(m); renderRules(m); redecide(m); };
  }
  let redecideT;
  function redecide(m) { clearTimeout(redecideT); redecideT = setTimeout(() => { const s = S(m); if (s.tab === "examples") { m.cases.forEach((c) => updateCase(m, c)); const st = $("#exstats"); if (st) st.innerHTML = statsHTML(m, m.cases.map((x) => s.results[x.id])); } else if (s.tab === "own") { const o = $("#own-res"); if (o && s.own) o.innerHTML = resultHTML(m, s.own); } else renderCsv(m); renderCalc(m); }, 60); }

  function renderCalc(m) {
    const s = S(m), el = $("#calc"); if (!el) return;
    const all = m.cases.map((c) => s.results[c.id]).concat(s.csv && s.csv.results ? s.csv.results : []).filter((r) => r && r.ok);
    const k = s.calc;
    const inputs = `<div class="calc">
      <div class="in"><label for="cv">${esc(m.value.unit[0].toUpperCase() + m.value.unit.slice(1))} per month</label><input id="cv" type="number" min="0" value="${k.volume}"></div>
      <div class="in"><label for="cm">Minutes a person spends on each</label><input id="cm" type="number" min="0" step="0.25" value="${k.minutes}"></div>
      <div class="in"><label for="cr">Staff cost per hour (USD)</label><input id="cr" type="number" min="0" value="${k.rate}"></div></div>`;
    let out;
    if (!all.length) out = `<div class="empty" style="margin-top:12px">Run the example cases or your CSV. The estimate uses the share Jev actually handled automatically.</div>`;
    else {
      const share = all.filter((r) => decisionOf(m, r).auto).length / all.length;
      const jevRuns = all.filter((r) => !r.pre), avg = jevRuns.length ? jevRuns.reduce((a, r) => a + (r.cost || 0), 0) / jevRuns.length : 0;
      const hours = (k.volume * share * k.minutes) / 60, saved = hours * k.rate, jev = avg * k.volume * (jevRuns.length / all.length);
      out = `<div class="out"><div><span>Handled automatically</span><b>${Math.round(share * 100)}%</b></div><div><span>Staff hours freed</span><b>${Math.round(hours).toLocaleString()}</b></div><div><span>Jev cost per month</span><b>${money(jev)}</b></div>
        <div class="big"><span>Net value per month</span><b>${money(saved - jev, 0)}</b></div></div><p class="fine">Based on ${all.length} live decisions you ran. Edit the three inputs to match your business.</p>`;
    }
    el.innerHTML = `<h3>What it's worth</h3>${inputs}${out}`;
    ["cv", "cm", "cr"].forEach((id, i) => ($("#" + id).onchange = (e) => { s.calc[["volume", "minutes", "rate"][i]] = Number(e.target.value) || 0; save(m); renderCalc(m); }));
  }

  /* ---------------- router ---------------- */
  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const mm = h.match(/^m\/([\w-]+)/);
    const m = mm && MODULES.find((x) => x.id === mm[1]);
    if (h === "settings") settingsView(); else if (m) moduleView(m); else home();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  $("#conn").onclick = () => (location.hash = "#/settings");
  probeRelay().then(refreshStatus).then(route);
})();

