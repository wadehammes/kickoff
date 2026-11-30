import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";
import chalk from "chalk";
import prompts from "prompts";
import {
  chooseAgent,
  HARNESSES,
  harnessFor,
  NO_AGENT,
  runAgent,
} from "../agentHarness.js";
import { renderProject } from "../generator.js";
import {
  getKickoffVersion,
  type KickoffManifest,
  MANIFEST_FILE,
  readManifest,
} from "../manifest.js";
import type { ProjectAnswers } from "../types.js";
import { readAnswersFile } from "../validateAnswers.js";
import {
  applyMigration,
  compareVersions,
  isVersion,
  type MigrationPlan,
  pendingMigrations,
  planMigration,
} from "./apply.js";
import { renderBase } from "./base.js";
import { detectAnswers } from "./detect.js";
import { MIGRATIONS } from "./migrations.js";
import { getMigrationPrompt } from "./prompt.js";

const log = (...parts: unknown[]) => console.error(...parts);

const fail = (message: string, hint?: string): never => {
  log(chalk.red(`✖ ${message}`), hint ? `\n  ${hint}` : "");
  process.exit(1);
};

const printHelp = () => {
  console.log(`Usage: kickoff migrate [options]

Brings a project kickoff generated up to this version of kickoff. Applies each
release's changes to the files kickoff wrote, merges them into files the project
changed too (marking only lines both changed), and hands what's left to an AI agent.

Options:
  --dir <path>       Project to migrate (default: current directory)
  --from <version>   The kickoff version that made the project (needed once, when
                     it has no ${MANIFEST_FILE})
  --answers <path>   ProjectAnswers JSON to use instead of detecting them (no ${MANIFEST_FILE} only)
  --yes              Use the detected answers without asking
  --agent <name>     ${Object.keys(HARNESSES).join(", ")}, any CLI that takes a prompt as its
                     first argument, or "${NO_AGENT}" to print the prompt instead
  --offline          Don't download the project's kickoff release to merge against;
                     edited files get two-way conflict markers instead
  --force            Run even when git has uncommitted changes
  --dry-run          List the changes without writing anything
  -h, --help         Show this help
`);
};

const parseMigrateArgs = (args: string[]) => {
  try {
    return parseArgs({
      allowPositionals: false,
      args,
      options: {
        agent: { type: "string" },
        answers: { type: "string" },
        dir: { type: "string" },
        "dry-run": { default: false, type: "boolean" },
        force: { default: false, type: "boolean" },
        from: { type: "string" },
        help: { default: false, short: "h", type: "boolean" },
        offline: { default: false, type: "boolean" },
        yes: { default: false, type: "boolean" },
      },
      strict: true,
    }).values;
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : String(error),
      "Run kickoff migrate --help for options.",
    );
  }
};

/** Uncommitted changes, "" when clean, or undefined outside a git repo. */
const gitStatus = (root: string): string | undefined => {
  const result = spawnSync("git", ["status", "--porcelain"], {
    cwd: root,
    encoding: "utf-8",
  });
  return result.status === 0 ? result.stdout.trim() : undefined;
};

const confirmAnswers = async (
  detected: ProjectAnswers,
  yes: boolean,
): Promise<ProjectAnswers> => {
  const summary = JSON.stringify(detected, null, 2);

  if (yes) {
    return detected;
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.log(summary);
    return fail(
      `This project has no ${MANIFEST_FILE}, so kickoff detected the answers above.`,
      "Save them to a file, fix anything wrong, and pass --answers <file>, or pass --yes to use them as they are.",
    );
  }

  log(
    `${chalk.cyan("→")} No ${MANIFEST_FILE} yet, so kickoff worked out the answers this project was made with:\n`,
  );
  log(chalk.gray(summary));
  const { ok } = await prompts({
    initial: true,
    message: "Are these right?",
    name: "ok",
    type: "confirm",
  });

  if (ok !== true) {
    return fail(
      "Stopped without changing anything.",
      "Save the answers above to a file, fix them, and run kickoff migrate --answers <file>.",
    );
  }

  return detected;
};

const RESULT_LABELS: Record<
  MigrationPlan["outcomes"][number]["result"],
  string
> = {
  conflict: chalk.yellow("conflict   "),
  created: chalk.green("created    "),
  kept: chalk.yellow("kept       "),
  merged: chalk.green("merged     "),
  moved: chalk.cyan("moved      "),
  removed: chalk.cyan("removed    "),
  skipped: chalk.gray("skipped    "),
  transformed: chalk.cyan("edited     "),
  updated: chalk.green("updated    "),
};

const printPlan = (plan: MigrationPlan, from: string, to: string) => {
  log(`${chalk.cyan("→")} Migrating from kickoff ${from} to ${to}:`);
  for (const migration of plan.migrations) {
    log(`  ${chalk.bold(migration.version)}  ${migration.summary}`);
  }
  log("");
  for (const outcome of plan.outcomes) {
    log(
      `  ${RESULT_LABELS[outcome.result]}${outcome.path}${outcome.note ? chalk.gray(` (${outcome.note})`) : ""}`,
    );
  }
  for (const task of plan.tasks) {
    log(`  ${chalk.magenta("for agent  ")}${task}`);
  }
};

