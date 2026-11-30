import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { RenderedFile } from "../generator.js";
import {
  hashContent,
  type KickoffManifest,
  MANIFEST_FILE,
  serializeManifest,
} from "../manifest.js";
import type { ProjectAnswers } from "../types.js";
import { withConflictMarkers } from "./markers.js";
import { mergeThreeWay } from "./merge.js";
import { MIGRATIONS } from "./migrations.js";
import type { Migration, MigrationStep } from "./types.js";

export type MigrationOutcome = {
  path: string;
  result:
    | "created"
    | "updated"
    | "merged"
    | "moved"
    | "removed"
    | "kept"
    | "transformed"
    | "conflict"
    | "skipped";
  note?: string;
};

export type MigrationPlan = {
  /** New content for each path, or null to delete it. */
  changes: Map<string, { content: string; executable: boolean } | null>;
  /** Files that now hold conflict markers. */
  conflicts: string[];
  manifest: KickoffManifest;
  migrations: Migration[];
  outcomes: MigrationOutcome[];
  /** Changes left for an agent. */
  tasks: string[];
};

const parseVersion = (version: string): number[] =>
  (version.split("-")[0] ?? "").split(".").map((part) => Number(part) || 0);

/** Negative when a is older than b, positive when newer, 0 when equal. */
export const compareVersions = (a: string, b: string): number => {
  const [left, right] = [parseVersion(a), parseVersion(b)];

  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
};

export const isVersion = (value: string): boolean =>
  /^\d+\.\d+\.\d+$/.test(value);

/** The migrations from releases after `from`, oldest first. */
/**
 * The migrations newer than `from`, up to and including `to` when given,
 * oldest first. The cap keeps .kickoff.json honest: a project recorded at `to`
 * has had exactly the migrations up to `to`.
 */
export const pendingMigrations = (
  from: string,
  to?: string,
  migrations: Migration[] = MIGRATIONS,
): Migration[] =>
  migrations
    .filter(
      (migration) =>
        compareVersions(migration.version, from) > 0 &&
        (to === undefined || compareVersions(migration.version, to) <= 0),
    )
    .sort((a, b) => compareVersions(a.version, b.version));

