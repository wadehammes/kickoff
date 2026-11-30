import { getAgentDir } from "../templates/config.js";
import type { Migration } from "./types.js";

/**
 * Adds `!dir/folder/` lines after the last line that already re-includes
 * something in `dir`, when the file ignores `dir/*` and lacks them.
 */
const unignore = (
  gitignore: string,
  dir: string,
  folders: string[],
): string => {
  const lines = gitignore.split("\n");
  if (!lines.includes(`${dir}/*`)) {
    return gitignore;
  }
  const missing = folders
    .map((folder) => `!${dir}/${folder}/`)
    .filter((line) => !lines.includes(line));
  const at = lines.reduce(
    (found, line, index) => (line.startsWith(`!${dir}/`) ? index : found),
    lines.indexOf(`${dir}/*`),
  );

  return missing.length === 0
    ? gitignore
    : [...lines.slice(0, at + 1), ...missing, ...lines.slice(at + 1)].join(
        "\n",
      );
};

/**
 * Every change a kickoff release made to files it had already written, oldest
 * first. `kickoff migrate` runs the ones newer than the project's version.
 * A release that changes a template for existing projects adds an entry here;
 * paths kickoff doesn't write for a project's answers are skipped.
 */
export const MIGRATIONS: Migration[] = [
  {
    summary:
      "AGENTS.md holds the agent instructions (CLAUDE.md imports it), and BRAND.md, DESIGN.md, read-only reviewers, and skills arrive",
    steps: (a) => {
      const dir = getAgentDir(a);

      return [
        { from: "CLAUDE.md", kind: "move", to: "AGENTS.md" },
        { kind: "update", path: "AGENTS.md" },
        { kind: "create", path: "CLAUDE.md" },
        { kind: "create", path: "BRAND.md" },
        { kind: "create", path: "DESIGN.md" },
        { kind: "create", path: `${dir}/agents/` },
        { kind: "create", path: `${dir}/skills/` },
        { kind: "update", path: `${dir}/commands/handbook-review.md` },
        ...(a.agentTooling === "claude"
          ? ["hooks/handbook-drift-check.mjs", "hooks/handbook-sync-nudge.sh"]
          : [
              "hooks/_stop_checks.sh",
              "hooks/handbook-drift-check.sh",
              "hooks/handbook-sync-nudge.sh",
              "rules/handbook.mdc",
            ]
        ).map((file) => ({ kind: "update" as const, path: `${dir}/${file}` })),
        { kind: "update", path: ".github/labeler.yml" },
        { kind: "update", path: ".github/CODEOWNERS" },
        { kind: "update", path: ".github/workflows/claude-fix.yml" },
        { kind: "update", path: ".github/workflows/claude-review.yml" },
        { kind: "update", path: "docs/handbook/agent-workflow.md" },
        { kind: "update", path: "docs/handbook/css.md" },
        { kind: "update", path: "docs/handbook/decisions.md" },
        { kind: "update", path: "docs/handbook/llms.md" },
        { kind: "update", path: "docs/handbook/platform.md" },
        {
          describe:
            "Any doc, hook, or script in this repo that still points agents at CLAUDE.md for instructions should point at AGENTS.md; CLAUDE.md only imports it now.",
          kind: "task",
        },
      ];
    },
    version: "1.5.0",
  },
  {
    summary:
      "Reviewer and skill descriptions are quoted, so their frontmatter is valid YAML and agents can find them by name",
    steps: (a) => {
      const dir = getAgentDir(a);
      // Only inside the frontmatter, and only a plain (unquoted) value.
      const quote = (current: string) => {
        const end = current.indexOf("\n---", 3);

        if (!current.startsWith("---\n") || end === -1) {
          return current;
        }

        return `${current
          .slice(0, end)
          .replace(
            /^description: (?!["'>|])(.+)$/m,
            (_, description: string) =>
              `description: ${JSON.stringify(description.trim())}`,
          )}${current.slice(end)}`;
      };

      return [`${dir}/agents/`, `${dir}/skills/`].map((path) => ({
        apply: quote,
        describe: "Quote the `description:` value in the frontmatter.",
        kind: "transform" as const,
        path,
      }));
    },
    version: "1.5.1",
  },
  {
    summary:
      ".gitignore stops ignoring the reviewers and skills, and .kickoff.json records the project for later migrations",
    steps: () => [
      { kind: "update", path: "docs/handbook/platform.md" },
      {
        apply: (current) =>
          [".cursor", ".claude"].reduce(
            (gitignore, dir) => unignore(gitignore, dir, ["agents", "skills"]),
            current,
          ),
        describe:
          "Make sure git tracks the agents/ and skills/ folders in the agent tooling folder.",
        kind: "transform",
        path: ".gitignore",
      },
    ],
    version: "1.5.2",
  },
  {
    summary:
      "/handbook-review reads diffs instead of whole files, runs knip, and reports each finding with why it matters",
    steps: (a) => [
      { kind: "update", path: `${getAgentDir(a)}/commands/handbook-review.md` },
    ],
    version: "1.6.0",
  },
];