export const runMigrateCommand = async (args: string[]): Promise<void> => {
  const values = parseMigrateArgs(args);

  if (values.help) {
    printHelp();
    process.exit(0);
  }

  const root = path.resolve(process.cwd(), values.dir ?? ".");
  const dryRun = values["dry-run"];
  const version = getKickoffVersion();
  // A dev build (0.0.0-development) migrates to the newest migration.
  const isRelease = !version.startsWith("0.0.0");
  const to = isRelease ? version : (MIGRATIONS.at(-1)?.version ?? version);

  if (!existsSync(path.join(root, "package.json"))) {
    fail(`No package.json in ${root}.`, "Run this in a project kickoff made.");
  }

  if (values.from !== undefined && !isVersion(values.from)) {
    fail("--from must be a version like 1.4.0.");
  }

  const status = gitStatus(root);
  if (!dryRun && !values.force) {
    if (status === undefined) {
      fail(
        `${root} isn't a git repo, so there'd be no way to review or undo the migration.`,
        "Commit it to git first, or pass --force.",
      );
    } else if (status !== "") {
      fail(
        "This repo has uncommitted changes.",
        "Commit or stash them first, so the migration shows up as its own diff, or pass --force.",
      );
    }
  }

  const manifest = readManifest(root);
  if (typeof manifest === "string") {
    fail(manifest, "Fix it, or delete it and pass --from and --answers.");
  }

  let current: KickoffManifest;

  if (manifest) {
    if (values.answers !== undefined) {
      fail(`--answers is only for projects without ${MANIFEST_FILE}.`);
    }
    current = manifest as KickoffManifest;
  } else {
    if (values.from === undefined) {
      fail(
        `This project has no ${MANIFEST_FILE}, so kickoff can't tell which version made it.`,
        "Pass --from <version> (check the project's first commit or its README), for example: kickoff migrate --from 1.4.0",
      );
    }
    const answers =
      values.answers === undefined
        ? await confirmAnswers(detectAnswers(root), values.yes)
        : readAnswersFile(path.resolve(process.cwd(), values.answers));
    if (typeof answers === "string") {
      fail(answers);
    }
    current = {
      answers: answers as ProjectAnswers,
      files: {},
      version: values.from as string,
    };
  }

  // A project made by a dev build has every migration this build knows about.
  const recorded = values.from ?? current.version;
  const from = recorded.startsWith("0.0.0")
    ? (MIGRATIONS.at(-1)?.version ?? recorded)
    : recorded;
  if (isRelease && compareVersions(from, to) > 0) {
    fail(
      `This project is on kickoff ${from}, newer than this kickoff (${to}).`,
      "Run the newer one: npx @nthoftype/kickoff@latest migrate",
    );
  }

  const migrations = pendingMigrations(from, to);
  const input = {
    answers: current.answers,
    files: current.files,
    migrations,
    rendered: await renderProject(current.answers),
    root,
    toVersion: to,
  };
  let plan = planMigration(input);

  // Edited files merge best against what kickoff first wrote, and a file kickoff
  // stopped writing goes only if it still matches that. So rebuild it with the
  // project's own release, only when something needs it.
  if (
    plan.outcomes.some(
      (outcome) => outcome.result === "conflict" || outcome.result === "kept",
    ) &&
    !values.offline &&
    isVersion(recorded)
  ) {
    log(
      `${chalk.cyan("→")} Fetching kickoff ${recorded} to merge your edits with what it originally wrote ...`,
    );
    const base = renderBase(recorded, current.answers);
    if (base) {
      plan = planMigration({ ...input, base });
    } else {
      log(
        chalk.yellow("⚠"),
        `Couldn't run kickoff ${recorded}, so edited files get conflict markers around every change instead.\n`,
      );
    }
  }

  if (migrations.length === 0) {
    log(`${chalk.green("✔")} Already up to date with kickoff ${to}.`);
  } else {
    printPlan(plan, from, to);
  }

  if (dryRun) {
    log(chalk.gray("\nDry run: nothing was written."));
    return;
  }

  applyMigration(root, plan);

  if (migrations.length === 0) {
    return;
  }

  log(
    `\n${chalk.green("✔")} Applied ${
      plan.outcomes.filter(
        (outcome) => outcome.result !== "skipped" && outcome.result !== "kept",
      ).length
    } changes and updated ${MANIFEST_FILE}. Review them with git diff.`,
  );

  if (plan.conflicts.length === 0 && plan.tasks.length === 0) {
    return;
  }

  const prompt = getMigrationPrompt({
    conflicts: plan.conflicts,
    from,
    tasks: plan.tasks,
    to,
  });
  log(
    chalk.yellow("⚠"),
    `${plan.conflicts.length} files have conflict markers and ${plan.tasks.length} changes need an agent.\n`,
  );

  const agent = await chooseAgent(
    values.agent,
    "Which agent should resolve the conflicts and finish the migration?",
  );

  if (agent === NO_AGENT) {
    console.log(prompt);
    log(
      chalk.gray(
        `\nPaste the prompt above into your agent from ${root}, or resolve the markers by hand.`,
      ),
    );
    return;
  }

  log(
    `${chalk.cyan("→")} Starting ${chalk.bold(harnessFor(agent).label)} in ${root} to finish the migration.\n`,
  );
  runAgent(agent, prompt, root);
};
