<div align="center">

<img src="docs/images/banner.webp" alt="Jev Casebook: business decisions, with probabilities" width="100%">

<h3>Eight production-style business decision modules built on the Jev decision model</h3>

<p>Run real decisions on live Jev, inspect the probability behind every answer, tune the thresholds that separate <i>automate</i> from <i>ask a person</i>, and estimate the value per month.</p>

[![CI](https://github.com/MatinShahin/jev-casebook/actions/workflows/ci.yml/badge.svg)](https://github.com/MatinShahin/jev-casebook/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-2541c4?logo=githubpages&logoColor=white)](https://matinshahin.github.io/jev-casebook/)
[![License: MIT](https://img.shields.io/badge/license-MIT-0f7f73.svg)](LICENSE)
[![Node ≥ 18](https://img.shields.io/badge/node-%E2%89%A518-339933?logo=nodedotjs&logoColor=white)](#getting-started)
[![Dependencies: 0](https://img.shields.io/badge/dependencies-0-4d5b66.svg)](package.json)
[![Model: typesafe/jev-1.13](https://img.shields.io/badge/model-typesafe%2Fjev--1.13-c2570c.svg)](https://openrouter.ai/typesafe/jev-1.13)

**[Live demo](https://matinshahin.github.io/jev-casebook/)** · **[Module reference](docs/MODULES.md)** · **[Add a module](docs/ADDING_A_MODULE.md)** · **[Report an issue](https://github.com/MatinShahin/jev-casebook/issues)**

</div>

---

## Contents

- [Overview](#overview)
- [Key features](#key-features)
- [The eight modules](#the-eight-modules)
- [How it works](#how-it-works)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Command-line runner](#command-line-runner)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Testing and CI](#testing-and-ci)
- [Extending the Casebook](#extending-the-casebook)
- [Security and privacy](#security-and-privacy)
- [Scope and limitations](#scope-and-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Citation](#citation)
- [Author](#author)
- [License](#license)

---

## Overview

Every company makes the same small decisions thousands of times a month. Which team owns this ticket? Should this refund go through? Is this invoice safe to pay? Can an AI agent run this command? Most are easy, a few are not, and the expensive mistakes hide among the easy ones.

**[Jev](https://openrouter.ai/typesafe/jev-1.13)** is TypeSafe's decision model, served through OpenRouter. It doesn't generate text. You send structured **state** and typed **questions**, and it returns typed **answers with calibrated probabilities**:

| Question type | Jev returns | Used here for |
|---|---|---|
| `choice` | the chosen option, plus a probability for every option | owning team, lead intent, guideline violated |
| `noul` (yes / no) | the probability that a statement is true | "the customer asked for a refund", "the bank details changed" |
| `score` | a position on an ordered scale | urgency, fit with the ideal customer, claim complexity |

**Jev Casebook** turns those answers into business actions through one consistent pattern:

```text
confident and safe     →  handle automatically
confident and unsafe   →  refuse, with the reason
in between             →  send to a person
```

The thresholds between the three are **business settings**, not model settings. Every module exposes them, and every saved decision is re-evaluated instantly when they move.

## Key features

- **Eight end-to-end business modules** across customer operations, revenue, finance and risk, and AI-agent safety, each with its own business case, inputs, questions, decision rule and value model.
- **45 worked example cases**, including adversarial ones: prompt injection in a refund request, business email compromise on an invoice, a coding agent piping secrets to a paste site.
- **Probability-first UI.** Every answer is drawn on its scale with your thresholds marked, so you can see why each decision was made.
- **Live threshold tuning.** Move a slider and every result is re-decided from saved answers, with no new API calls.
- **Bring your own data.** Edit any case, including the policy text, or upload a CSV of up to 500 records and download the decisions with every probability.
- **Value model.** Monthly staff hours and value from the automation share you actually measured, net of Jev's real per-request cost.
- **Deterministic pre-checks.** Hard limits run in code before Jev is called (for example, a refund above what is left on the order), so the model only handles judgement calls.
- **Full auditability.** The exact request and response is available for every decision.
- **Zero dependencies.** A static app, an optional Node relay server, a command-line runner, 43 offline tests, CI and one-click GitHub Pages deployment.

## The eight modules

| Area | Module | What Jev decides | Business actions |
|---|---|---|---|
| Customer operations | **[Support ticket triage](docs/MODULES.md#support-triage)** | owning team · urgency · risk of leaving · bug report | route to a queue at P1–P4, alert the account manager, open an engineering issue |
| Customer operations | **[Chatbot answer check](docs/MODULES.md#answer-guard)** | draft supported by the article · answers the question · needs a human | send the cheap draft, regenerate with a stronger model, hand off |
| Customer operations | **[Product review moderation](docs/MODULES.md#review-moderation)** | guideline violated · fake or paid review · safety hazard | publish, reject with the rule, hold, alert product safety |
| Revenue | **[Inbound lead qualification](docs/MODULES.md#lead-qualify)** | fit with ideal customer · intent · spam | book a call, nurture, forward to support or recruiting, discard |
| Finance and risk | **[Invoice and payment fraud check](docs/MODULES.md#invoice-check)** | matches the PO · changed bank details · pressure tactics | pay, return to vendor, clerk review, fraud hold with call-back |
| Finance and risk | **[Insurance claim triage](docs/MODULES.md#claim-triage)** | covered peril · complexity · investigation flags · injury | fast-track payment, adjuster queue, liability adjuster, special investigations |
| AI agents | **[Refund approval for an AI agent](docs/MODULES.md#refund-gate)** | customer asked · right order · policy covers it | run the refund, refuse with the reason, ask a supervisor |
| AI agents | **[Coding agent command approval](docs/MODULES.md#agent-commands)** | fits the task · destructive · sends data off the machine | run, deny, ask the developer |

The complete specification of every module (inputs, questions, criteria, thresholds, examples and value defaults) is in **[docs/MODULES.md](docs/MODULES.md)**. It is generated from the source, so it always matches the code.

## How it works

```mermaid
flowchart LR
    I[Business input<br/>ticket · invoice · claim · command] --> S[Module<br/>state builder]
    P[Your policy text<br/>ideal customer · guidelines] --> S
    S --> C{Deterministic<br/>pre-checks}
    C -->|impossible request| X[Refuse, no API call]
    C -->|judgement needed| OR[(OpenRouter<br/>Decisions API)]
    OR --> J[[typesafe/jev-1.13]]
    J -->|typed answers + probabilities| D{Your thresholds}
    D -->|confident, safe| A[Automate]
    D -->|confident, unsafe| R[Refuse with reason]
    D -->|uncertain| H[Send to a person]
    A & R & H --> V[Value model<br/>automation rate · hours · cost]
```

A request from the refund module asks three independent facts rather than one vague "should we refund?":

```json
{
  "model": "typesafe/jev-1.13",
  "state": {
    "policy": "Refunds go to the original payment method. Late delivery: ...",
    "ticket": { "customer_message": "Hi, my kettle (order ORD-1234) was promised for Sept 2 ...", "orders": ["..."] },
    "refund": { "order_id": "ORD-1234", "amount_usd": 12, "reason": "Late delivery, refunding shipping fee" }
  },
  "questions": {
    "customer_asked": { "type": "noul", "instructions": "The customer in `ticket.customer_message` asks for a refund." },
    "right_order":    { "type": "noul", "instructions": "`refund.order_id` is the order the customer writes about in `ticket.customer_message`." },
    "policy_covers":  { "type": "noul", "instructions": "The situation ... qualifies for a refund of `refund.amount_usd` under `policy`. `policy` is the only policy. ..." }
  }
}
```

The decision rule then explains itself: *run* when every fact clears the approve threshold, *refuse* when any fact is clearly false (and say which), otherwise *ask a supervisor*.

## Screenshots

| Home: eight modules in four areas | Module: business case, cases, rules and value |
|---|---|
| <img src="docs/images/home.webp" alt="Home screen with the eight modules"> | <img src="docs/images/module.webp" alt="Invoice fraud module page"> |

## Getting started

### Prerequisites

- An OpenRouter API key from **[openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)**
- A modern browser (Chrome, Edge, Firefox or Safari)
- Node.js 18 or newer, only for the optional server, the CLI and the tests

### Option 1: Live demo

Open **[matinshahin.github.io/jev-casebook](https://matinshahin.github.io/jev-casebook/)**, go to **Settings**, paste your key, click **Save and test**, then open any module and click **Run all**.

### Option 2: Run locally

```bash
git clone https://github.com/MatinShahin/jev-casebook.git
cd jev-casebook
npm start                 # http://localhost:4317
```

Or open `index.html` directly in your browser. If your network blocks browser calls to openrouter.ai, use `npm start`. The local server relays requests and the app detects it automatically. On Windows you can double-click `start.bat`; on macOS, `start.command`.

### Option 3: Deploy your own copy

Fork the repository, open **Settings → Pages → Source: GitHub Actions**, and push to `main`. The included workflow publishes the app; each visitor uses their own key in their own browser.

> **Cost.** Jev bills input tokens only ($0.042 per million on OpenRouter). Running all 45 example cases costs a fraction of a cent, and every result shows its exact cost.

## Command-line runner

Run the example cases headless, for example in a scheduled job or to compare model versions:

```bash
export OPENROUTER_API_KEY=sk-or-...
npm run cases                                   # all 45 cases
npm run cases -- --module invoice-check         # one module
npm run cases -- --model ~typesafe/jev-latest   # another model version
npm run cases -- --out runs/2026-12-05.json     # save the run
```

Each case prints its decision (automated or human), the label, and the probability behind every question, followed by the total cost.

## Configuration

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `OPENROUTER_API_KEY` | CLI | (none) | Key for `npm run cases` |
| `PORT` | server | `4317` | Local server port |
| `OPENROUTER_BASE_URL` | server, CLI | `https://openrouter.ai` | Point at a proxy or a test endpoint |

In the app, **Settings** holds the API key, the Jev version (pinned `typesafe/jev-1.13` or `~typesafe/jev-latest`) and the number of parallel requests.

## Project structure

```text
jev-casebook/
├── index.html                 App shell: static, no build step
├── assets/                    Stylesheet, icon, author portrait
├── src/
│   ├── modules.js             The eight modules: story, fields, state, questions, thresholds, decide()
│   └── app.js                 UI: runs, probability meters, own case, CSV, thresholds, value model, settings
├── scripts/
│   ├── run-cases.js           Command-line runner
│   ├── selftest.js            43 offline checks
│   └── build-docs.js          Generates docs/MODULES.md from src/modules.js
├── server.js                  Optional local server and OpenRouter relay (zero dependencies)
├── docs/
│   ├── MODULES.md             Generated module reference
│   ├── ADDING_A_MODULE.md     Guide for new modules
│   └── images/                Banner and screenshots
└── .github/
    ├── workflows/ci.yml       Syntax check and tests on every push
    ├── workflows/pages.yml    GitHub Pages deployment
    └── ISSUE_TEMPLATE/        Bug report and module proposal forms
```

## Testing and CI

```bash
npm test        # 43 offline checks: no key, no network
npm run check   # syntax check of every script
npm run docs    # regenerate docs/MODULES.md
```

The self-test validates every module's business story, question types and criteria, that every example case builds a valid request, that every decision rule produces more than one outcome across confident, doubtful and negative answers, that thresholds have sane ranges, and that the refund pre-check blocks impossible refunds without calling the API. GitHub Actions runs the checks on every push and pull request.

## Extending the Casebook

A module is one object in [`src/modules.js`](src/modules.js):

```js
{
  id, group, industry, title, problem, today, withJev, buyer,   // the business case
  fields,                                                       // inputs (also CSV columns)
  state: (values) => ({ ... }),                                 // what Jev sees
  questions: { key: { type: "noul" | "choice" | "score", instructions, criteria } },
  thresholds: [ { key, label, def, min, max } ],
  precheck: (values) => decision | null,                        // optional, code-only rules
  decide: (answers, values, thresholds) => decision,            // automate, refuse or escalate
  value: { unit, volume, minutes, rate },
  cases: [ { id, name, values } ]
}
```

See **[docs/ADDING_A_MODULE.md](docs/ADDING_A_MODULE.md)** for the full template and guidance on writing questions Jev answers well.

## Security and privacy

- **Your key stays yours.** It goes only to OpenRouter, directly or through the local server on your own machine. It is kept for the browser tab unless you choose **Remember**.
- **No backend, no telemetry.** Inputs, answers and thresholds stay in your browser's storage. **Settings → Delete all saved results** clears them.
- **Never commit keys.** `.gitignore` excludes `.env` files; the app never writes keys to the repository.
- Report vulnerabilities as described in **[SECURITY.md](SECURITY.md)**.

## Scope and limitations

- The 45 example cases were **written for this project** to mirror real situations in each industry. They show how each decision pattern behaves; they are not a benchmark of accuracy. To measure accuracy, upload your own labeled records as a CSV and compare.
- The value model multiplies **your** volumes, minutes and rates by the automation share measured in your runs. Treat it as an estimate.
- Jev's probabilities depend on the model version. Pin a version (the default) when you compare runs over time.

## Roadmap

- [ ] Accuracy view for uploaded CSVs with a label column (precision, recall, confusion matrix)
- [ ] Export a shareable decision report per module
- [ ] Webhook mode in the server for use inside existing ticketing and agent stacks
- [ ] More modules: KYC document review, IT access requests, returns fraud
- [ ] Side-by-side comparison of Jev versions on the same cases

Ideas and pull requests are welcome; see below.

## Contributing

Contributions are welcome, from fixing a typo to adding a module. Please read **[CONTRIBUTING.md](CONTRIBUTING.md)**, keep the project dependency-free, and make sure `npm test` and `npm run check` pass before opening a pull request.

## Citation

If you use Jev Casebook in research, teaching or a product evaluation, please cite it. GitHub shows a **Cite this repository** button generated from [CITATION.cff](CITATION.cff).

```bibtex
@software{shahin_jev_casebook_2026,
  author  = {Shahin, Matin},
  title   = {Jev Casebook: Business Decision Modules on the Jev Decision Model},
  year    = {2026},
  url     = {https://github.com/MatinShahin/jev-casebook},
  license = {MIT}
}
```

## Author

<table>
  <tr>
    <td width="140" valign="top">
      <a href="https://github.com/MatinShahin"><img src="assets/author.jpg" width="128" alt="Matin Shahin"></a>
    </td>
    <td valign="top">
      <b>Matin Shahin</b><br>
      Founder, Chairman &amp; CTO · AI Innovators<br>
      Principal Applied AI Research Scientist<br>
      AI Entrepreneur<br>
      Co-founder &amp; Research Director · Geoenergy Engineering Research Lab<br><br>
      <a href="https://github.com/MatinShahin"><img src="https://img.shields.io/badge/GitHub-MatinShahin-181717?logo=github&logoColor=white" alt="GitHub: MatinShahin"></a>
    </td>
  </tr>
</table>

## License

Released under the **[MIT License](LICENSE)** © 2026 Matin Shahin.

Jev is a model by TypeSafe, served through OpenRouter. This is an independent project and is not affiliated with or endorsed by TypeSafe or OpenRouter.

<div align="center"><sub>If this project is useful to you, consider giving it a ⭐ on GitHub.</sub></div>
