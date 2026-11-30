# The hands-off Claude pipeline

With `includeClaudePipeline`, people who aren't engineers can ask Claude for a change and watch it ship, with no one stuck reviewing routine PRs:

1. Someone asks Claude for a change in the Claude desktop or mobile app, at claude.ai/code, or with `@claude` on a GitHub issue.
2. Claude works on a `claude/*` branch and opens a PR.
3. The required checks run: lint, typecheck, and tests; a Claude review gate that fails on blocking issues; and Playwright with accessibility tests against the Vercel preview. If a check fails, Claude gets two tries to fix it before it asks an engineer.
4. The PR merges itself, unless it touches files CODEOWNERS protects (CI, config, dependencies, and API routes). Those wait for an engineer to approve.
5. Vercel holds the production build while a smoke test runs on your staging domain. Production only switches over if it passes.
6. Another smoke test runs after launch. If that one fails, the site rolls back on its own and the team gets a GitHub issue.

Once a month, a workflow also runs the official Next.js upgrade codemod and opens a PR for an engineer to approve. The generated `docs/working-with-claude.md` explains all of this to the people asking for changes, and the generated README lists the GitHub and Vercel settings to configure.

## Setting it up

Pipeline projects are trunk-based on `main`. The generated project's README has the full checklist; here's the short version:

1. Create the repo with `main` as the default branch, turn on auto-merge, and push the generated project.
2. Add a ruleset on `main` with the required checks, Code Owners review, and no bypass. Set the CODEOWNERS team.
3. Install the Claude GitHub App, and add the Actions secrets, variables, and `needs-engineer` label from the generated README.
4. Create the Vercel project with Deployment Checks (including Staging Smoke), the production and staging domains, Deployment Protection with an automation bypass secret, and separate production secret values.
