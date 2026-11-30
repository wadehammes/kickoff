# Working in a generated project

## After generating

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

## Setting up a new site

The generated project's README has the full checklist. Here's the short version.

Standard projects use `staging` as the default branch and ship with tagged releases:

1. Create the GitHub repo with a `staging` branch as the default. Protect `staging` and `main`, and add a `RELEASE_PUSH_TOKEN` repository secret: a personal access token with Contents read/write, owned by someone who can bypass the `main` ruleset, so the release workflow can fast-forward `main`.
2. Publish a `v0.0.0` release.
3. Generate the project and push it to `staging`.
4. Create the Vercel project, add every variable from `.env.local.example`, and run `npx vercel env pull .env.local` locally.
5. Release with `make release tag=vX.Y.Z`.

Claude pipeline projects work differently; see [the pipeline page](claude-pipeline.md#setting-it-up).

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Build for production |
| `pnpm lint:all` | Biome on changed files, Stylelint, typecheck, and knip |
| `pnpm test:ci` | Unit tests (Jest or Vitest) |
| `pnpm test:file <path>` | Run the specs that match a path or name |
| `pnpm test:biome-plugins` | Check each Biome handbook plugin against code it must flag and allow |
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
tools/biome/plugins/  the handbook rules Biome checks
```
