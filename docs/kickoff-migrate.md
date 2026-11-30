# kickoff migrate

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
