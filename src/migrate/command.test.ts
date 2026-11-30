import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import prompts from "prompts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getKickoffVersion, MANIFEST_FILE } from "../manifest.js";
import { renderBase } from "./base.js";
import { runMigrateCommand } from "./command.js";

vi.mock("prompts", () => ({ default: vi.fn() }));
vi.mock("./base.js", () => ({ renderBase: vi.fn(() => undefined) }));
vi.mock("../manifest.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../manifest.js")>()),
  getKickoffVersion: vi.fn(() => "0.0.0-development"),
}));

class ExitError extends Error {
  constructor(public code: number) {
    super(`exit ${code}`);
  }
}

const ANSWERS = JSON.parse(
  readFileSync(
    path.resolve(
      import.meta.dirname,
      "../../fixtures/scaffold-e2e/cursor-static.json",
    ),
    "utf-8",
  ),
) as Record<string, unknown>;

let root: string;
let bin: string;
let stdout: string[];
let stderr: string[];
const originalStdinTty = process.stdin.isTTY;
const originalStdoutTty = process.stdout.isTTY;

const output = () => stdout.join("\n");
const errors = () => stderr.join("\n");

const run = async (...args: string[]): Promise<number | null> => {
  try {
    await runMigrateCommand(["--dir", root, ...args]);
    return null;
  } catch (error) {
    if (error instanceof ExitError) {
      return error.code;
    }
    throw error;
  }
};

const write = (file: string, content: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
};

const read = (file: string) => readFileSync(path.join(root, file), "utf-8");

const git = (...args: string[]) =>
  spawnSync(
    "git",
    ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args],
    { cwd: root, encoding: "utf-8" },
  );

// A small kickoff project: a package.json, an edited handbook page, and
// (optionally) a manifest, committed so the tree is clean.
const project = (manifest?: { version: string; answers?: unknown }) => {
  write("package.json", JSON.stringify({ name: "e2e-cursor-static" }));
  write("docs/handbook/css.md", "# CSS\n\nThis project's own rules.\n");
  if (manifest) {
    write(
      MANIFEST_FILE,
      JSON.stringify({ answers: ANSWERS, files: {}, ...manifest }),
    );
  }
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "init");
};

const setTty = (value: boolean) => {
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, "isTTY", { configurable: true, value });
  }
};

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kickoff-migrate-cmd-"));
  bin = mkdtempSync(path.join(tmpdir(), "kickoff-migrate-bin-"));
  stdout = [];
  stderr = [];
  vi.spyOn(console, "log").mockImplementation((...parts) => {
    stdout.push(parts.join(" "));
  });
  vi.spyOn(console, "error").mockImplementation((...parts) => {
    stderr.push(parts.join(" "));
  });
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new ExitError(Number(code ?? 0));
  });
  setTty(false);
  vi.mocked(prompts).mockReset();
  vi.mocked(getKickoffVersion).mockReturnValue("0.0.0-development");
  vi.mocked(renderBase).mockReset().mockReturnValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(process.stdin, "isTTY", {
    configurable: true,
    value: originalStdinTty,
  });
  Object.defineProperty(process.stdout, "isTTY", {
    configurable: true,
    value: originalStdoutTty,
  });
  rmSync(root, { force: true, recursive: true });
  rmSync(bin, { force: true, recursive: true });
});