const listDiskFiles = (root: string, dir: string): string[] => {
  const full = path.join(root, dir);

  if (!existsSync(full) || !statSync(full).isDirectory()) {
    return [];
  }

  return readdirSync(full, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(root, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    );
};

type PlanInput = {
  answers: ProjectAnswers;
  /**
   * What the project's kickoff version originally wrote, by path. With it,
   * edited files get a three-way merge; without it, two-way conflict markers.
   */
  base?: Map<string, string>;
  /** Hashes of files as kickoff last wrote them (from .kickoff.json). */
  files: Record<string, string>;
  migrations: Migration[];
  rendered: Map<string, RenderedFile>;
  root: string;
  toVersion: string;
};

/** Works out every change without touching the disk. */
export const planMigration = ({
  answers,
  base,
  files,
  migrations,
  rendered,
  root,
  toVersion,
}: PlanInput): MigrationPlan => {
  const changes: MigrationPlan["changes"] = new Map();
  const outcomes: MigrationOutcome[] = [];
  const conflicts: string[] = [];
  const tasks: string[] = [];
  const hashes = { ...files };
  const handled = new Set<string>();
  // A moved file's original is the one at its old path.
  const originalPath = new Map<string, string>();

  const read = (file: string): string | undefined => {
    if (changes.has(file)) {
      return changes.get(file)?.content;
    }
    const full = path.join(root, file);
    return existsSync(full) && statSync(full).isFile()
      ? readFileSync(full, "utf-8")
      : undefined;
  };

  const expandRendered = (file: string): string[] =>
    file.endsWith("/")
      ? [...rendered.keys()].filter((key) => key.startsWith(file)).sort()
      : rendered.has(file)
        ? [file]
        : [];

  const expandProject = (file: string): string[] =>
    file.endsWith("/")
      ? [
          ...new Set([
            ...listDiskFiles(root, file),
            ...[...changes.keys()].filter((key) => key.startsWith(file)),
          ]),
        ]
          .filter((key) => key.endsWith(".md") && read(key) !== undefined)
          .sort()
      : [file];

  const conflict = (file: string, current: string, next: RenderedFile) => {
    changes.set(file, {
      content: withConflictMarkers(current, next.content, toVersion),
      executable: next.executable,
    });
    hashes[file] = hashContent(next.content);
    conflicts.push(file);
    outcomes.push({ path: file, result: "conflict" });
  };

  const write = (
    file: string,
    next: RenderedFile,
    result: MigrationOutcome["result"],
  ) => {
    changes.set(file, next);
    hashes[file] = hashContent(next.content);
    outcomes.push({ path: file, result });
  };

  // The project's copy differs from kickoff's new one: replace it if it's
  // still kickoff's, merge it if we know the original, or mark it.
  const reconcile = (file: string, current: string, next: RenderedFile) => {
    const original = base?.get(originalPath.get(file) ?? file);

    if (files[file] === hashContent(current) || original === current) {
      write(file, next, "updated");
      return;
    }

    const merged =
      original === undefined
        ? undefined
        : mergeThreeWay(current, original, next.content, toVersion);

    if (merged === undefined) {
      conflict(file, current, next);
      return;
    }

    changes.set(file, { content: merged.content, executable: next.executable });
    hashes[file] = hashContent(next.content);
    if (merged.conflicts) {
      conflicts.push(file);
    }
    outcomes.push({
      path: file,
      result: merged.conflicts ? "conflict" : "merged",
    });
  };

  const run = (step: MigrationStep) => {
    switch (step.kind) {
      case "create":
        for (const file of expandRendered(step.path)) {
          if (handled.has(file)) {
            continue;
          }
          handled.add(file);
          const next = rendered.get(file) as RenderedFile;
          const current = read(file);
          if (current === undefined) {
            write(file, next, "created");
          } else if (current !== next.content) {
            reconcile(file, current, next);
          }
        }
        return;
      case "update":
        for (const file of expandRendered(step.path)) {
          if (handled.has(file)) {
            continue;
          }
          handled.add(file);
          const next = rendered.get(file) as RenderedFile;
          const current = read(file);
          if (current === undefined) {
            outcomes.push({
              note: "removed from this project",
              path: file,
              result: "skipped",
            });
          } else if (current === next.content) {
            hashes[file] = hashContent(current);
          } else {
            reconcile(file, current, next);
          }
        }
        return;
      case "move": {
        const current = read(step.from);
        // Gone, or already what kickoff writes there now.
        if (
          current === undefined ||
          current === rendered.get(step.from)?.content
        ) {
          return;
        }
        if (read(step.to) !== undefined) {
          tasks.push(
            `Merge what's still useful from \`${step.from}\` into \`${step.to}\`; kickoff moved it there in a later release.`,
          );
          outcomes.push({
            note: `${step.to} already exists`,
            path: step.from,
            result: "skipped",
          });
          return;
        }
        changes.set(step.to, { content: current, executable: false });
        changes.set(step.from, null);
        originalPath.set(step.to, step.from);
        delete hashes[step.from];
        outcomes.push({
          note: `to ${step.to}`,
          path: step.from,
          result: "moved",
        });
        return;
      }
      case "remove": {
        const current = read(step.path);
        if (current === undefined) {
          return;
        }
        if (
          files[step.path] === hashContent(current) ||
          base?.get(step.path) === current
        ) {
          changes.set(step.path, null);
          delete hashes[step.path];
          outcomes.push({ path: step.path, result: "removed" });
          return;
        }
        tasks.push(
          `\`${step.path}\`: kickoff no longer writes this file (${step.why}). This project changed it, so delete it unless something here still uses it.`,
        );
        outcomes.push({ note: "edited here", path: step.path, result: "kept" });
        return;
      }
      case "transform":
        for (const file of expandProject(step.path)) {
          const current = read(file);
          if (current === undefined) {
            continue;
          }
          const next = step.apply(current);
          if (next === undefined) {
            tasks.push(`\`${file}\`: ${step.describe}`);
          } else if (next !== current) {
            changes.set(file, { content: next, executable: false });
            outcomes.push({ path: file, result: "transformed" });
          }
        }
        return;
      case "task":
        tasks.push(step.describe);
        return;
    }
  };

  for (const migration of migrations) {
    for (const step of migration.steps(answers)) {
      run(step);
    }
  }

  // Files that match kickoff's copy are kickoff's again, so a later
  // migration can replace them without asking.
  for (const [file, { content }] of rendered) {
    if (read(file) === content) {
      hashes[file] = hashContent(content);
    }
  }

  return {
    changes,
    conflicts,
    manifest: { answers, files: hashes, version: toVersion },
    migrations,
    outcomes,
    tasks,
  };
};

/** Writes the plan's changes and the updated .kickoff.json. */
export const applyMigration = (root: string, plan: MigrationPlan): void => {
  for (const [file, change] of plan.changes) {
    const full = path.join(root, file);

    if (change === null) {
      rmSync(full, { force: true });
      continue;
    }

    const isNew = !existsSync(full);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, change.content, "utf-8");
    if (isNew && change.executable) {
      chmodSync(full, 0o755);
    }
  }

  writeFileSync(
    path.join(root, MANIFEST_FILE),
    serializeManifest(plan.manifest),
    "utf-8",
  );
};
