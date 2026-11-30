import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import type { ProjectAnswers } from "../types.js";

/** Puts a published kickoff release in `dir` and returns its package folder. */
export type FetchKickoff = (version: string, dir: string) => string | undefined;

const PACKAGE = "@nthoftype/kickoff";

// Downloads only kickoff's own tarball; nothing is installed.
const fetchFromNpm: FetchKickoff = (version, dir) => {
  const packed = spawnSync(
    "npm",
    ["pack", `${PACKAGE}@${version}`, "--silent"],
    {
      cwd: dir,
      encoding: "utf-8",
    },
  );
  const tarball = packed.stdout?.trim().split("\n").at(-1);

  if (packed.status !== 0 || !tarball) {
    return undefined;
  }

  const unpacked = spawnSync("tar", ["-xzf", tarball], { cwd: dir });
  return unpacked.status === 0 ? path.join(dir, "package") : undefined;
};

/** The folder of an installed package, found from this module. */
const packageDir = (name: string): string | undefined => {
  try {
    let dir = path.dirname(fileURLToPath(import.meta.resolve(name)));
    while (dir !== path.dirname(dir)) {
      const manifest = path.join(dir, "package.json");
      if (
        existsSync(manifest) &&
        (JSON.parse(readFileSync(manifest, "utf-8")) as { name?: string })
          .name === name
      ) {
        return dir;
      }
      dir = path.dirname(dir);
    }
  } catch {
    // Not installed.
  }
  return undefined;
};

// The old release runs on the dependencies this kickoff already has, so
// nothing new gets installed. Fails when it needs one this kickoff lacks.
const linkDependencies = (packageRoot: string): boolean => {
  const { dependencies = {} } = JSON.parse(
    readFileSync(path.join(packageRoot, "package.json"), "utf-8"),
  ) as { dependencies?: Record<string, string> };
  const modules = path.join(packageRoot, "node_modules");

  for (const name of Object.keys(dependencies)) {
    const target = packageDir(name);
    if (!target) {
      return false;
    }
    const link = path.join(modules, name);
    mkdirSync(path.dirname(link), { recursive: true });
    symlinkSync(target, link, "dir");
  }
  return true;
};

const readTree = (root: string): Map<string, string> => {
  const files = new Map<string, string>();

  for (const entry of readdirSync(root, {
    recursive: true,
    withFileTypes: true,
  })) {
    const file = path
      .relative(root, path.join(entry.parentPath, entry.name))
      .split(path.sep)
      .join("/");
    // Env files can hold secrets; kickoff never reads them.
    if (entry.isFile() && !/(^|\/)\.env/.test(file)) {
      files.set(file, readFileSync(path.join(root, file), "utf-8"));
    }
  }
  return files;
};

/**
 * What kickoff `version` wrote for these answers: the base for a three-way
 * merge. Runs that release's CLI from its npm tarball into a temp folder.
 * Undefined when it can't (offline, a dev build, or a release that needs
 * something this kickoff doesn't have).
 */
export const renderBase = (
  version: string,
  answers: ProjectAnswers,
  fetchKickoff: FetchKickoff = fetchFromNpm,
): Map<string, string> | undefined => {
  const dir = mkdtempSync(path.join(tmpdir(), "kickoff-base-"));

  try {
    const packageRoot = fetchKickoff(version, dir);
    if (!packageRoot || !linkDependencies(packageRoot)) {
      return undefined;
    }

    const out = path.join(dir, "out");
    const answersFile = path.join(dir, "answers.json");
    const given: Record<string, unknown> = { ...answers, useCurrentDir: true };

    // Older releases reject answer keys added later; drop them one at a time.
    for (let attempt = 0; attempt < 20; attempt += 1) {
      rmSync(out, { force: true, recursive: true });
      mkdirSync(out);
      writeFileSync(answersFile, JSON.stringify(given));

      const result = spawnSync(
        process.execPath,
        [
          path.join(packageRoot, "dist/index.js"),
          "--answers",
          answersFile,
          "--no-refresh",
        ],
        { cwd: out, encoding: "utf-8" },
      );
      if (result.status === 0) {
        return readTree(out);
      }

      const unknown = `${result.stdout}${result.stderr}`.match(
        /Unknown field: (\w+)/,
      )?.[1];
      if (!unknown || !(unknown in given)) {
        return undefined;
      }
      delete given[unknown];
    }
    return undefined;
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};
