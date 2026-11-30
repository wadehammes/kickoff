import type { ProjectAnswers } from "../types.js";

/**
 * One change a migration makes. Paths are relative to the project root; a path
 * ending in "/" means every file kickoff now writes under that folder.
 *
 * - `create`: a file kickoff started writing. Added when missing; if the
 *   project already has a different file there, it gets conflict markers.
 * - `update`: a file kickoff wrote before and has changed. Replaced when the
 *   project's copy is still the one kickoff wrote (its hash matches
 *   `.kickoff.json`); otherwise it gets conflict markers. Skipped when the
 *   project deleted it.
 * - `move`: a file kickoff renamed. Moved when the destination doesn't exist.
 * - `remove`: a file kickoff stopped writing. Deleted when the project's copy
 *   is still the one kickoff wrote; otherwise left alone, with a task saying
 *   `why` so the engineer can decide.
 * - `transform`: an edit that works on the project's own copy, edited or not.
 *   `apply` returns the new content, the same content when there's nothing to
 *   do, or undefined when it can't tell; then `describe` goes to the agent.
 * - `task`: a change only an agent can make, such as merging new handbook
 *   guidance into a page the project has rewritten.
 */
export type MigrationStep =
  | { kind: "create"; path: string }
  | { kind: "update"; path: string }
  | { kind: "move"; from: string; to: string }
  | { kind: "remove"; path: string; why: string }
  | {
      kind: "transform";
      path: string;
      describe: string;
      apply: (current: string) => string | undefined;
    }
  | { kind: "task"; describe: string };

export type Migration = {
  /** The kickoff release that made these changes. */
  version: string;
  /** One line on what changed, shown before the steps run. */
  summary: string;
  steps: (a: ProjectAnswers) => MigrationStep[];
};
