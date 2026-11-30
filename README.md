<div align="center">

<img src="public/logo.svg" alt="A sneaker kicking a pair of curly braces" width="360" />

<h1>kickoff</h1>

<p><strong>Start a Next.js project that people and AI agents can both build on.</strong></p>

<p>
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white" />
  <img alt="pnpm 12" src="https://img.shields.io/badge/pnpm-12-f69220?logo=pnpm&logoColor=white" />
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" />
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white" />
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue" /></a>
</p>

<p>
  <a href="#built-for-agents">Built for agents</a> ·
  <a href="#built-to-keep-agent-context-small">Token-lean</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-you-get">What you get</a> ·
  <a href="#the-hands-off-claude-pipeline">Claude pipeline</a> ·
  <a href="#generating-just-a-handbook">Handbook only</a> ·
  <a href="#developing-kickoff">Contributing</a>
</p>

</div>

kickoff is a command-line tool that sets up a complete Next.js and TypeScript project, ready for your team, your AI agents, or both.

The app is only half of it. kickoff also writes down how the project is built, stops agents from breaking those rules, and checks every branch against them before it turns into a PR. Your agent picks up the team's conventions on its first day, and you never paste them into a prompt again.

## Built for agents

### A handbook agents read first

Every project comes with `docs/handbook/`: one page per part of the work, and an example for every rule.

- `non-negotiables.md` puts every "always" and "never" on one page, each linked to the section that explains it.
- `llms.md` tells an agent which page to read before it touches a file or starts a task. Its routing table and the non-negotiables load at the start of every agent session.
- There's also a glossary, a decisions page for "which pattern fits here?", and playbooks for new components, API routes, hooks, and factories.

