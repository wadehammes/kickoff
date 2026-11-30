# Agent instructions

## What this repo is

kickoff is a command-line tool that generates Next.js and TypeScript projects, with an optional CMS (Contentful, Prismic, or Sanity). It asks a handful of questions, then writes the whole project to disk.

## Source layout

```
src/
├── index.ts              ← CLI entry (argv, prompts or --answers → generateProject; routes `handbook` and `migrate`)
├── types.ts              ← ProjectAnswers interface
├── validateAnswers.ts    ← Strict JSON validation for --answers (optional profile keys get defaults)
├── recommendations.ts    ← Project types, the add-on checklist, and which add-ons each type pre-selects
├── versions/
│   └── refreshVersions.ts ← Picks the newest npm version in range that is 7+ days old; used before generating
├── generator.ts          ← Orchestrates all write() calls; getScaffoldRoot, dry-run / verbose; renderProject renders in memory
├── manifest.ts           ← .kickoff.json: kickoff version, answers, and a hash of each file kickoff wrote
├── agentHarness.ts       ← Picks and starts an AI agent CLI with a prompt (handbook and migrate)
├── verifyScaffoldE2e.ts  ← E2E: generate fixture projects and run their CI scripts
├── handbook/
│   ├── command.ts        ← `kickoff handbook`: args, agent choice, --answers handbook-only mode
│   ├── detect.ts         ← Scans an existing repo (stack, scripts, docs, existing handbooks)
│   └── prompt.ts         ← Harness-neutral prompt that has an agent study the code and write the handbook
├── migrate/
│   ├── command.ts        ← `kickoff migrate`: args, clean-tree check, answers (from .kickoff.json, or detected and confirmed), agent hand-off
│   ├── migrations.ts     ← MIGRATIONS: what each release changed in files kickoff already wrote
│   ├── types.ts          ← MigrationStep (create, update, move, transform, task) and Migration
│   ├── apply.ts          ← planMigration / applyMigration: runs the steps, hash checks, conflict markers, updated manifest
│   ├── markers.ts        ← Two-way conflict markers, for when there's no merge base
│   ├── merge.ts          ← Three-way merge with git merge-file (project, original, kickoff's new copy)
│   ├── base.ts           ← Rebuilds what the project's kickoff release wrote, from its npm tarball, as the merge base
│   ├── detect.ts         ← Works out a project's answers from its files, for projects without .kickoff.json
│   └── prompt.ts         ← The prompt that has an agent resolve conflicts and finish the migration
└── templates/
    ├── index.ts          ← Barrel re-export
    ├── agents.ts         ← .cursor/ and .claude/ hooks, rules, commands, READMEs for generated projects
    ├── api.ts            ← src/api/ helpers and urls
    ├── app.ts            ← src/app/ layout, pages, routes, error, manifest, robots, sitemap
    ├── biome.ts          ← Biome GritQL plugins for the handbook rules a pattern can match (tools/biome/plugins/)
    ├── components.ts     ← Navigation, Footer, ExitDraftModeLink, NotFoundPage
    ├── config.ts         ← package.json, tsconfig, biome, jest, postcss, env...
    ├── cms/
    │   ├── types.ts      ← CmsAdapter: everything that changes between content sources
    │   ├── index.ts      ← getCms / usesCms, and the adapter registry
    │   ├── contentful.ts ← Contentful adapter: client, getters, parsers, richText, handbook page and prose
    │   ├── prismic.ts    ← Prismic adapter: client, page getters, preview and revalidate routes, handbook page and prose
    │   └── sanity.ts     ← Sanity adapter: Studio and CLI config (with the Presentation tool), schema, GROQ queries, client with stega, visual editing, draft and revalidate routes, handbook page and prose
    ├── docs.ts           ← AGENTS.md (and the CLAUDE.md that imports it), README, handbook index/llms/non-negotiables/core chapters (generated projects)
    ├── handbook-agent.ts ← glossary, decisions, agent-workflow, api-routes, factories, data-storage
    ├── github.ts         ← CI, release, dependabot, labeler workflows; Claude pipeline workflows, CODEOWNERS, PR template
    ├── i18n.ts           ← routing, request, proxy, [locale] root layout/pages, per-locale copy, LanguageSwitcher
    ├── lib.ts            ← schema.ts
    ├── brand.ts          ← BRAND.md: the site's voice, words, and facts; a template with writing rules until brand-setup fills it
    ├── design.ts         ← DESIGN.md: what each variables.css token is for, type, layout, and recipes; a template until design-setup fills it
    ├── skills.ts         ← skills (create-component, brand-setup, design-setup), written to .claude/skills/ or .cursor/skills/
    ├── reviewers.ts      ← read-only reviewer subagents (styling, plus the CMS adapter's), written to .claude/agents/ or .cursor/agents/
    ├── next.ts           ← next.config.ts
    ├── scripts.ts        ← scaffold.sh, verify-vercel...
    ├── styles.ts         ← globals.css, variables.css, runtime-variables
    ├── testRunner.ts     ← getTestRunner (per-runner names and files), toVitest (translates Jest test templates)
    ├── testing.ts        ← BasePageObject, BaseFactory, mocks, setupTests, RichTextDocument factory, Playwright config + e2e smoke spec
    ├── types.ts          ← KeysMatch, PropsWithChildrenOnly
    └── utils.ts          ← array/string/url/environment/contentful/style/factory helpers, constants, interfaces

docs/                      ← kickoff's own user docs (options, agents, pipeline, commands); the README links here
CONTRIBUTING.md            ← How outside contributors propose a change and open a PR; keep its steps in step with this file
.github/                   ← kickoff's CI and release workflows, PR template, issue forms, and CODEOWNERS
fixtures/scaffold-e2e/     ← Answer JSON for scaffold E2E (cursor-static, cursor-selfhost-i18n, cursor-vitest, claude-static, claude-pipeline, claude-pipeline-i18n, cursor-contentful-all, cursor-prismic, claude-sanity, claude-prismic)
.cursor/                   ← Cursor hooks for this repo (see .cursor/hooks/README.md)
```