describe("kickoff migrate command", () => {
  it("prints help", async () => {
    expect(await run("--help")).toBe(0);
    expect(output()).toContain("Usage: kickoff migrate");
  });

  it("rejects an unknown option", async () => {
    expect(await run("--nope")).toBe(1);
    expect(errors()).toContain("kickoff migrate --help");
  });

  it("needs a package.json", async () => {
    expect(await run()).toBe(1);
    expect(errors()).toContain("No package.json");
  });

  it("rejects a --from that isn't a version", async () => {
    project();
    expect(await run("--from", "v1")).toBe(1);
    expect(errors()).toContain("--from must be a version");
  });

  it("refuses to run outside git, or with uncommitted changes, unless forced", async () => {
    write("package.json", "{}");
    expect(await run("--from", "1.4.0")).toBe(1);
    expect(errors()).toContain("isn't a git repo");

    project();
    write("README.md", "changed\n");
    expect(await run("--from", "1.4.0")).toBe(1);
    expect(errors()).toContain("uncommitted changes");
  });

  it("reports a broken manifest", async () => {
    project();
    write(MANIFEST_FILE, "{");
    expect(await run("--force")).toBe(1);
    expect(errors()).toContain("isn't valid JSON");

    write(MANIFEST_FILE, JSON.stringify({ answers: ANSWERS }));
    expect(await run("--force")).toBe(1);
    expect(errors()).toContain("has no version");

    write(MANIFEST_FILE, JSON.stringify({ answers: {}, version: "1.5.0" }));
    expect(await run("--force")).toBe(1);
    expect(errors()).toContain("has invalid answers");
  });

  it("takes --answers only when there's no manifest", async () => {
    project({ version: "1.5.0" });
    expect(await run("--answers", "answers.json")).toBe(1);
    expect(errors()).toContain("--answers is only for projects without");
  });

  it("asks for --from when there's no manifest", async () => {
    project();
    expect(await run()).toBe(1);
    expect(errors()).toContain("Pass --from <version>");
  });

  it("prints the detected answers and stops when it can't ask", async () => {
    project();
    expect(await run("--from", "1.4.0")).toBe(1);
    expect(output()).toContain('"projectName": "e2e-cursor-static"');
    expect(errors()).toContain("pass --answers <file>");
  });

  it("asks to confirm the detected answers in a terminal", async () => {
    project();
    setTty(true);
    vi.mocked(prompts).mockResolvedValueOnce({ ok: false });

    expect(await run("--from", "1.4.0", "--dry-run")).toBe(1);
    expect(errors()).toContain("Stopped without changing anything.");

    vi.mocked(prompts)
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ agent: "none" });
    expect(await run("--from", "1.4.0")).toBeNull();
    expect(existsSync(path.join(root, MANIFEST_FILE))).toBe(true);
  });

  it("lists the changes on a dry run without writing them", async () => {
    project({ version: "1.4.0" });

    expect(await run("--dry-run")).toBeNull();
    expect(errors()).toContain("Migrating from kickoff 1.4.0 to");
    expect(errors()).toContain("conflict");
    expect(errors()).toContain("Dry run: nothing was written.");
    expect(existsSync(path.join(root, "BRAND.md"))).toBe(false);
  });

  it("applies the changes and prints the agent prompt for conflicts", async () => {
    write("answers.json", JSON.stringify(ANSWERS));
    project();

    expect(
      await run(
        "--from",
        "1.4.0",
        "--answers",
        path.join(root, "answers.json"),
        "--agent",
        "none",
      ),
    ).toBeNull();
    expect(read("docs/handbook/css.md")).toContain("<<<<<<< this project");
    expect(existsSync(path.join(root, "BRAND.md"))).toBe(true);
    expect(output()).toContain("## Resolve conflicts");
    expect(output()).toContain("- `docs/handbook/css.md`");
    const manifest = JSON.parse(read(MANIFEST_FILE)) as { version: string };
    expect(manifest.version).toBe("1.7.0");
  });

  it("reports a bad answers file", async () => {
    project();
    expect(
      await run(
        "--from",
        "1.4.0",
        "--answers",
        path.join(root, "missing.json"),
      ),
    ).toBe(1);
    expect(errors()).toContain("Could not read or parse JSON");
  });

  it("uses the detected answers with --yes and starts the agent", async () => {
    project();
    const record = path.join(bin, "record");
    const agent = path.join(bin, "fake-agent");
    writeFileSync(
      agent,
      `#!/usr/bin/env bash\nprintf '%s\\n' "$@" > "${record}"\nexit 0\n`,
    );
    chmodSync(agent, 0o755);

    expect(await run("--from", "1.4.0", "--yes", "--agent", agent)).toBe(0);
    expect(readFileSync(record, "utf-8")).toContain(
      "kickoff just migrated this repo from version 1.4.0",
    );
  });

  it("says when there's nothing to do", async () => {
    project({ version: "1.7.0" });
    expect(await run()).toBeNull();
    expect(errors()).toContain("Already up to date");
  });

  it("treats a project from a dev build as current", async () => {
    project({ version: "0.0.0-development" });
    expect(await run()).toBeNull();
    expect(errors()).toContain("Already up to date");
  });

  it("refuses a project made by a newer kickoff", async () => {
    vi.mocked(getKickoffVersion).mockReturnValue("1.6.0");
    project({ version: "2.0.0" });
    expect(await run()).toBe(1);
    expect(errors()).toContain("newer than this kickoff");
  });

  it("finishes without an agent when nothing conflicts", async () => {
    vi.mocked(getKickoffVersion).mockReturnValue("1.5.2");
    project({ version: "1.5.1" });
    write(".gitignore", ".cursor/*\n!.cursor/hooks/\n");
    git("add", "-A");
    git("commit", "-qm", "gitignore");

    expect(await run()).toBeNull();
    expect(read(".gitignore")).toBe(
      ".cursor/*\n!.cursor/hooks/\n!.cursor/agents/\n!.cursor/skills/\n",
    );
    expect(output()).toBe("");
    expect(errors()).not.toContain("conflict markers");
  });

  it("merges edited files against the original release when it can fetch it", async () => {
    project({ version: "1.4.0" });
    vi.mocked(renderBase).mockReturnValue(
      new Map([
        ["docs/handbook/css.md", "# CSS\n\nThis project's own rules.\n"],
      ]),
    );

    expect(await run("--agent", "none")).toBeNull();
    expect(renderBase).toHaveBeenCalledWith("1.4.0", expect.any(Object));
    expect(errors()).toContain("Fetching kickoff 1.4.0");
    expect(read("docs/handbook/css.md")).not.toContain("<<<<<<<");
  });

  it("falls back to conflict markers when it can't fetch the release", async () => {
    project({ version: "1.4.0" });

    expect(await run("--agent", "none")).toBeNull();
    expect(errors()).toContain("Couldn't run kickoff 1.4.0");
    expect(read("docs/handbook/css.md")).toContain("<<<<<<< this project");
  });

  it("doesn't fetch anything with --offline", async () => {
    project({ version: "1.4.0" });

    expect(await run("--offline", "--agent", "none")).toBeNull();
    expect(renderBase).not.toHaveBeenCalled();
  });
});
