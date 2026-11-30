import { spawnSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import path from "node:path";
import process from "node:process";
import chalk from "chalk";
import prompts from "prompts";

type Harness = {
  bin: string;
  flags?: string[];
  label: string;
};

export const HARNESSES: Record<string, Harness> = {
  claude: { bin: "claude", label: "Claude Code" },
  codex: { bin: "codex", label: "Codex CLI" },
  cursor: { bin: "cursor-agent", label: "Cursor CLI" },
  gemini: { bin: "gemini", flags: ["-i"], label: "Gemini CLI" },
};

/** The --agent value that prints the prompt instead of starting an agent. */
export const NO_AGENT = "none";

const log = (...parts: unknown[]) => console.error(...parts);

const isInstalled = (bin: string): boolean =>
  (process.env.PATH ?? "").split(path.delimiter).some((dir) => {
    try {
      accessSync(path.join(dir, bin), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });

export const harnessFor = (name: string): Harness =>
  HARNESSES[name] ?? { bin: name, label: name };

/** The agent to hand a prompt to: the one asked for, or a choice of the installed ones. */
export const chooseAgent = async (
  requested: string | undefined,
  message: string,
): Promise<string> => {
  if (requested) {
    return requested;
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return NO_AGENT;
  }

  const installed = Object.entries(HARNESSES).filter(([, harness]) =>
    isInstalled(harness.bin),
  );
  const { agent } = await prompts({
    choices: [
      ...installed.map(([name, harness]) => ({
        title: harness.label,
        value: name,
      })),
      { title: "Print the prompt (use any other agent)", value: NO_AGENT },
    ],
    message,
    name: "agent",
    type: "select",
  });

  if (agent === undefined) {
    log(chalk.yellow("\n⚠  Cancelled."));
    process.exit(0);
  }

  return agent as string;
};

/** Starts the agent in `root` with the prompt and exits with its status. */
export const runAgent = (
  agent: string,
  prompt: string,
  root: string,
): never => {
  const harness = harnessFor(agent);
  const result = spawnSync(harness.bin, [...(harness.flags ?? []), prompt], {
    cwd: root,
    stdio: "inherit",
  });

  if (result.error) {
    log(
      chalk.red(`✖ Could not start ${harness.bin}:`),
      result.error.message,
      `\n  Install it, or run with --agent ${NO_AGENT} to print the prompt.`,
    );
    process.exit(1);
  }

  if (result.signal) {
    log(chalk.red(`✖ ${harness.bin} stopped (${result.signal}).`));
    process.exit(1);
  }

  process.exit(result.status ?? 1);
};
