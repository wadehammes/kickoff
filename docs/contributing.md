# Developing kickoff

Clone it and link your build:

```sh
git clone https://github.com/wadehammes/kickoff.git
cd kickoff
pnpm install
pnpm build
npm link
```

## Where things are

```
src/index.ts             CLI entry: prompts or --answers, then generateProject; routes handbook and migrate
src/migrate/             kickoff migrate and the list of per-release migrations
src/generator.ts         writes every file
src/templates/*.ts       file contents for generated projects
scaffold-assets/         hook scripts and test helpers copied into generated projects
fixtures/scaffold-e2e/   answer files for the end-to-end run
```

The templates and the generated handbook (`src/templates/docs.ts`) have to stay in sync. [`AGENTS.md`](../AGENTS.md) covers that rule, plus the conventions generated code follows.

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
