# Contributing to Jev Casebook

Thank you for helping. This guide keeps contributions easy to review.

## Ground rules

- **No dependencies.** The app is static HTML, CSS and JavaScript; the server and scripts use only Node's standard library.
- **No keys in code, issues or screenshots.**
- **Plain, specific copy.** Write for the business reader: name things by what they do, use active voice, and avoid hype.

## Development setup

```bash
git clone https://github.com/MatinShahin/jev-casebook.git
cd jev-casebook
npm start      # http://localhost:4317
npm test       # offline checks
```

## Making a change

1. Fork the repository and create a branch: `git checkout -b feature/short-name`.
2. Make your change. For a new module, follow [docs/ADDING_A_MODULE.md](docs/ADDING_A_MODULE.md).
3. Run `npm run check`, `npm test` and, if you touched `src/modules.js`, `npm run docs`.
4. If you have a key, run the affected cases: `OPENROUTER_API_KEY=... npm run cases -- --module <id>`.
5. Open a pull request that says what changed, why, and how you tested it. Add a screenshot for UI changes.

## What makes a good module

- A decision made many times a month, where both kinds of mistake have a cost.
- Questions that each ask one fact, point at a state field in backticks, and say what not to trust.
- Hard limits in `precheck`, not in a question.
- Example cases that include at least one clear yes, one clear no and one genuinely uncertain case.

## Commit messages

Use the imperative mood and keep the first line under 72 characters, for example `Add KYC document review module`.