Already have a codebase? [`kickoff handbook`](#generating-just-a-handbook) has your agent of choice (Claude Code, Cursor, Codex, Gemini, or anything else that takes a prompt) study the code and write the same handbook for it, with examples from your own files.

Made your site with an older kickoff? [`kickoff migrate`](#upgrading-a-kickoff-project) brings it up to date and hands anything you've customized to your agent to merge.

### Hooks that enforce the rules

A rule that's only written down is a suggestion. Cursor or Claude Code hooks run on every edit, so these ones stick:

- Edits are blocked when they add code comments, `margin-top`, top-level or custom `@media`, `index.ts` barrels, placeholder names, factories outside `src/tests/factories/`, or a component folder that didn't come from `pnpm scaffold`.
- So are destructive git commands, force pushes to protected branches, and hand edits to generated CMS types.
- After each edit, the agent hears which handbook page the change touches.
- Before the agent finishes, a drift check flags code that changed without a handbook update, links that no longer resolve, and docs that mention `pnpm` scripts that don't exist. Hands-off pipeline projects add a quality gate that keeps Claude working until typecheck, lint, tests, and knip all pass.

### A review command for everything else

`/handbook-review` reviews a branch the way a teammate who knows the handbook would. It routes each changed file to its pages, runs the linters without fixing anything, checks every added line against the non-negotiables, and reports each finding with a link to the rule and a suggested fix. Code written outside an agent session never met the hooks, so this is where it gets the same treatment. Reply **go** and the agent makes the fixes.

### Read-only reviewers

Every project gets a `styling-reviewer` subagent, and CMS projects also get a `contentful-reviewer`, `prismic-reviewer`, or `sanity-reviewer`. They live in `.claude/agents/` or `.cursor/agents/`. Each one reads its handbook page, checks the changed files against a fixed list, and hands back a verdict with one line per finding. Everything it read along the way stays out of the main agent's context. Reviewers can look but not touch: they can't edit files or start other agents. `/handbook-review` runs them in parallel, and the agent runs the matching one before it calls a job done.

### A brand file for copy

`BRAND.md` covers what the site says and how it sounds: who it's for, its voice, the words to use and avoid, and the facts copy is allowed to repeat. It starts as a template with writing rules that apply from day one, like specifics over adjectives, no "seamless" or "unlock", and no invented facts. Until someone fills it in, agents start new copy with `[Placeholder]`, so nothing half-baked ships by accident. To fill it in, ask your agent to run the `brand-setup` skill. It asks a few questions at a time and writes your answers down in your words, not its own.

### A design file

`DESIGN.md` covers how the site looks: what each token in `src/styles/variables.css` is for, the type scale, layout, and recipes for buttons, links, and cards. The values stay in `variables.css`, so the two files can't disagree. A few rules apply from day one: AA contrast, visible focus states, and respect for `prefers-reduced-motion`.

Setup asks for a link to your design file, or a sentence about the look if you don't have one, and writes it into `DESIGN.md`. kickoff only records the link; it never opens it. The `design-setup` skill fills in the rest from that source, screenshots, an existing site, or a few questions. The styling reviewer and `create-component` both read `DESIGN.md` before they start.

### A skill for new components

Ask for a new component or section and the agent loads `create-component`, a skill in `.claude/skills/` or `.cursor/skills/`. Before writing a line, it checks whether something you already have covers the request, then decides whether to reuse it, extend it, or build a new one. If it builds, it scaffolds the component, writes the page object and spec, and wires up CMS content (in Prismic projects, that's a slice made with the Prismic CLI). It runs the reviewers before it reports back. Like the reviewers, it costs nothing until it's used.

### Built to keep agent context small

Every token an agent spends reading instructions is one it can't spend on your code, so kickoff keeps the reading list short:

- The handbook is split by topic, and every page stays under about 1,500 tokens. `llms.md` sends an agent to the page that matches the file it's touching, so a CSS change reads the CSS page and nothing else.
- The non-negotiables load at the start of every session, so no agent can skip them. Together with `AGENTS.md` and the routing table, that's under about 2,750 tokens. The Next.js docs index weighs about 2,400 tokens on its own, so it lives in `docs/nextjs.md` and `AGENTS.md` just points to it.
- kickoff's tests fail if a page or the session-start context grows past its budget, so the numbers never creep up unnoticed.
- The handbook reminder fires once per file per session, and the quality gate reports only the checks that failed, trimmed to their errors.
- Projects recommend [rtk](https://www.rtk-ai.app/), which condenses test, build, lint, and git output before an agent reads it. The quality gate uses it automatically if it's installed.

## Quick start

From wherever you want the new project to live:

```sh
pnpm dlx @nthoftype/kickoff
```

Or install it once and run `kickoff` whenever you like:

```sh
pnpm add -g @nthoftype/kickoff
kickoff
```

You'll need Node 24 and pnpm 12. `npx @nthoftype/kickoff` works too.

To work on kickoff itself, clone it and link your build:

```sh
git clone https://github.com/wadehammes/kickoff.git
cd kickoff
pnpm install
pnpm build
npm link
```

## What you get

Every generated project includes:

| Area | What's included |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, strict TypeScript 7 |
| Styling | CSS Modules, PostCSS Preset Env, design tokens from your brand colors |
| UI | Base UI primitives, SVGs as components, React Query for client data |
| Quality | Biome (lint and format), Stylelint, Jest or Vitest with Testing Library, knip for dead code |
| SEO and security | A sitemap (`src/app/sitemap.ts`), robots, a web manifest, JSON-LD helpers, and security headers with a Content Security Policy |
| Deployment | Vercel, with a token-protected page for triggering a redeploy, or any other host that runs Next.js |
| CI | GitHub Actions with every action pinned to a commit, Dependabot, and PR labeling |
| Dependencies | pnpm 12, installing only package versions that have been out for at least 7 days |
| Agent tooling | The handbook, with its non-negotiables and routing pages. `AGENTS.md`, which Codex, Cursor, and most agents read, plus a one-line `CLAUDE.md` that imports it for Claude Code. Hooks for Cursor or Claude Code that block edits breaking the conventions. A `/handbook-review` command, read-only reviewers for styles and CMS code, and skills for components, brand, and design |
| Upgrades | `pnpm next:upgrade` and `pnpm next:agents-md`, which wrap the official Next.js codemods, and a `.kickoff.json` that lets [`kickoff migrate`](#upgrading-a-kickoff-project) bring the project up to later kickoff releases |

## Options

kickoff starts by asking what kind of project you're making (marketing site, careers or landing page, content site or blog, or web app) and for a sentence describing it. That sentence goes into `AGENTS.md`, the handbook, and the README, so agents know what they're building before they build it. The project type pre-selects the add-ons that usually fit, all in one checklist, and you can name any other npm packages you want.

| Option | What it adds |
| --- | --- |
| CMS | `none` (the default) keeps pages and copy in code. `contentful` adds the Contentful client, getters and parsers, draft mode routes, and type generation (`pnpm types:contentful`). `prismic` adds the Prismic client and page getters, pages built from slices with a slice simulator for the Page Builder, previews through Prismic's toolbar, a revalidation webhook, and model and type pulls (`pnpm types:prismic`). `sanity` keeps the schema in code under `src/sanity/schemaTypes/` and adds a Studio you run with `pnpm studio` or host with `pnpm studio:deploy`, live previews with click-to-edit through the Presentation tool, GROQ queries typed by Sanity TypeGen (`pnpm types:sanity`), draft mode routes, and a signed revalidation webhook. Only your Studio (`SANITY_STUDIO_URL`) is allowed to frame the site. Content sites start with Contentful selected. |
| i18n | English at `/` and Spanish at `/es` with next-intl, plus a language switcher. Copy in `src/copy/` is typed per language, so a missing translation fails the typecheck instead of the visitor. |
| Google Analytics | GA through `@next/third-parties` |
| Resend | The Resend email package and its env vars |
| reCAPTCHA | `react-google-recaptcha` and its env vars |
| Forms | `react-hook-form`, `zod`, and `@hookform/resolvers`, plus a forms section and non-negotiables row in the handbook |
| Browser tests | Playwright smoke and accessibility tests in `e2e/`, run with `pnpm test:e2e`. Always on with the Claude pipeline. |
| Extra packages | Any npm packages you name, each pinned to its newest release that's been out for at least 7 days. If one isn't on npm, kickoff stops and tells you. |
| Agent tooling | Cursor (`.cursor/` hooks, rules, commands, agents, and skills) or Claude Code (`.claude/` settings, hooks, commands, agents, and skills) |
| Test runner | `jest` (the default) runs specs through `next/jest`. `vitest` gives you the same specs, page objects, and mocks on Vitest, without a single Jest package installed. |
| Hosting | `vercel` (the default) adds the redeploy page, the Vercel release check, and Vercel env vars. `other` leaves out every Vercel file and mention, for any host that runs Next.js. |
| Claude pipeline | The hands-off pipeline below. Needs Claude Code tooling and Vercel hosting. |

## The hands-off Claude pipeline

With `includeClaudePipeline`, people who aren't engineers can ask Claude for a change and watch it ship, with no one stuck reviewing routine PRs:

1. Someone asks Claude for a change in the Claude desktop or mobile app, at claude.ai/code, or with `@claude` on a GitHub issue.
2. Claude works on a `claude/*` branch and opens a PR.
3. The required checks run: lint, typecheck, and tests; a Claude review gate that fails on blocking issues; and Playwright with accessibility tests against the Vercel preview. If a check fails, Claude gets two tries to fix it before it asks an engineer.
4. The PR merges itself, unless it touches files CODEOWNERS protects (CI, config, dependencies, and API routes). Those wait for an engineer to approve.
5. Vercel holds the production build while a smoke test runs on your staging domain. Production only switches over if it passes.
6. Another smoke test runs after launch. If that one fails, the site rolls back on its own and the team gets a GitHub issue.

Once a month, a workflow also runs the official Next.js upgrade codemod and opens a PR for an engineer to approve. The generated `docs/working-with-claude.md` explains all of this to the people asking for changes, and the generated README lists the GitHub and Vercel settings to configure.

## Using kickoff

### Interactive

Run `kickoff` and answer the prompts: project name, site name, project type and description, production and staging URLs, dev port, brand colors, a link to your design file (or, without one, a sentence about the look), the CMS, the add-on checklist, extra packages, hosting, test runner, and agent tooling. Picking Claude Code with Vercel hosting adds one more question, about the pipeline. The project lands in `./<project-name>/`, or in the current directory if you'd rather.

### Non-interactive

Pass a JSON file with every answer. kickoff is strict about it: missing or unknown keys are rejected, and booleans and numbers have to be real JSON booleans and numbers. The project profile keys are optional, so older answers files keep working:

- `cms` defaults to `"none"`, `hosting` to `"vercel"`, `testRunner` to `"jest"`, and `projectType` to `"marketing"`.
- `projectDescription`, `designSource`, and `designDirection` default to `""`.
- `includeForms` and `includePlaywright` default to `false`, and `extraPackages` to `[]`.
- The old `includeContentful` key still works: `true` means `"cms": "contentful"`.

```sh
kickoff --answers ./answers.json
```

```json
{
  "projectName": "my-new-site",
  "useCurrentDir": false,
  "siteName": "My New Site",
  "prodUrl": "https://www.mynewsite.com",
  "stagingUrl": "https://staging.mynewsite.com",
  "devPort": 3000,
  "primaryColor": "#000000",
  "bgColor": "#ffffff",
  "textColor": "#000000",
  "designSource": "https://www.figma.com/design/abc123/My-New-Site",
  "designDirection": "",
  "cms": "none",
  "includeI18n": false,
  "includeGA": false,
  "includeResend": false,
  "includeRecaptcha": false,
  "agentTooling": "claude",
  "hosting": "vercel",
  "testRunner": "vitest",
  "includeClaudePipeline": true,
  "projectType": "careers",
  "projectDescription": "Careers site with role pages in English and Spanish.",
  "includeForms": true,
  "includePlaywright": true,
  "extraPackages": ["date-fns"]
}
```

The full shape is `ProjectAnswers` in [`src/types.ts`](src/types.ts). `includeClaudePipeline` needs `agentTooling: "claude"` and `hosting: "vercel"`.

| Flag | What it does |
| --- | --- |
| `--answers <path>` | Load answers from JSON instead of prompting |
| `--force` | Write into a directory that already has files in it |
| `--dry-run` | List the files that would be written, without writing them |
| `--verbose` | Log each file as it's written |
| `--no-refresh` | Use kickoff's tested package versions instead of checking npm |
| `--latest-majors` | Also move packages to newer major versions |
| `-v`, `--version` | Print the installed kickoff version |
| `-h`, `--help` | Show usage |

### Package versions

Before it writes anything, kickoff checks npm and moves every package to the newest version in its current major that has been out for at least 7 days, skipping prereleases and deprecated releases. That way a project generated months after kickoff's last update still starts out current. It takes about a second. If npm can't be reached, kickoff uses the versions it was tested with and says so.

Newer major versions get listed but not applied, because the templates were tested against the current ones. Pass `--latest-majors` to take them anyway, or `--no-refresh` to skip the check. Biome stays pinned exactly, since its config schema changes between releases.

After that, Dependabot keeps the GitHub Actions pins current, with the same 7-day cooldown.

### After generating

```sh
cd my-new-site
cp .env.local.example .env.local   # or: npx vercel link && npx vercel env pull .env.local
pnpm install
pnpm next:agents-md                # index the Next.js docs into docs/nextjs.md
pnpm dev
```

Using a CMS? One more step:

- Contentful: fill in the Contentful env vars, then run `pnpm types:contentful`.
- Prismic: connect the repository with `npx prismic init --repo <your-repository-name>`, then run `pnpm types:prismic`.
- Sanity: fill in `SANITY_STUDIO_PROJECT_ID` and `SANITY_STUDIO_DATASET`, run `pnpm types:sanity`, and start the Studio with `pnpm studio`.

## Generating just a handbook

`kickoff handbook` writes a handbook and nothing else.

In an existing repo, kickoff can't read your conventions off a template, so an AI agent studies the code and writes them down. kickoff scans the repo (languages, libraries, package manager, workspace, scripts, existing docs, and agent rules), builds a prompt from what it finds, and starts the agent you pick:

```sh
cd path/to/repo
kickoff handbook                        # pick an installed agent from a list
kickoff handbook --agent claude         # or cursor, codex, gemini
kickoff handbook --agent none | pbcopy  # print the prompt for any other agent
```

The agent reads the configs, the existing docs, and real files from each area, then writes one page per part of the work, with examples from the code. Every handbook gets the same four pages a kickoff project does: `README.md` (when to read each page), `llms.md` (task and file routing for agents), `non-negotiables.md` (the "always" and "never" rules), and `glossary.md`. Where the code disagrees with itself, the agent writes the question down for an engineer instead of picking a winner. It only writes inside the handbook folder.

If the handbook folder already exists, the agent updates it rather than starting over, so you can rerun it after big changes. If kickoff spots another folder with an `llms.md`, it'll tell you; pass `--out` to update that one instead.

For a new project, `--answers` writes kickoff's own handbook from a JSON answers file, no agent required:

```sh
kickoff handbook --answers ./answers.json
```

| Flag | What it does |
| --- | --- |
| `--agent <name>` | `claude`, `cursor`, `codex`, `gemini`, any CLI that takes a prompt as its first argument, or `none` to print the prompt |
| `--dir <path>` | The repo to document (default: the current directory) |
| `--out <path>` | The handbook folder, relative to `--dir` (default: `docs/handbook`) |
| `--answers <path>` | Write kickoff's handbook for a new project instead |
| `--force` | With `--answers`, overwrite a handbook folder that already has files in it |
| `--dry-run` | Show the prompt, or with `--answers` the files, without running anything |

## Upgrading a kickoff project

kickoff keeps improving after your site ships, and `kickoff migrate` brings those improvements to a project it already made. Each release lists what it changed in the files kickoff writes, and migrate applies the releases your project hasn't seen yet:

```sh
cd my-site
git switch -c kickoff-upgrade          # migrate wants a clean tree, so the changes land as one diff
npx @nthoftype/kickoff@latest migrate
```

New files get added. A file you never touched gets replaced, because `.kickoff.json` remembers what kickoff wrote. A file you edited keeps your edits, with git-style conflict markers around only the lines kickoff changed. Whatever migrate can't settle on its own goes to the agent you pick (Claude Code, Cursor, Codex, Gemini, or a printed prompt), which resolves the markers against the handbook, runs your checks, and leaves everything uncommitted for you to review.

Projects made before kickoff 1.6 have no `.kickoff.json` yet. Tell migrate which version made the project, and it works out the answers you gave from the code and asks you to confirm them:

```sh
npx @nthoftype/kickoff@latest migrate --from 1.4.0
```

Without that record, migrate can't tell your edits from kickoff's old copy, so every file kickoff has changed since gets conflict markers, even ones you never touched. The agent sorts those out quickly, and every migration after that is cleaner.

| Flag | What it does |
| --- | --- |
| `--from <version>` | The kickoff version that made the project. Only needed once, when it has no `.kickoff.json` |
| `--answers <path>` | Use this answers file instead of the detected answers (no `.kickoff.json` only) |
| `--yes` | Use the detected answers without asking |
| `--agent <name>` | `claude`, `cursor`, `codex`, `gemini`, any CLI that takes a prompt as its first argument, or `none` to print the prompt |
| `--dir <path>` | The project to migrate (default: the current directory) |
| `--dry-run` | List every change without writing anything |
| `--force` | Run even with uncommitted changes, or outside a git repo |

## Setting up a new site

The generated project's README has the full checklist. Here's the short version.

Standard projects use `staging` as the default branch and ship with tagged releases:

1. Create the GitHub repo with a `staging` branch as the default. Protect `staging` and `main`, and add a `RELEASE_PUSH_TOKEN` repository secret: a personal access token with Contents read/write, owned by someone who can bypass the `main` ruleset, so the release workflow can fast-forward `main`.
2. Publish a `v0.0.0` release.
3. Generate the project and push it to `staging`.
4. Create the Vercel project, add every variable from `.env.local.example`, and run `npx vercel env pull .env.local` locally.
5. Release with `make release tag=vX.Y.Z`.

Claude pipeline projects are trunk-based on `main`:

1. Create the repo with `main` as the default branch, turn on auto-merge, and push the generated project.
2. Add a ruleset on `main` with the required checks, Code Owners review, and no bypass. Set the CODEOWNERS team.
3. Install the Claude GitHub App, and add the Actions secrets, variables, and `needs-engineer` label from the generated README.
4. Create the Vercel project with Deployment Checks (including Staging Smoke), the production and staging domains, Deployment Protection with an automation bypass secret, and separate production secret values.

## Working in a generated project

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Build for production |
| `pnpm lint:all` | Biome on changed files, Stylelint, typecheck, and knip |
| `pnpm test:ci` | Unit tests (Jest or Vitest) |
| `pnpm test:file <path>` | Run the specs that match a path or name |
| `pnpm scaffold MyComponent` | Create a component with its CSS module, interfaces, spec, page object, and test factory |
| `pnpm handbook:check` | Fail if code changed without a matching handbook update |
| `pnpm next:upgrade` | Upgrade Next.js and React to the latest minor with the official codemod |
| `pnpm next:agents-md` | Refresh the Next.js docs index in `docs/nextjs.md` |
| `pnpm test:e2e` | Playwright smoke and accessibility tests (browser tests add-on, or the pipeline) |
| `pnpm types:contentful` / `pnpm types:prismic` / `pnpm types:sanity` | Regenerate CMS types (projects with that CMS) |
| `pnpm studio` / `pnpm studio:deploy` | Run the Sanity Studio locally, or deploy it (Sanity projects) |

Where things live:

```
docs/handbook/      the project handbook; agents start at llms.md
src/app/            routes (under src/app/[locale]/ with i18n)
src/components/     components, each with its styles, spec, and page object
src/copy/           page text and repeated content, kept out of components
src/contentful/, src/prismic/, src/sanity/  CMS client, getters, and parsers (with that CMS)
src/lib/, src/utils/  shared helpers
src/tests/          page objects, factories, and mocks
e2e/                Playwright tests (browser tests add-on, or the pipeline)
.github/            CI and, with the pipeline, the Claude workflows and CODEOWNERS
.claude/, .cursor/  agent hooks and settings
```

## Developing kickoff

```
src/index.ts             CLI entry: prompts or --answers, then generateProject
src/generator.ts         writes every file
src/templates/*.ts       file contents for generated projects
scaffold-assets/         hook scripts and test helpers copied into generated projects
fixtures/scaffold-e2e/   answer files for the end-to-end run
```

The templates and the generated handbook (`src/templates/docs.ts`) have to stay in sync. [`AGENTS.md`](AGENTS.md) covers that rule, plus the conventions generated code follows.

| Command | What it does |
| --- | --- |
| `pnpm build` | Compile to `dist/` |
| `pnpm dev` | Compile in watch mode |
| `pnpm lint` / `pnpm lint:fix` | Biome |
| `pnpm test` | Unit and integration tests, plus a matrix that generates all 1,792 combinations of tooling, hosting, test runner, CMS, and options and checks every one |
| `pnpm test:coverage` | The same tests with a coverage report. CI fails below 95% of lines, statements, and functions, or 90% of branches |
| `pnpm test:scaffold-e2e` | Run `kickoff handbook` end to end, then generate each fixture project, install it, run its CI checks and handbook drift check, and build, serve, and smoke-test the ones without a CMS |

The matrix test (`src/generationMatrix.test.ts`) takes under a minute. For every combination, it checks that:

- routes don't collide, and each page has exactly one `<html>` layout;
- imports resolve, `pnpm` scripts the docs mention exist, and JSON and TypeScript parse;
- every markdown link and anchor resolves;
- generated code follows its own handbook (arrow functions, test IDs, exports, braces, and spacing);
- projects not on Vercel never mention it, Vitest projects never mention Jest, and no project mentions a CMS it doesn't use;
- handbook pages and session-start context stay within their token budgets.

Fixed a whole class of generator bug? Add a check there so it stays fixed.

The end-to-end run is slower and covers every option at least once with a real install. Set `SCAFFOLD_E2E_PLAYWRIGHT=1` to also run the generated Playwright suites for fixtures that have browser tests, or `SCAFFOLD_E2E_ONLY=claude-static,cursor-static` to run only those fixtures. The run refreshes package versions from npm first, just like `kickoff` does; set `SCAFFOLD_E2E_REFRESH=0` to use the tested versions. CI runs it on every PR to `main`, along with the build, lint, and unit tests.

## License

MIT
