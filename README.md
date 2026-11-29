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

kickoff is a command-line tool that generates a complete Next.js and TypeScript project, ready for a team or an AI agent to build on.

Besides the app, kickoff writes down how it's built, blocks agent edits that break those rules, and checks each branch against them before it becomes a PR. An agent working in a kickoff project follows the team's conventions without anyone repeating them in every prompt.

## Built for agents

### A handbook agents read first

Every project gets `docs/handbook/`, which describes how the code is built, one page per part of the work, each rule with an example.

- `non-negotiables.md` puts every always-and-never rule on one page, each linked to the section that explains it.
- `llms.md` maps tasks and file patterns to the page an agent should read before touching them. Its routing table and the non-negotiables load at the start of every agent session.
- A glossary, a decisions page for "which pattern fits?", and feature playbooks for new components, API routes, hooks, and factories.

Already have a codebase? [`kickoff handbook`](#generating-just-a-handbook) has the agent of your choice (Claude Code, Cursor, Codex, Gemini, or anything that takes a prompt) study the code and write the same handbook for it, with examples taken from your files.

### Hooks that enforce the rules

Cursor or Claude Code hooks run on every edit, so a rule that's written down is also enforced:

- Edits are blocked when they add code comments, `margin-top`, top-level or custom `@media`, `index.ts` barrels, placeholder names, factories outside `src/tests/factories/`, or a component folder that didn't come from `pnpm scaffold`.
- Destructive git commands and force pushes to protected branches are blocked too, and so are hand edits to generated CMS types in projects that use a CMS.
- After each edit, the agent is told which handbook page the change touches.
- Before the agent finishes, a drift check flags code that changed without a handbook update, handbook links that no longer resolve, and docs that name `pnpm` scripts that don't exist. Hands-off pipeline projects add a quality gate that keeps Claude working until typecheck, lint, tests, and knip pass.

### A review command for everything else

`/handbook-review` reviews a branch the way a teammate who knows the handbook would. It routes each changed file to its pages, runs the linters read-only, checks every added line against the non-negotiables, and reports findings with a link to the rule and a suggested fix. Code written outside an agent session never went through the hooks, so this is how it gets the same check. Reply **go** and the agent applies the fixes.

### Read-only reviewers

Every project gets a `styling-reviewer` subagent, and a CMS project also gets a `contentful-reviewer`, `prismic-reviewer`, or `sanity-reviewer`. They live in `.claude/agents/` or `.cursor/agents/`. Each one reads its handbook page, checks the changed files against a fixed list, and returns only a verdict and one line per finding. The pages it read stay out of the main agent's context. They can't edit files or start other agents. `/handbook-review` runs them in parallel, and the agent runs the matching one before it finishes.

### A brand file for copy

`BRAND.md` says what the site says and how it sounds: who it's for, its voice, the words to use and avoid, and the facts copy may repeat. It starts as a template with writing rules that apply from day one: specifics over adjectives, no filler like "seamless" or "unlock", and no invented facts. Until it's filled in, agents start new copy with `[Placeholder]` so nobody ships it by mistake. Ask your agent to run the `brand-setup` skill to fill it in: it asks a few questions at a time and writes down your answers in your words.

### A design file

`DESIGN.md` says how the site looks: what each token in `src/styles/variables.css` is for, the type scale, layout, and recipes for buttons, links, and cards. Values stay in `variables.css`, so the two can't disagree. Rules like AA contrast, visible focus states, and `prefers-reduced-motion` apply from day one. Setup asks for a design file link, or a sentence describing the look when there isn't one, and writes the answer into `DESIGN.md` (kickoff records the link and never opens it). Ask your agent to run the `design-setup` skill to fill in the rest from that source, screenshots, an existing site, or a few questions. The styling reviewer and `create-component` read it before they start.

### A skill for new components

`create-component` is a skill in `.claude/skills/` or `.cursor/skills/` that the agent loads when someone asks for a new component or section. Before writing anything, it checks whether an existing component already covers the request and decides whether to reuse it, extend it, or build a new one. Then it scaffolds the component, writes the page object and spec, and wires CMS content in. In Prismic projects, that means a slice made with the Prismic CLI. Before it reports back, it runs the reviewers. Like the reviewers, it adds nothing to the context loaded every session until it's used.

### Built to keep agent context small

A generated project keeps what an agent has to read small, so more of each session goes to the code:

- The handbook is split by topic, and every page stays under about 1,500 tokens. `llms.md` sends an agent to the page that matches the file it's touching, so a CSS change reads the CSS page and nothing else.
- The non-negotiables load at the start of every session, so an agent never skips them. Together with `AGENTS.md` and the routing table, that context stays under about 2,750 tokens. The Next.js docs index, about 2,400 tokens on its own, lives in `docs/nextjs.md`, and `AGENTS.md` points to it.
- Tests in kickoff fail if a page or the session-start context grows past its budget, so the numbers can't creep up unnoticed.
- The handbook reminder fires once per file per session, and the quality gate reports only failing checks, trimmed to their errors.
- Projects recommend [rtk](https://www.rtk-ai.app/), which condenses test, build, lint, and git output before an agent reads it. The quality gate uses it automatically when it's installed.

## Quick start

From wherever you want the new project:

```sh
pnpm dlx @nthoftype/kickoff
```

Or install it once and run `kickoff`:

```sh
pnpm add -g @nthoftype/kickoff
kickoff
```

You need Node 24 and pnpm 12. `npx @nthoftype/kickoff` works too.

To work on kickoff itself, clone it and link your build instead:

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
| SEO and security | Next.js sitemap (`src/app/sitemap.ts`), robots, web manifest, JSON-LD helpers, security headers with a Content Security Policy |
| Deployment | Vercel, plus a token-protected page for triggering a redeploy, or any other host that runs Next.js |
| CI | GitHub Actions with every action pinned to a commit, Dependabot, PR labeling |
| Dependencies | pnpm 12, installs limited to package versions published at least 7 days ago |
| Agent tooling | A handbook in `docs/handbook/` with a non-negotiables page, a routing page that maps tasks and files to pages for agents, `AGENTS.md` (read by Codex, Cursor, and most agents; `CLAUDE.md` is a one-line `@AGENTS.md` import for Claude Code), and hooks for Cursor or Claude Code that block edits breaking the conventions, plus a `/handbook-review` command that checks a branch against the handbook and read-only reviewer subagents for styles and CMS code |
| Upgrades | `pnpm next:upgrade` and `pnpm next:agents-md`, which wrap the official Next.js codemods |

## Options

kickoff starts by asking what kind of project it is (marketing site, careers or landing page, content site or blog, or web app) and for a sentence describing it. The description goes into `AGENTS.md`, the handbook, and the README, so agents know what they're building. The project type pre-selects the add-ons that usually fit it in a single checklist, and you can name any other npm packages to add.

| Option | Adds |
| --- | --- |
| CMS | `none` (default) keeps pages and copy in code. `contentful` adds the Contentful client, getters and parsers, draft mode routes, and type generation (`pnpm types:contentful`). `prismic` adds the Prismic client and page getters, pages built from slices with a slice simulator for the Page Builder, previews through Prismic's toolbar, a revalidation webhook, and model and type pulls (`pnpm types:prismic`). `sanity` keeps the schema in code under `src/sanity/schemaTypes/`, with a Studio you run with `pnpm studio` or host with `pnpm studio:deploy`, the Presentation tool for live previews with click-to-edit overlays, GROQ queries typed by Sanity TypeGen (`pnpm types:sanity`), draft mode routes, and a signed revalidation webhook. Only the Studio's origin (`SANITY_STUDIO_URL`) may frame the site. Content sites start with Contentful selected. |
| i18n | English at `/` and Spanish at `/es` with next-intl. Copy in `src/copy/` is typed per language, so a missing translation fails the typecheck. Includes a language switcher. |
| Google Analytics | GA through `@next/third-parties` |
| Resend | The Resend email package and env vars |
| reCAPTCHA | `react-google-recaptcha` and env vars |
| Forms | `react-hook-form`, `zod`, and `@hookform/resolvers`, plus a forms section and non-negotiables row in the handbook |
| Browser tests | Playwright smoke and accessibility tests in `e2e/` with `pnpm test:e2e`. Always on with the Claude pipeline. |
| Extra packages | Any npm packages you name, each pinned to its newest release that has been out at least 7 days. kickoff stops if one isn't on npm. |
| Agent tooling | Cursor (`.cursor/` hooks, rules, commands, agents, and skills) or Claude Code (`.claude/` settings, hooks, commands, agents, and skills) |
| Test runner | `jest` (default) runs specs through `next/jest`. `vitest` gives you the same specs, page objects, and mocks on Vitest, with no Jest packages installed. |
| Hosting | `vercel` (default) adds the redeploy page, the Vercel release check, and Vercel env vars. `other` leaves every Vercel file and mention out, for any host that runs Next.js. |
| Claude pipeline | The hands-off pipeline below. Requires Claude Code tooling and Vercel hosting. |

## The hands-off Claude pipeline

With `includeClaudePipeline`, the project is set up so that people who aren't engineers can ask Claude for changes and have them ship without anyone reviewing routine PRs:

1. Someone asks Claude for a change in the Claude desktop app, at claude.ai/code, in the Claude mobile app, or with `@claude` on a GitHub issue.
2. Claude works on a `claude/*` branch and opens a PR.
3. Required checks run: lint, typecheck and tests; a Claude review gate that fails on blocking issues; and Playwright with accessibility tests against the Vercel preview. If a check fails, Claude tries to fix it twice before asking an engineer.
4. The PR merges itself, unless it touches protected files listed in CODEOWNERS (CI, config, dependencies, API routes). Those wait for an engineer's approval.
5. Vercel holds the production build while a staging smoke test runs on your staging domain. Production only switches over if it passes.
6. A production smoke test runs after launch. If it fails, the site rolls back automatically and the team gets a GitHub issue.

A monthly workflow also runs the official Next.js upgrade codemod and opens a PR for an engineer to approve. The generated `docs/working-with-claude.md` explains all of this to requesters, and the generated README lists the GitHub and Vercel settings to configure.

## Using kickoff

### Interactive

Run `kickoff` and answer the prompts: project name, site name, project type and description, production and staging URLs, dev port, brand colors, a design file link (or, without one, a sentence describing the look), the CMS, the add-on checklist, extra packages, hosting, test runner, and agent tooling. Choosing Claude Code with Vercel hosting adds the pipeline question. The project is written to `./<project-name>/`, or to the current directory if you choose that.

### Non-interactive

Pass a JSON file with every answer. kickoff rejects missing or unknown keys, and values must be real JSON booleans and numbers. The project profile keys are optional, so older answers files still work: `cms` defaults to `"none"`, `hosting` to `"vercel"`, `testRunner` to `"jest"`, `projectType` to `"marketing"`, `projectDescription`, `designSource`, and `designDirection` to `""`, `includeForms` and `includePlaywright` to `false`, and `extraPackages` to `[]`. Older files with `includeContentful` still work: `true` means `"cms": "contentful"`.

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

The full shape is `ProjectAnswers` in [`src/types.ts`](src/types.ts). `includeClaudePipeline` requires `agentTooling: "claude"` and `hosting: "vercel"`.

| Flag | Meaning |
| --- | --- |
| `--answers <path>` | Load answers from JSON instead of prompting |
| `--force` | Write into a directory that already has files |
| `--dry-run` | Print the files that would be written, without writing them |
| `--verbose` | Log each file as it's written |
| `--no-refresh` | Use kickoff's tested package versions instead of checking npm |
| `--latest-majors` | Also move packages to newer major versions |
| `-v`, `--version` | Print the installed kickoff version |
| `-h`, `--help` | Show usage |

### Package versions

Before it writes anything, kickoff checks npm and moves every package to the newest version in its current major that has been out for at least 7 days, skipping prereleases and deprecated releases. That way a project generated months after kickoff's last update still starts current. The step takes about a second. If npm can't be reached, kickoff uses the versions it was tested with and says so.

Newer major versions are listed but not applied, because the templates were tested against the current ones. Pass `--latest-majors` to take them anyway, or `--no-refresh` to skip the check. Biome stays pinned exactly, since its config schema changes between releases.

After generation, Dependabot keeps the GitHub Actions pins current, with the same 7-day cooldown.

### After generating

```sh
cd my-new-site
cp .env.local.example .env.local   # or: npx vercel link && npx vercel env pull .env.local
pnpm install
pnpm next:agents-md                # index the Next.js docs into docs/nextjs.md
pnpm dev
```

With Contentful, run `pnpm types:contentful` after filling in the Contentful env vars. With Prismic, run `npx prismic init --repo <your-repository-name>` to connect the repository, then `pnpm types:prismic`. With Sanity, fill in `SANITY_STUDIO_PROJECT_ID` and `SANITY_STUDIO_DATASET`, run `pnpm types:sanity`, and start the Studio with `pnpm studio`.

## Generating just a handbook

`kickoff handbook` writes a handbook and nothing else.

In an existing repo, kickoff can't know the conventions from templates, so an AI agent studies the code and writes them down. kickoff scans the repo (languages, libraries, package manager, workspace, scripts, existing docs and agent rules), builds a prompt from that, and starts the agent you pick in the repo:

```sh
cd path/to/repo
kickoff handbook                      # pick an installed agent from a list
kickoff handbook --agent claude       # or cursor, codex, gemini
kickoff handbook --agent none | pbcopy  # print the prompt for any other agent
```

The agent reads the configs, the existing docs, and real files in each area, then writes one page per part of the work with examples taken from the code. Every handbook gets the same four pages as a kickoff project: `README.md` (an index of when to read each page), `llms.md` (task and file routing for agents), `non-negotiables.md` (always and never rules), and `glossary.md`. Where the code is inconsistent, the agent lists the question for an engineer instead of picking a rule. It only writes inside the handbook folder.

If the handbook folder already exists, the agent updates it instead of starting over, so you can rerun it after big changes. If kickoff finds another folder with an `llms.md`, it says so; pass `--out` to update that one.

For a new project, `--answers` writes kickoff's own handbook from a JSON answers file, without an agent:

```sh
kickoff handbook --answers ./answers.json
```

| Flag | What it does |
| --- | --- |
| `--agent <name>` | `claude`, `cursor`, `codex`, `gemini`, any CLI that takes a prompt as its first argument, or `none` to print the prompt |
| `--dir <path>` | Repo to document (default: the current directory) |
| `--out <path>` | Handbook folder, relative to `--dir` (default: `docs/handbook`) |
| `--answers <path>` | Write kickoff's handbook for a new project instead |
| `--force` | With `--answers`, overwrite a handbook folder that already has files |
| `--dry-run` | Show the prompt, or with `--answers` the files, without running anything |

## Setting up a new site

The generated project's README has the full checklist for its setup. In short:

Standard projects use a `staging` default branch and tagged releases:

1. Create the GitHub repo and a `staging` branch as the default. Protect `staging` and `main`, and add a `RELEASE_PUSH_TOKEN` repository secret (a personal access token with Contents read/write, owned by someone who can bypass the `main` ruleset) so the release workflow can fast-forward `main`.
2. Publish a `v0.0.0` release.
3. Generate the project, then push it to `staging`.
4. Create the Vercel project, add every variable from `.env.local.example`, and run `npx vercel env pull .env.local` locally.
5. Release with `make release tag=vX.Y.Z`.

Claude pipeline projects are trunk-based on `main`:

1. Create the repo with `main` as the default branch, turn on auto-merge, and push the generated project.
2. Add a ruleset on `main` with the required checks, Code Owners review, and no bypass. Set the CODEOWNERS team.
3. Install the Claude GitHub App and add the Actions secrets, variables, and `needs-engineer` label from the generated README.
4. Create the Vercel project with Deployment Checks (including Staging Smoke), the production and staging domains, Deployment Protection with an automation bypass secret, and separate production secret values.

## Working in a generated project

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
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

The main folders:

```
docs/handbook/      project handbook; agents start at llms.md
src/app/            routes (under src/app/[locale]/ with i18n)
src/components/     components, each with styles, spec and page object
src/copy/           page text and repeated content, kept out of components
src/contentful/, src/prismic/, src/sanity/  CMS client, getters and parsers (with that CMS)
src/lib/, src/utils/  shared helpers
src/tests/          page objects, factories, mocks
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

Templates and the generated handbook (`src/templates/docs.ts`) have to stay in sync. [`AGENTS.md`](AGENTS.md) covers that rule and the conventions generated code follows.

| Command | What it does |
| --- | --- |
| `pnpm build` | Compile to `dist/` |
| `pnpm dev` | Compile in watch mode |
| `pnpm lint` / `pnpm lint:fix` | Biome |
| `pnpm test` | Unit and integration tests, plus a matrix that generates all 1,792 combinations of tooling, hosting, test runner, CMS, and options and checks each one |
| `pnpm test:coverage` | The same tests with a coverage report. CI fails below 95% of lines, statements, and functions or 90% of branches |
| `pnpm test:scaffold-e2e` | Run `kickoff handbook` end to end, then generate each fixture project, install it, run its CI checks and its handbook drift check, and build, serve and smoke-test the ones without a CMS |

The matrix test (`src/generationMatrix.test.ts`) takes under a minute. For every combination it checks that:

- routes don't collide, and each page has exactly one `<html>` layout;
- imports resolve, `pnpm` scripts that docs mention exist, and JSON and TypeScript parse;
- every markdown link and anchor resolves;
- generated code follows its own handbook (arrow functions, test IDs, exports, braces, spacing);
- projects not hosted on Vercel never mention it, Vitest projects never mention Jest, and no project mentions a CMS it does not use;
- handbook pages and session-start context stay within their token budgets.

When you fix a class of generator bug, add a check there.

The end-to-end run is slower and covers each option at least once with a real install. Set `SCAFFOLD_E2E_PLAYWRIGHT=1` to also run the generated Playwright suites for fixtures that have browser tests, or `SCAFFOLD_E2E_ONLY=claude-static,cursor-static` to run just those fixtures. The run refreshes package versions from npm first, the same way `kickoff` does; set `SCAFFOLD_E2E_REFRESH=0` to use the tested versions. CI does this on every PR to `main`, alongside the build, lint and unit tests.

To release kickoff, run `make release tag=vX.Y.Z` from any branch. It tags the latest `origin/main`, pushes the tag, and follows the release workflow. The workflow checks the tag is `vX.Y.Z` and on `main`, builds and tests, checks that the packed package installs and generates a project (`pnpm verify:package`), stages `@nthoftype/kickoff` on npm, and creates the GitHub release. The npm version goes public once a maintainer approves it with 2FA (`npm stage approve <stage-id>`); `make release` prints the commands. The tag is the only source of the version, so npm, the GitHub release, and `kickoff --version` always match; `package.json` keeps `0.0.0-development`. npm staging uses trusted publishing, so no npm token is stored.

## License

MIT
