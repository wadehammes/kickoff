# kickoff handbook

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
