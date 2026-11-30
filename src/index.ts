#!/usr/bin/env node
import { existsSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import chalk from "chalk";
import prompts from "prompts";
import { generateProject, getScaffoldRoot } from "./generator.js";
import { runHandbookCommand } from "./handbook/command.js";
import { getKickoffVersion } from "./manifest.js";
import { runMigrateCommand } from "./migrate/command.js";
import {
  ADD_ONS,
  CMS_CHOICES,
  PROJECT_TYPE_CHOICES,
  recommendedAddOns,
  recommendedCms,
} from "./recommendations.js";
import { getCms } from "./templates/cms/index.js";
import {
  DEFAULT_VERSIONS,
  KEEP_PINNED,
  type Versions,
} from "./templates/config.js";
import type { ProjectAnswers, ProjectType } from "./types.js";
import {
  isDesignSource,
  readAnswersFile,
  validateProjectAnswers,
} from "./validateAnswers.js";
import {
  fetchFromNpm,
  refreshVersions,
  resolveExtraPackages,
} from "./versions/refreshVersions.js";

const banner = `
${chalk.cyan("🚀 kickoff")} ${chalk.white("—")} ${chalk.gray("Next.js + TypeScript project scaffolder")}
`;

const printHelp = () => {
  console.log(`Usage: kickoff [options]

Interactive mode (default):
  kickoff

Non-interactive:
  kickoff --answers ./answers.json [--force] [--dry-run] [--verbose]

Handbook only:
  kickoff handbook [--agent <name>] [--dir <path>] [--out <path>]   study an existing codebase
  kickoff handbook --answers ./answers.json                         kickoff's handbook for a new project
  kickoff handbook --help

Upgrade a project kickoff made:
  kickoff migrate [--from <version>] [--agent <name>] [--dry-run]    apply each release's changes
  kickoff migrate --help

Options:
  --answers <path>   Load ${chalk.bold("ProjectAnswers")} JSON (strict keys; booleans and numbers as JSON types)
  --force            Allow scaffolding into a non-empty directory
  --dry-run          List files that would be written; no disk writes
  --verbose          Log each file as it is written
  --no-refresh       Use kickoff's tested package versions instead of checking npm
  --latest-majors    Also move packages to newer major versions (kickoff was tested on the current ones)
  -v, --version      Print the kickoff version
  -h, --help         Show this help
`);
};

const refreshPackageVersions = async (
  includeMajors: boolean,
  extraPackages: string[],
): Promise<Versions> => {
  console.log(
    `${chalk.cyan("→")} Checking npm for newer package versions (at least 7 days old) ...`,
  );

  const result = await refreshVersions({
    fetchMetadata: fetchFromNpm,
    includeMajors,
    keep: KEEP_PINNED,
    versions: DEFAULT_VERSIONS,
  });

  if (result.updated.length > 0) {
    console.log(
      `  Updated ${result.updated.length} packages to the newest version in their major.`,
    );
  }

  if (result.newerMajors.length > 0) {
    console.log(
      chalk.yellow(
        "  Newer major versions are out. kickoff was tested on the current ones; pass --latest-majors to use them:",
      ),
    );
    for (const { available, current, name } of result.newerMajors) {
      console.log(chalk.gray(`    ${name} ${available} (using ${current})`));
    }
  }

  if (result.failed.length > 0) {
    console.log(
      chalk.yellow(
        `  Couldn't check ${result.failed.length} packages on npm, so they keep kickoff's tested versions.`,
      ),
    );
  }

  if (extraPackages.length === 0) {
    return result.versions;
  }

  const checked = Object.keys(DEFAULT_VERSIONS).length - KEEP_PINNED.length;

  if (result.failed.length === checked) {
    console.log(
      chalk.yellow(
        `  Couldn't reach npm to check ${extraPackages.join(", ")}; pnpm will pick its version at install, still holding back releases under 7 days old.`,
      ),
    );
    return result.versions;
  }

  const extras = await resolveExtraPackages({
    fetchMetadata: fetchFromNpm,
    names: extraPackages,
  });

  if (extras.problems.length > 0) {
    for (const problem of extras.problems) {
      console.error(chalk.red(`✖ Couldn't add ${problem}`));
    }
    process.exit(1);
  }

  console.log(
    `  Added ${Object.entries(extras.versions)
      .map(([name, version]) => `${name}@${version}`)
      .join(", ")}.`,
  );

  return { ...result.versions, ...extras.versions };
};

const scaffoldTargetIsNonEmpty = (root: string): boolean =>
  existsSync(root) && readdirSync(root).length > 0;

export const main = async () => {
  if (process.argv[2] === "handbook") {
    await runHandbookCommand(process.argv.slice(3));
    return;
  }

  if (process.argv[2] === "migrate") {
    await runMigrateCommand(process.argv.slice(3));
    return;
  }

  const { values } = parseArgs({
    allowPositionals: false,
    args: process.argv.slice(2),
    options: {
      answers: { type: "string" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      help: { default: false, short: "h", type: "boolean" },
      version: { default: false, short: "v", type: "boolean" },
      verbose: { type: "boolean", default: false },
      "latest-majors": { type: "boolean", default: false },
      "no-refresh": { type: "boolean", default: false },
    },
    strict: true,
  });

  if (values.help) {
    printHelp();
    process.exit(0);
  }

  if (values.version) {
    console.log(getKickoffVersion());
    process.exit(0);
  }

  const fromAnswersFile = values.answers !== undefined;
  const force = values.force;
  const dryRun = values["dry-run"] ?? false;
  const verbose = values.verbose ?? false;

  console.log(banner);

  let projectAnswers: ProjectAnswers;

  if (fromAnswersFile) {
    const loaded = readAnswersFile(
      path.resolve(process.cwd(), values.answers as string),
    );
    if (typeof loaded === "string") {
      console.error(chalk.red(`✖ ${loaded}`));
      process.exit(1);
    }
    projectAnswers = loaded;
  } else {
    const answers = await prompts(
      [
        {
          initial: "my-new-site",
          message:
            "Project name (kebab-case, used for folder + package.json name):",
          name: "projectName",
          type: "text",
          validate: (value: string) => {
            if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
              return "Must be kebab-case (lowercase letters, numbers, and hyphens only)";
            }
            return true;
          },
        },
        {
          type: "confirm",
          name: "useCurrentDir",
          message: `Scaffold into the current directory (${process.cwd()}) instead of a new subfolder?`,
          initial: false,
        },
        {
          initial: "My New Site",
          message: 'Site display name (e.g. "After Avenue"):',
          name: "siteName",
          type: "text",
          validate: (value: string) =>
            value.trim().length > 0 ? true : "Site name is required",
        },
        {
          choices: PROJECT_TYPE_CHOICES,
          initial: 0,
          message: "What kind of project is it?",
          name: "projectType",
          type: "select",
        },
        {
          initial: "",
          message: `Describe it in a sentence or two ${chalk.dim("(goes into AGENTS.md and the handbook so agents know what they're building)")}:`,
          name: "projectDescription",
          type: "text",
        },
        {
          initial: "https://www.mysite.com",
          message: "Production URL (e.g. https://www.mysite.com):",
          name: "prodUrl",
          type: "text",
          validate: (value: string) => {
            try {
              new URL(value);
              return true;
            } catch {
              return "Must be a valid URL";
            }
          },
        },
        {
          initial: "https://staging.mysite.com",
          message: "Staging URL (e.g. https://staging.mysite.com):",
          name: "stagingUrl",
          type: "text",
          validate: (value: string) => {
            try {
              new URL(value);
              return true;
            } catch {
              return "Must be a valid URL";
            }
          },
        },
        {
          initial: 3000,
          message: "Dev server port:",
          name: "devPort",
          type: "number",
          validate: (value: number) =>
            value > 0 && value < 65536 ? true : "Must be a valid port number",
        },
        {
          initial: "#000000",
          message: "Primary color hex (used in CSS variables):",
          name: "primaryColor",
          type: "text",
          validate: (value: string) =>
            /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)
              ? true
              : "Must be a valid hex color (e.g. #000000)",
        },
        {
          initial: "#ffffff",
          message: "Background color hex:",
          name: "bgColor",
          type: "text",
          validate: (value: string) =>
            /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)
              ? true
              : "Must be a valid hex color (e.g. #ffffff)",
        },
        {
          initial: "#000000",
          message: "Text color hex:",
          name: "textColor",
          type: "text",
          validate: (value: string) =>
            /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)
              ? true
              : "Must be a valid hex color (e.g. #000000)",
        },
        {
          initial: "",
          message: `Do you have a design file? ${chalk.dim("(Figma or other link, or leave blank; goes into DESIGN.md)")}:`,
          name: "designSource",
          type: "text",
          validate: (value: string) =>
            isDesignSource(value) ? true : "Must be an http(s) URL, or blank",
        },
        {
          initial: "",
          message: `Describe the look in a sentence or two ${chalk.dim("(optional; agents use it as a brief until DESIGN.md is filled in)")}:`,
          name: "designDirection",
          type: (previous: string) => (previous.trim() ? null : "text"),
        },
        {
          choices: CMS_CHOICES,
          initial: (_previous: unknown, values: { projectType: ProjectType }) =>
            CMS_CHOICES.findIndex(
              (choice) => choice.value === recommendedCms(values.projectType),
            ),
          message: "Where does page content come from?",
          name: "cms",
          type: "select",
        },
        {
          choices: (
            _previous: unknown,
            values: { projectType: ProjectType },
          ) => {
            const recommended = recommendedAddOns(values.projectType);

            return ADD_ONS.map((addOn) => ({
              description: addOn.description,
              selected: recommended.includes(addOn.key),
              title: addOn.title,
              value: addOn.key,
            }));
          },
          hint: "Recommended for this kind of project are selected. Space toggles, enter confirms.",
          instructions: false,
          message: "Add-ons:",
          name: "addOns",
          type: "multiselect",
        },
        {
          initial: "",
          message: `Any other npm packages? ${chalk.dim("(comma-separated, blank for none)")}`,
          name: "extraPackages",
          type: "text",
        },
        {
          choices: [
            {
              description:
                "Deploy page, release checks, and Vercel env vars included",
              title: "Vercel",
              value: "vercel",
            },
            {
              description: "Anything else that runs Next.js; no Vercel files",
              title: "Another host",
              value: "other",
            },
          ],
          initial: 0,
          message: "Where will the site be hosted?",
          name: "hosting",
          type: "select",
        },
        {
          choices: [
            {
              description: "next/jest with jsdom",
              title: "Jest",
              value: "jest",
            },
            {
              description: "Vite-powered, with jsdom",
              title: "Vitest",
              value: "vitest",
            },
          ],
          initial: 0,
          message: "Unit test runner?",
          name: "testRunner",
          type: "select",
        },
        {
          choices: [
            {
              description: ".cursor/ hooks and handbook rules",
              title: "Cursor",
              value: "cursor",
            },
            {
              description: ".claude/settings.json hooks",
              title: "Claude Code",
              value: "claude",
            },
          ],
          initial: 0,
          message: "Agent tooling (project hooks for handbook enforcement)?",
          name: "agentTooling",
          type: "select",
        },
        {
          initial: false,
          message: `Include hands-off ${chalk.cyan("Claude → GitHub → Vercel")} pipeline? ${chalk.dim("(review gate, auto-merge, CODEOWNERS, Playwright preview/production checks, auto-rollback)")}`,
          name: "includeClaudePipeline",
          type: (prev: string, values: { hosting?: string }) =>
            prev === "claude" && values.hosting !== "other" ? "confirm" : null,
        },
      ],
      {
        onCancel: () => {
          console.log(chalk.yellow("\n⚠  Scaffolding cancelled."));
          process.exit(0);
        },
      },
    );

    if (!answers.projectName) {
      console.log(chalk.yellow("\n⚠  Scaffolding cancelled."));
      process.exit(0);
    }

    const { addOns = [], extraPackages = "", ...rest } = answers;
    const validated = validateProjectAnswers({
      ...rest,
      ...Object.fromEntries(
        ADD_ONS.map(({ key }) => [key, addOns.includes(key)]),
      ),
      extraPackages: String(extraPackages)
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean),
      includeClaudePipeline: answers.includeClaudePipeline ?? false,
    });
    if (typeof validated === "string") {
      console.error(chalk.red("✖ Invalid answers:"), validated);
      process.exit(1);
    }
    projectAnswers = validated;
  }

  const root = getScaffoldRoot(projectAnswers);
  if (scaffoldTargetIsNonEmpty(root)) {
    if (fromAnswersFile) {
      if (!force) {
        console.error(
          chalk.red(
            "✖ Target directory is not empty. Use --force to scaffold anyway.",
          ),
          chalk.dim(`(${root})`),
        );
        process.exit(1);
      }
      console.log(
        chalk.yellow("⚠"),
        chalk.white("--force:"),
        "scaffolding into non-empty directory.",
        chalk.dim(`(${root})`),
      );
    } else if (!force) {
      const { proceed } = await prompts({
        initial: false,
        message: `Target is not empty (${root}). Overwrite / merge into it?`,
        name: "proceed",
        type: "confirm",
      });
      if (!proceed) {
        console.log(chalk.yellow("\n⚠  Scaffolding cancelled."));
        process.exit(0);
      }
    }
  }

  const destination = projectAnswers.useCurrentDir
    ? "the current directory"
    : `./${projectAnswers.projectName}/`;

  console.log(
    `\n${chalk.cyan("→")} Generating ${chalk.bold(projectAnswers.siteName)} into ${chalk.bold(destination)}${dryRun ? chalk.dim(" (dry-run)") : ""} ...\n`,
  );

  const versions =
    dryRun || values["no-refresh"]
      ? DEFAULT_VERSIONS
      : await refreshPackageVersions(
          values["latest-majors"],
          projectAnswers.extraPackages,
        );

  try {
    await generateProject(projectAnswers, { dryRun, verbose, versions });
  } catch (err) {
    console.error(
      `\n${chalk.red("✖ Error generating project:")}`,
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  }

  if (dryRun) {
    console.log(chalk.gray("\nDry-run complete — no files were written.\n"));
    return;
  }

  console.log(
    `\n${chalk.green("✔")} ${chalk.bold("Project scaffolded successfully!")}\n`,
  );
  console.log(chalk.white("Next steps:\n"));

  let step = 1;

  if (!projectAnswers.useCurrentDir) {
    console.log(
      `  ${chalk.cyan(`${step++}.`)} ${chalk.white(`cd ${projectAnswers.projectName}`)}`,
    );
  }

  console.log(
    `  ${chalk.cyan(`${step++}.`)} ${chalk.white("cp .env.local.example .env.local")}`,
  );
  const cms = getCms(projectAnswers);

  if (cms) {
    console.log(
      `  ${chalk.cyan(`${step++}.`)} ${chalk.white(`Fill in your ${cms.name} API keys and other env vars in .env.local`)}`,
    );
  } else {
    console.log(
      `  ${chalk.cyan(`${step++}.`)} ${chalk.white("Fill in .env.local (see .env.local.example)")}`,
    );
  }
  console.log(`  ${chalk.cyan(`${step++}.`)} ${chalk.white("pnpm install")}`);
  if (cms) {
    console.log(
      `  ${chalk.cyan(`${step++}.`)} ${chalk.white(`pnpm ${cms.typesScript.name}`)}  ${chalk.gray(`# generate ${cms.name} TypeScript types`)}`,
    );
  }
  console.log(
    `  ${chalk.cyan(`${step++}.`)} ${chalk.white("pnpm dev  ")}${chalk.gray(`# starts on port ${projectAnswers.devPort}`)}`,
  );
  console.log();
  console.log(
    chalk.gray(
      `Tip: run ${chalk.white("pnpm scaffold MyComponent")} to scaffold a new component.`,
    ),
  );
  console.log(
    chalk.gray(
      `Then ask your agent to run ${chalk.white("brand-setup")} to fill in BRAND.md, and ${chalk.white("design-setup")} to ${projectAnswers.designSource || projectAnswers.designDirection ? "turn your design notes into DESIGN.md and the CSS tokens" : "fill in DESIGN.md and the CSS tokens"}.`,
    ),
  );
  console.log();
};

const isEntryPoint = (): boolean => {
  try {
    return (
      realpathSync(process.argv[1] ?? "") ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
};

if (isEntryPoint()) {
  await main();
}
