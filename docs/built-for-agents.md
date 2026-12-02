# Built for agents

What kickoff gives the agents working in a generated project, and how it keeps them on the rails without burning their context.

## A handbook agents read first

Every project comes with `docs/handbook/`: one page per part of the work, and an example for every rule.

- `non-negotiables.md` puts every "always" and "never" on one page, each linked to the section that explains it.
- `llms.md` tells an agent which page to read before it touches a file or starts a task. Its routing table and the non-negotiables load at the start of every agent session.
- There's also a glossary, a decisions page for "which pattern fits here?", and playbooks for new components, API routes, hooks, and factories.

Already have a codebase? [`kickoff handbook`](kickoff-handbook.md) has your agent of choice (Claude Code, Cursor, Codex, Gemini, or anything else that takes a prompt) study the code and write the same handbook for it, with examples from your own files.

Made your site with an older kickoff? [`kickoff migrate`](kickoff-migrate.md) brings it up to date and merges kickoff's changes with yours.

## Rules that enforce themselves

A rule that's only written down is a suggestion. Most of the handbook's rules that a pattern can match live in Biome. Its own rules cover `src/` imports, barrel files, enums, `&&` renders, `any`, accessible markup, TanStack Query, floating promises, and tests left on `.only` or `.skip`. One GritQL plugin per rule in `tools/biome/plugins/` covers the rest: arrow functions, no `React.FC`, the object form of `classNames`, no `margin-top`, nested `@media`, factories and test mocks where the handbook puts them, `useQuery` only in hook files, and `userEvent.setup()` over `fireEvent`. They're errors, so they run in the editor, in `pnpm lint`, and in CI, for people and agents alike. Each plugin ships with cases it must flag and allow (`pnpm test:biome-plugins`), and each message links to the section that states its rule.

Cursor or Claude Code hooks cover the rest, on every edit:

- Biome runs on the file before and after the edit, and the agent hears about any rule the edit broke right away. An older file that already breaks one can still be edited.
- Biome formats the file after each edit, and again at the end for anything a shell command changed, so an agent's work never fails CI on formatting.
- Edits are blocked when they add code comments or a component folder that didn't come from `pnpm scaffold`.
- So are destructive git commands, force pushes to protected branches, and hand edits to generated CMS types.
- After each edit, the agent hears which handbook page the change touches.
- Before the agent finishes, a drift check flags code that changed without a handbook update, links that no longer resolve, and docs that mention `pnpm` scripts that don't exist. Hands-off pipeline projects add a quality gate that keeps Claude working until typecheck, lint, tests, and knip all pass.

## A review command for everything else

`/handbook-review` reviews a branch the way a teammate who knows the handbook would. It routes each changed file to its pages, runs the linters without fixing anything, checks every added line against the non-negotiables, and reports each finding with a link to the rule and a suggested fix. Code written outside an agent session never met the hooks, so this is where it gets the same treatment, along with everything a pattern can't catch. Reply **go** and the agent makes the fixes.

## Read-only reviewers

Every project gets a `styling-reviewer` subagent, and CMS projects also get a `contentful-reviewer`, `prismic-reviewer`, or `sanity-reviewer`. They live in `.claude/agents/` or `.cursor/agents/`. Each one reads its handbook page, checks the changed files against a fixed list, and hands back a verdict with one line per finding. Everything it read along the way stays out of the main agent's context. Reviewers can look but not touch: they can't edit files or start other agents. `/handbook-review` runs them in parallel, and the agent runs the matching one before it calls a job done.

## A brand file for copy

`BRAND.md` covers what the site says and how it sounds: who it's for, its voice, the words to use and avoid, and the facts copy is allowed to repeat. It starts as a template with writing rules that apply from day one, like specifics over adjectives, no "seamless" or "unlock", and no invented facts. Until someone fills it in, agents start new copy with `[Placeholder]`, so nothing half-baked ships by accident. To fill it in, ask your agent to run the `brand-setup` skill. It asks a few questions at a time and writes your answers down in your words, not its own.

## A design file

`DESIGN.md` covers how the site looks: what each token in `src/styles/variables.css` is for, the type scale, layout, and recipes for buttons, links, and cards. The values stay in `variables.css`, so the two files can't disagree. A few rules apply from day one: AA contrast, visible focus states, and respect for `prefers-reduced-motion`.

Setup asks for a link to your design file, or a sentence about the look if you don't have one, and writes it into `DESIGN.md`. kickoff only records the link; it never opens it. The `design-setup` skill fills in the rest from that source, screenshots, an existing site, or a few questions. The styling reviewer and `create-component` both read `DESIGN.md` before they start.

## A skill for new components

Ask for a new component or section and the agent loads `create-component`, a skill in `.claude/skills/` or `.cursor/skills/`. Before writing a line, it checks whether something you already have covers the request, then decides whether to reuse it, extend it, or build a new one. If it builds, it scaffolds the component, writes the page object and spec, and wires up CMS content (in Prismic projects, that's a slice made with the Prismic CLI). It runs the reviewers before it reports back. Like the reviewers, it costs nothing until it's used.

## Built to keep agent context small

Every token an agent spends reading instructions is one it can't spend on your code, so kickoff keeps the reading list short:

- The handbook is split by topic, and every page stays under about 1,500 tokens. `llms.md` sends an agent to the page that matches the file it's touching, so a CSS change reads the CSS page and nothing else.
- The non-negotiables load at the start of every session, so no agent can skip them. Together with `AGENTS.md` and the routing table, that's under about 2,750 tokens. The Next.js docs index weighs about 2,400 tokens on its own, so it lives in `docs/nextjs.md` and `AGENTS.md` just points to it.
- kickoff's tests fail if a page or the session-start context grows past its budget, so the numbers never creep up unnoticed.
- The handbook reminder fires once per file per session, and the quality gate reports only the checks that failed, trimmed to their errors.
- Projects recommend [rtk](https://www.rtk-ai.app/), which condenses test, build, lint, and git output before an agent reads it. The quality gate uses it automatically if it's installed.
