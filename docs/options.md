# Options and answers

Everything kickoff asks, what each answer adds, and how to skip the questions with an answers file.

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

## Interactive

Run `kickoff` and answer the prompts: project name, site name, project type and description, production and staging URLs, dev port, brand colors, a link to your design file (or, without one, a sentence about the look), the CMS, the add-on checklist, extra packages, hosting, test runner, and agent tooling. Picking Claude Code with Vercel hosting adds one more question, about the pipeline. The project lands in `./<project-name>/`, or in the current directory if you'd rather.

## Non-interactive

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

The full shape is `ProjectAnswers` in [`src/types.ts`](../src/types.ts). `includeClaudePipeline` needs `agentTooling: "claude"` and `hosting: "vercel"`.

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

## Package versions

Before it writes anything, kickoff checks npm and moves every package to the newest version in its current major that has been out for at least 7 days, skipping prereleases and deprecated releases. That way a project generated months after kickoff's last update still starts out current. It takes about a second. If npm can't be reached, kickoff uses the versions it was tested with and says so.

Newer major versions get listed but not applied, because the templates were tested against the current ones. Pass `--latest-majors` to take them anyway, or `--no-refresh` to skip the check. Biome stays pinned exactly, since its config schema changes between releases.

After that, Dependabot keeps the GitHub Actions pins current, with the same 7-day cooldown.