## The most important rule

**The templates and the handbook stay in sync.**

The handbook (`src/templates/docs.ts`) documents the conventions, patterns, and structure that the scaffolded files (`src/templates/*.ts`) implement. Change one and you update the other in the same change. No exceptions, no "follow-up PR".

What that looks like in practice:

- Add a util file: update `getHandbookSourceLayout` in `docs.ts`.
- Change the factory pattern: update `getHandbookConventions` and `getHandbookComponents`.
- Add a feature file to the scaffold: update the matching handbook chapter and `getHandbookArchitecture`.
- Change an import path (say, `src/utils/helpers` to `src/utils/environment.helpers`): update every handbook chapter that mentions it.
- Add a prompt or option: update the `getHandbookPlatform` scripts table, `getReadme`, `docs/options.md` (the Options table and the `--answers` example), and `docs/generated-project.md` (Commands). Add a row to the README's What you get table only for something big.
- Add or change an agent hook: update `src/templates/agents.ts`, the handbook's `platform.md`, and `docs/built-for-agents.md`.
- Add a handbook rule a pattern can match: write it as a Biome plugin in `src/templates/biome.ts`, not as a hook. End its message with `See docs/handbook/<page>.md#<section>.` for the section that states the rule; the generation matrix fails if that section doesn't exist. `src/biomePlugins.integration.test.ts` checks each plugin catches its rule and that generated code passes all of them. Keep regexes capture-free (`(?:…)`), because a capture group crashes the plugin.
- Change a rule in `getHandbookConventions` or any other chapter: update its row in `getHandbookNonNegotiables`, and check that `getHandbookLlms` still routes the files it covers.
- Change the handbook layout (`getHandbookReadme`, `getHandbookLlms`, `getHandbookNonNegotiables`): make the same change to the structure `src/handbook/prompt.ts` asks agents to write, so existing repos and new projects get the same handbook.
- Add anything Vercel-specific to a generated project: put it behind `usesVercel(a)` (`config.ts`). The generation matrix fails if a `hosting: "other"` project mentions Vercel, refresh-content, or the deploy components.
- Add an add-on: add its key to `ProjectAnswers` and `OPTIONAL_KEYS` (with a default), to `ADD_ONS` and the `RECOMMENDED` lists in `recommendations.ts`, and to `OPTION_KEYS` in the generation matrix.
- Add or change a test template (spec, page object, mock, setup): write it for Jest (`jest.`, `@jest/globals`). The generator runs every `.ts`/`.tsx` file through `toVitest` for Vitest projects. Take runner-specific names and paths in templates and docs from `getTestRunner(a)`; the generation matrix fails if a Vitest project mentions Jest.
- Add a CMS: write an adapter in `src/templates/cms/` that satisfies `CmsAdapter` (`types.ts` documents the `getPages` contract), with a `reviewer` checklist and `componentSkill` steps. Add its id to `CMS_IDS` and `ADAPTERS`, a choice to `CMS_CHOICES`, and its packages to `DEFAULT_VERSIONS`. Shared templates read adapter fields (`getCms(a)`) or `usesCms(a)` and never name a CMS. `src/templates/cms/cms.test.ts` checks the contract and the generation matrix covers every CMS on its own; add a fixture so the E2E installs it.
- Add a package to generated projects: add it to `DEFAULT_VERSIONS` in `config.ts` (the refresh only updates packages listed there), and to `KEEP_PINNED` if it has to stay exactly pinned.
- Change a rule in `css.md` (`getHandbookCss`) or a CMS handbook page: update the matching check in `src/templates/reviewers.ts` or the adapter's `reviewer.checks`.
- Change how components are built (`components.md`, `react.md`, `testing.md`, or a CMS page's checklist): update `create-component` in `src/templates/skills.ts` or the adapter's `componentSkill`. Reviewers and skills list the files they read first, and the generation matrix fails if one of those files doesn't exist.
- Change the sections of `BRAND.md` (`brand.ts`): update the interview in `brand-setup` (`skills.ts`) so it still fills every section. Keep the `BRAND.md` sentence in `getAgentsMd` short; with the pipeline on, the always-loaded context has about 30 tokens to spare.
- Add, rename, or remove a token in `getVariablesCSS` (`styles.ts`): update its row in `getTokenRoles` (`design.ts`). The generation matrix fails if `DESIGN.md` names a token `variables.css` doesn't define. Values never go in `DESIGN.md`.
- Change a file kickoff writes in a way existing projects should get (a fix, new guidance, a new file): add a step for it to the next release's entry in `MIGRATIONS` (`src/migrate/migrations.ts`). Name the paths, and `kickoff migrate` takes the content from the current templates. Prefer a `transform` when the change is small and the file is one people edit. `src/migrate/migrate.test.ts` fails if a step names a file kickoff doesn't write.
- Change the `/handbook-review` command (`getHandbookReviewCommand` in `agents.ts`): keep its list of hook rules in step with the hooks tables in `getClaudeHooksReadme` and `getCursorHooksReadme`.
- Change the Claude pipeline (`includeClaudePipeline`: workflows in `github.ts`, the quality gate in `agents.ts`, Playwright in `testing.ts`): update `getHandbookPipelineSection` and the `getPipeline*` helpers in `docs.ts` (rendered into `releases.md`), `getClaudePipelineInstructions` (the generated `AGENTS.md`), `getWorkingWithClaudeGuide` (`docs/working-with-claude.md`, for requesters who aren't engineers), `docs/claude-pipeline.md`, and `fixtures/scaffold-e2e/claude-pipeline.json` if the answers change.

## Conventions the scaffolded code follows

Generated code follows the same conventions its handbook documents. Check every template you write or change against these:

- Arrow functions only: `const Foo = () => {}` and `export default Foo`, never a `function` declaration for components, pages, or helpers.
- Every component has a named export (`export const Foo`) and a default export (`export default Foo`).
- Combine CSS module classes with `classnames`, as in `classNames(styles.a, { [styles.b]: condition })`, never with template literals or ternaries.
- Imports from `src/` use absolute `src/...` paths, never `../`. The one exception is a co-located CSS module, imported with `./`.
- No barrel files: don't add `index.ts` re-exports anywhere in a scaffolded project's `src/`.
- No `React.FC`. Type props explicitly and let the return type be inferred.
- No `any`. Use real types.
- `as const` objects with derived union types instead of TypeScript enums.
- Factories extend `BaseFactory`, live in `src/tests/factories/`, and use `KeysMatch` so every instance key is covered.
- Root elements get `data-testid="rh<ComponentName>"`.
- CSS properties are alphabetized within each rule block.
- No `margin-top`. Space siblings with flexbox `gap`.

## kickoff's own code vs. what it writes

- This repo's TypeScript (`src/index.ts`, `src/generator.ts`, `src/templates/*.ts`, the tests, and so on) follows the same arrow-function style as the handbook: `const fn = () => {}` and `export const getThing = (): string => {}`. Use `function` only where the language needs it (generators, for example), or for a small inline callback when the surrounding code already does.
- Inside template literals (`return \`...\`` in template modules), you're writing the user's project. That text follows the generated app's handbook, including arrow functions for Next.js exports (`export const generateMetadata = async () => {}`, `export const GET = async (request: Request) => {}`, `const robots = () => {}; export default robots;`). The generation matrix fails on any `function` declaration under a generated `src/`.

## Cursor hooks (this repo)

kickoff ships `.cursor/hooks.json` and scripts in `.cursor/hooks/` that enforce conventions while you work on kickoff itself; `.cursor/hooks/README.md` has the details. The session start hook injects this file. Generated projects get their own hooks, chosen by `agentTooling` (`cursor` or `claude`), from `src/templates/agents.ts`.

## Testing generation scenarios

- Token budgets: every handbook page stays under about 1,500 tokens, `/handbook-review` and each skill under about 1,500, and what loads at session start (`AGENTS.md` through `CLAUDE.md`, plus the non-negotiables and the `llms.md` routing table the session hook injects) under about 2,750 (`TOKEN_BUDGETS` in the generation matrix). When a page outgrows its budget, split it by topic. Don't raise the number.
- `src/generationMatrix.test.ts` generates every tooling and option combination (1,792 projects, covering every tooling, test runner, and CMS) in seconds and checks structural invariants. Fixed a class of generator bug? Add an invariant there.
- `fixtures/scaffold-e2e/*.json` covers each option at least once for the slow end-to-end run. Add a fixture when a new option or combination needs a real install, build, or browser test.
- Write the test first, and watch it fail for the reason you expect before you change the code. When you add tests for code that already exists, break the code on purpose to prove the test catches it.
- `pnpm test:coverage` stays above the thresholds in `vitest.config.ts`. Code that only runs as a separate process (the CLI and hook entry points) is covered by subprocess tests and the scaffold E2E instead.

## Scripts

```sh
pnpm build              # tsc compile to dist/
pnpm dev                # tsc --watch
pnpm lint               # biome check
pnpm lint:fix           # biome check --fix
pnpm test               # vitest (generator integration tests)
pnpm test:coverage      # vitest with coverage; CI fails below the thresholds in vitest.config.ts
pnpm test:scaffold-e2e  # generate fixture projects, run their CI scripts, build/serve/smoke non-CMS fixtures
SCAFFOLD_E2E_PLAYWRIGHT=1 pnpm test:scaffold-e2e  # also run generated Playwright suites
SCAFFOLD_E2E_ONLY=claude-static pnpm test:scaffold-e2e  # run only the named fixtures
SCAFFOLD_E2E_REFRESH=0 pnpm test:scaffold-e2e  # use the tested package versions instead of refreshing from npm
SCAFFOLD_E2E_SHARD=1/2 pnpm test:scaffold-e2e  # run every second fixture, as one of CI's parallel jobs does
node dist/index.js      # run the CLI (interactive; or --answers / --dry-run / --help)
node dist/index.js handbook --dry-run   # scan the current repo and print the handbook build prompt
```
