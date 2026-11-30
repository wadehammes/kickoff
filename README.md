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
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-you-get">What you get</a> ·
  <a href="#built-for-agents">Built for agents</a> ·
  <a href="#three-commands">Commands</a> ·
  <a href="#docs">Docs</a>
</p>

</div>

kickoff is a command-line tool that sets up a complete Next.js and TypeScript project, ready for your team, your AI agents, or both.

The app is only half of it. kickoff also writes down how the project is built, stops agents from breaking those rules, and checks every branch against them before it turns into a PR. Your agent picks up the team's conventions on its first day, and you never paste them into a prompt again.

## Opinionated, on purpose

kickoff has opinions, and plenty of them. It picks the stack (Next.js App Router, CSS Modules, Biome, pnpm), the packages, and the house rules for how code gets written. Agents do their best work when the rules are written down and nobody has to guess, so kickoff makes the calls up front.

None of it is locked in. Everything kickoff writes is plain code in your repo, and the project never depends on kickoff. Don't like a rule? Change its handbook page and the Biome plugin or hook that enforces it, or delete that. Add your own packages, hooks, reviewers, and skills alongside kickoff's. Your changes survive [upgrades](docs/kickoff-migrate.md), too. And if you'd rather the opinions were yours from day one, fork it. Every template lives in [`src/templates/`](src/templates/). Think an opinion is wrong, or missing one? [Open a PR](CONTRIBUTING.md) and make the case.

## Quick start

```sh
pnpm dlx @nthoftype/kickoff
```

Answer a few questions and your project lands in `./<project-name>/`. You'll need Node 24 and pnpm 12. Then:

```sh
cd my-new-site
cp .env.local.example .env.local
pnpm install
pnpm dev
```

Rather skip the questions? Hand it an [answers file](docs/options.md#non-interactive): `kickoff --answers ./answers.json`.

## What you get

| Area | What's included |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, strict TypeScript 7 |
| Styling | CSS Modules and design tokens from your brand colors |
| Quality | Biome, Stylelint, Jest or Vitest, and knip |
| Content | Code, Contentful, Prismic, or Sanity |
| Deployment | Vercel, or any host that runs Next.js |
| CI | GitHub Actions with pinned actions, Dependabot, and PR labels |
| Dependencies | Only package versions that have been out for at least 7 days |
| Agents | A handbook, enforcement hooks, a review command, reviewers, and skills for Cursor or Claude Code |

Plus optional i18n, analytics, email, reCAPTCHA, forms, and Playwright tests. [Every option](docs/options.md) is one checkbox.

## Built for agents

| Piece | What it does |
| --- | --- |
| Handbook | `docs/handbook/` has one page per part of the work, with an example for every rule. A routing page tells the agent which one to read before it touches a file. |
| Rules in Biome | A rule that's only written down is a suggestion, so Biome plugins check the handbook's rules in the editor and CI, and hooks flag a break the moment an agent makes one. |
| `/handbook-review` | Checks a branch the way a teammate who knows the handbook would, then offers to fix what it finds. |
| Reviewers | Read-only subagents for styles and your CMS check the work and report back without touching a file. |
| `BRAND.md` and `DESIGN.md` | Keep copy on-voice and say what each design token is for. A skill helps you fill in each one. |
| Token budgets | Every page has one, and kickoff's tests fail if a page grows past it. |

The [full tour](docs/built-for-agents.md) has the details. Want Claude to ship changes without anyone babysitting PRs? There's a [hands-off pipeline](docs/claude-pipeline.md) for that.

## Three commands

| Command | What it does |
| --- | --- |
| `kickoff` | Generate a new project |
| [`kickoff handbook`](docs/kickoff-handbook.md) | Have an agent write the same handbook for a codebase you already have |
| [`kickoff migrate`](docs/kickoff-migrate.md) | Bring a project made with an older kickoff up to date |

## Docs

- [Built for agents](docs/built-for-agents.md): the handbook, Biome rules, hooks, reviewers, skills, and token budgets
- [Options and answers](docs/options.md): every question, the answers file, and package versions
- [The hands-off Claude pipeline](docs/claude-pipeline.md): from request to production with no one reviewing routine PRs
- [Working in a generated project](docs/generated-project.md): first steps, setting up the site, and everyday commands
- [kickoff handbook](docs/kickoff-handbook.md) and [kickoff migrate](docs/kickoff-migrate.md): the other two commands
- [Contributing](CONTRIBUTING.md): proposing a change, opening a pull request, and how this repo is built and tested

## License

MIT
