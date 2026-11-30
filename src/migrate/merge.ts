import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export type MergeResult = { conflicts: boolean; content: string };

/**
 * A three-way merge of the project's copy and kickoff's new copy against what
 * kickoff originally wrote, with `git merge-file`. Changes on one side apply
 * cleanly; only lines both sides changed get conflict markers, labelled like
 * the two-way ones. Undefined when git can't run.
 */
export const mergeThreeWay = (
  ours: string,
  base: string,
  theirs: string,
  version: string,
): MergeResult | undefined => {
  const dir = mkdtempSync(path.join(tmpdir(), "kickoff-merge-"));

  try {
    const files = { base, ours, theirs };
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(path.join(dir, name), content);
    }
    const result = spawnSync(
      "git",
      [
        "merge-file",
        "-p",
        "-L",
        "this project",
        "-L",
        "kickoff (original)",
        "-L",
        `kickoff ${version}`,
        "ours",
        "base",
        "theirs",
      ],
      { cwd: dir, encoding: "utf-8" },
    );

    // git merge-file exits with the number of conflicts, or 255 on an error.
    if (result.error || result.status === null || result.status > 127) {
      return undefined;
    }

    return { conflicts: result.status > 0, content: result.stdout };
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};
