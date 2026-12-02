import {
  FORMAT_BIOME_HOOK,
  LINT_HANDBOOK_EDIT_HOOK,
} from "../templates/agents.js";
import { BIOME_PLUGIN_DIR, BIOME_PLUGIN_TEST } from "../templates/biome.js";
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
  {
    summary:
      "Biome plugins check the handbook rules the regex hooks used to, for people and agents alike",
    steps: (a) => {
      const dir = getAgentDir(a);
      const replaced = "Biome checks this rule now";

      return [
        { kind: "update", path: `${dir}/commands/handbook-review.md` },
        { kind: "create", path: `${BIOME_PLUGIN_DIR}/` },
        { kind: "update", path: "biome.json" },
        { kind: "create", path: `${dir}/hooks/${LINT_HANDBOOK_EDIT_HOOK}` },
        { kind: "update", path: ".claude/settings.json" },
        { kind: "update", path: ".cursor/hooks.json" },
        { kind: "update", path: `${dir}/hooks/README.md` },
        { kind: "update", path: ".cursor/hooks/_stop_checks.sh" },
        { kind: "update", path: ".cursor/hooks/session-stop-checks.sh" },
        { kind: "update", path: "knip.json" },
        { kind: "update", path: "vitest.config.ts" },
        { kind: "update", path: "README.md" },
        { kind: "update", path: ".github/workflows/ci.yml" },
        { kind: "update", path: ".claude/hooks/handbook-drift-check.mjs" },
        {
          apply: (current) => {
            if (current.includes('"test:biome-plugins"')) {
              return current;
            }
            const scripts = current.match(/"scripts": \{\n(\s*)/);
            return scripts
              ? current.replace(
                  scripts[0],
                  `${scripts[0]}"test:biome-plugins": "node --test ${BIOME_PLUGIN_TEST}",\n${scripts[1]}`,
                )
              : undefined;
          },
          describe: `Add a \`test:biome-plugins\` script, \`node --test ${BIOME_PLUGIN_TEST}\`.`,
          kind: "transform",
          path: "package.json",
        },
        ...[
          "agent-workflow",
          "conventions",
          "factories",
          "glossary",
          "non-negotiables",
          "platform",
          "react",
          "testing",
        ].map((page) => ({
          kind: "update" as const,
          path: `docs/handbook/${page}.md`,
        })),
        ...[
          "block-barrel-files.sh",
          "block-custom-media.sh",
          "block-margin-top.sh",
          "block-placeholder-names.sh",
          "block-toplevel-media.sh",
          "enforce-factory-location.sh",
          ...(a.agentTooling === "cursor"
            ? [
                "block-query-hook-mocks.sh",
                "enforce-handbook-edit.sh",
                "handbook-test-drift-check.sh",
              ]
            : []),
        ].map((script) => ({
          kind: "remove" as const,
          path: `${dir}/hooks/${script}`,
          why: replaced,
        })),
        ...[
          "src/tests/utils/handbookEditGuard.ts",
          "src/tests/utils/handbookEditGuard.spec.ts",
          "src/tests/utils/handbookTestRules.ts",
          "src/tests/utils/handbookTestRules.spec.ts",
          "scripts/cursor-handbook-guard.runner.spec.ts",
        ].map((file) => ({
          kind: "remove" as const,
          path: file,
          why: `${replaced}, through the plugins in ${BIOME_PLUGIN_DIR}/`,
        })),
        {
          describe: `Run \`pnpm lint\`. The plugins in \`${BIOME_PLUGIN_DIR}/\` report handbook rules as errors, so code written before this upgrade may break some. Fix each one; its message links to the handbook section.`,
          kind: "task",
        },
      ];
    },
    version: "1.7.0",
  },
  {
    summary:
      "Biome formats each agent edit and checks more rules (a11y, `&&` renders, `any`, TanStack Query, promises, and tests), and the handbook covers Base UI variants and states, form control refs, and lists that must match",
    steps: (a) => {
      const dir = getAgentDir(a);

      return [
        { kind: "update", path: "biome.json" },
        { kind: "create", path: `${BIOME_PLUGIN_DIR}/` },
        { kind: "create", path: `${dir}/hooks/${FORMAT_BIOME_HOOK}` },
        { kind: "update", path: `${dir}/hooks/${LINT_HANDBOOK_EDIT_HOOK}` },
        { kind: "update", path: ".claude/settings.json" },
        { kind: "update", path: ".cursor/hooks.json" },
        { kind: "update", path: `${dir}/hooks/README.md` },
        { kind: "update", path: "README.md" },
        ...["css", "platform", "react", "testing"].map((page) => ({
          kind: "update" as const,
          path: `docs/handbook/${page}.md`,
        })),
        { kind: "update", path: `${dir}/skills/create-component/SKILL.md` },
        {
          describe:
            "Run `pnpm lint`. Biome now checks accessible markup, `&&` renders, `any`, TanStack Query, floating promises, `useQuery` outside src/hooks/, `fireEvent`, and tests left on `.only` or `.skip`, so code written before this upgrade may break some. Fix each one, or turn a rule off in biome.json if the project has a reason to.",
          kind: "task",
        },
      ];
    },
    version: "1.8.0",
  },
  {
    summary:
      "`make release` finds the release run right away, instead of waiting on GitHub's filtered run search",
    steps: () => [{ kind: "update", path: "scripts/watch-release.sh" }],
    version: "1.8.1",
  },
];
