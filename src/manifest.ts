import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ProjectAnswers } from "./types.js";
import { validateProjectAnswers } from "./validateAnswers.js";

/**
 * `.kickoff.json` in a generated project: the kickoff version that last wrote
 * it, the answers it was made with, and a hash of each file as kickoff wrote
 * it. `kickoff migrate` reads it to know which migrations to run and whether a
 * file is still kickoff's (safe to replace) or has been edited.
 */
export const MANIFEST_FILE = ".kickoff.json";

export type KickoffManifest = {
  version: string;
  answers: ProjectAnswers;
  files: Record<string, string>;
};

export const getKickoffVersion = (): string =>
  (
    JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf-8"),
    ) as { version: string }
  ).version;

export const hashContent = (content: string): string =>
  createHash("sha256").update(content).digest("hex").slice(0, 16);

export const serializeManifest = ({
  answers,
  files,
  version,
}: KickoffManifest): string =>
  `${JSON.stringify(
    {
      version,
      answers,
      files: Object.fromEntries(
        Object.entries(files).sort(([a], [b]) => a.localeCompare(b)),
      ),
    },
    null,
    2,
  )}\n`;

/** The project's manifest; undefined when it has none, or an error message. */
export const readManifest = (
  root: string,
): KickoffManifest | string | undefined => {
  const file = path.join(root, MANIFEST_FILE);

  if (!existsSync(file)) {
    return undefined;
  }

  let raw: unknown;

  try {
    raw = JSON.parse(readFileSync(file, "utf-8"));
  } catch {
    return `${MANIFEST_FILE} isn't valid JSON`;
  }

  const { answers, files, version } = (raw ?? {}) as Record<string, unknown>;

  if (typeof version !== "string") {
    return `${MANIFEST_FILE} has no version`;
  }

  const validated = validateProjectAnswers(answers);

  if (typeof validated === "string") {
    return `${MANIFEST_FILE} has invalid answers: ${validated}`;
  }

  return {
    answers: validated,
    files:
      typeof files === "object" && files !== null
        ? Object.fromEntries(
            Object.entries(files).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          )
        : {},
    version,
  };
};
