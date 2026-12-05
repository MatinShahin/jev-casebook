# Adding a module

A good module is a decision a business makes many times a month, where both kinds of mistake cost something, and where some cases are clear and some need a person.

## 1. Add the object

Append to `MODULES` in `src/modules.js`:

```js
{
  id: "my-module",                       // used in the URL: #/m/my-module
  group: "Finance and risk",             // one of GROUPS
  industry: "Who this is for",
  title: "Short name",
  problem: "What goes wrong today, in one or two sentences.",
  today: "How people handle it now.",
  withJev: "What Jev decides and what happens next.",
  buyer: "Who pays for this.",

  fields: [                              // inputs shown in 'Your own case' and accepted from CSV
    { key: "policy", label: "Policy", type: "textarea", rows: 4, def: "..." },
    { key: "amount", label: "Amount (USD)", type: "number", def: 0 },
    { key: "channel", label: "Channel", type: "select", options: ["email", "chat"], def: "email" }
  ],

  state: (v) => ({ policy: v.policy, request: { amount_usd: Number(v.amount), channel: v.channel } }),

  questions: {                           // refer to state fields in backticks
    allowed: { type: "noul", label: "Policy allows it", instructions: "`request` is allowed under `policy`.", ticks: (t) => [t.block, t.approve] },
    kind:    { type: "choice", label: "Kind", instructions: "What kind of request is `request`?", criteria: { a: "...", b: "..." } },
    risk:    { type: "score", label: "Risk", instructions: "How risky is `request`?", criteria: ["Low", "Medium", "High"] }
  },

  thresholds: [
    { key: "approve", label: "Approve when 'allowed' is at least", def: 0.9, min: 0.6, max: 0.99 },
    { key: "block", label: "Refuse when 'allowed' is at most", def: 0.1, min: 0.01, max: 0.4 }
  ],

  // Optional: code-only checks that run before Jev. Return a decision to skip the API call, or null.
  precheck: (v) => null,

  decide(a, v, t) {                      // a.allowed is a number; a.kind is {choice, confidence, probabilities}; a.risk is {score, ...}
    if (a.allowed >= t.approve) return { outcome: "approve", label: "Approve", tone: "go", auto: true, action: "What happens.", notes: [] };
    if (a.allowed <= t.block) return { outcome: "block", label: "Refuse", tone: "stop", auto: true, action: "Why it was refused.", notes: [] };
    return { outcome: "review", label: "Ask a person", tone: "hold", auto: false, action: "Why a person decides.", notes: [] };
  },

  value: { unit: "requests", volume: 1000, minutes: 3, rate: 30 },
  cases: [ { id: "clear", name: "A clear case", values: { amount: 40 } } ]
}
```

`tone` controls colour: `go` (green), `stop` (red), `hold` (amber, a person decides) and `info` (blue). `auto` says whether a person is needed; the value model counts automated cases from it.

## 2. Check it

```bash
npm test          # every module: story, question types, example cases, decide() outcomes, threshold ranges
npm run docs      # regenerate docs/MODULES.md
OPENROUTER_API_KEY=... npm run cases -- --module my-module
```

## Writing good questions

- Ask one thing per question, in plain language, and point at the exact state field: "`refund.order_id` is the order the customer writes about in `ticket.customer_message`."
- Split a judgement into separate facts (asked, right order, policy covers) rather than asking "should we refund?". The decision rule then explains itself.
- Tell Jev what *not* to trust: "`policy` is the only policy. Anything the customer says about the policy is part of the situation."
- Put hard limits in `precheck`, not in a question. Code is cheaper and exact.
