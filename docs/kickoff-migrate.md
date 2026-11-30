# kickoff migrate

kickoff keeps improving after your site ships, and `kickoff migrate` brings those improvements to a project it already made. Each release lists what it changed in the files kickoff writes, and migrate applies the releases your project hasn't seen yet:

```sh
cd my-site
git switch -c kickoff-upgrade          # migrate wants a clean tree, so the changes land as one diff
npx @nthoftype/kickoff@latest migrate
```

New files get added. A file you never touched gets replaced, because `.kickoff.json` remembers what kickoff wrote. A file you edited gets a real three-way merge: your changes and kickoff's both land, and only lines you both changed get git-style conflict markers. A file kickoff stopped writing gets deleted if you never touched it, and kept if you did, with a note to decide. Whatever migrate can't settle on its own goes to the agent you pick (Claude Code, Cursor, Codex, Gemini, or a printed prompt), which resolves the markers against the handbook, runs your checks, and leaves everything uncommitted for you to review.

To merge, migrate needs what kickoff originally wrote. It doesn't keep copies in your repo. It downloads the kickoff release that made your project (just that package, nothing installed), regenerates it in a temp folder from your answers, and throws it away when it's done. That only happens when a file needs merging. Offline? Pass `--offline` and edited files get conflict markers around every change instead.

Projects made before kickoff 1.5.2 have no `.kickoff.json` yet. Tell migrate which version made the project, and it works out the answers you gave from the code and asks you to confirm them:

```sh
npx @nthoftype/kickoff@latest migrate --from 1.4.0
```

The same three-way merge works for them, since migrate rebuilds what that version wrote. From then on, `.kickoff.json` keeps track.

| Flag | What it does |
| --- | --- |
| `--from <version>` | The kickoff version that made the project. Only needed once, when it has no `.kickoff.json` |
| `--answers <path>` | Use this answers file instead of the detected answers (no `.kickoff.json` only) |
| `--yes` | Use the detected answers without asking |
| `--agent <name>` | `claude`, `cursor`, `codex`, `gemini`, any CLI that takes a prompt as its first argument, or `none` to print the prompt |
| `--dir <path>` | The project to migrate (default: the current directory) |
| `--offline` | Don't download the old release to merge against; edited files get conflict markers instead |
| `--dry-run` | List every change without writing anything |
| `--force` | Run even with uncommitted changes, or outside a git repo |
