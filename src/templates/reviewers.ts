import type { ProjectAnswers } from "../types.js";
import { getCms } from "./cms/index.js";
import { getAgentDir, getBaseBranch } from "./config.js";

/**
 * A read-only subagent with a fixed checklist. It doesn't see the conversation
 * that started it, so it reads `readFirst` before anything else, and it returns
 * a short verdict instead of the files it read, which keeps the caller's context
 * small.
 */
export type Reviewer = {
  name: string;
  /** What the parent agent reads to decide when to hand work to it. */
  description: string;
  /** The changes it covers, as a phrase for the handbook and /handbook-review. */
  handOff: string;
  /** Repo paths the reviewer reads before it looks at any code. */
  readFirst: readonly (readonly [path: string, why: string])[];
  /** What the reviewer looks at, when the caller names no files. */
  scope: string;
  checks: readonly string[];
};

const getStylingReviewer = (): Reviewer => ({
  checks: [
    "**CSS Modules**: styles live in a `<Name>.module.css` next to the component and are read through the `styles` object. No new global classes, and no inline `style` objects except a custom property set at render time.",
    "**Alphabetized properties** in every rule block.",
    "**No `margin-top`.** Space siblings with flexbox or grid `gap`.",
    "**Mobile-first media queries**: base styles are for mobile, and `@media (min-width: …)` is nested inside the rule it changes. No top-level `@media` and no `@custom-media`.",
    "**Shallow nesting**: one level for structure. A block with many nested rules becomes separate top-level rules.",
    "**Design tokens**: colors, spacing, and fonts use the custom properties in `src/styles/variables.css` when one fits, not raw values. A custom property set at render time is declared `--name: initial;` in the same file. Font variables from `localFont` are registered in `src/styles/runtime-variables.json`, not declared in CSS.",
    "**`classNames` for combined classes**: `classNames(styles.a, { [styles.b]: isOpen })`, never template literals, `&&`, or ternaries that return class strings.",
    "**Recipes from `DESIGN.md`**: buttons, links, cards, type, and layout follow its recipes, and the code meets its do's and don'ts (contrast, focus states, `prefers-reduced-motion`). A component that departs from a recipe without a stated reason is a finding. Skip sections still marked `<…>`.",
    "**No comments** added to CSS.",
    "**Stylelint**: run `pnpm lint:css` (no `--fix`) and report each error as a finding.",
  ],
  description:
    "Read-only reviewer for CSS modules and design tokens. Checks changed styles against docs/handbook/css.md: alphabetized properties, no margin-top, mobile-first nested media queries, tokens from variables.css, and classNames for combined classes. Use after changing .module.css files or variables.css, and from /handbook-review.",
  handOff: "CSS modules and design tokens",
  name: "styling-reviewer",
  readFirst: [
    ["docs/handbook/css.md", "the CSS rules"],
    [
      "docs/handbook/react.md",
      "how components combine class names with `classNames`",
    ],
    [
      "DESIGN.md",
      "what each token is for, the type scale, and component recipes",
    ],
    ["src/styles/variables.css", "the design tokens that exist"],
  ],
  scope:
    "the changed `.css` files, plus the components that import the changed modules",
});

const getCmsReviewer = (a: ProjectAnswers): Reviewer | undefined => {
  const cms = getCms(a);

  if (!cms) {
    return undefined;
  }

  return {
    checks: cms.reviewer.checks,
    description: cms.reviewer.description,
    handOff: `${cms.name} code (${[cms.dir, ...cms.indexComponentDirs]
      .map((dir) => `\`${dir}/\``)
      .join(", ")})`,
    name: `${cms.id}-reviewer`,
    readFirst: [
      [
        `docs/handbook/${cms.handbook.file}`,
        `how this project uses ${cms.name}`,
      ],
      [
        "docs/handbook/conventions.md",
        "the TypeScript rules every file follows",
      ],
    ],
    scope: `the changed files under ${[cms.dir, ...cms.indexComponentDirs]
      .map((dir) => `\`${dir}/\``)
      .join(" and ")}, plus the pages and components that use them`,
  };
};

export const getReviewers = (a: ProjectAnswers): Reviewer[] =>
  [getStylingReviewer(), getCmsReviewer(a)].filter(
    (reviewer): reviewer is Reviewer => reviewer !== undefined,
  );

// Claude Code limits tools by name; Cursor has a single readonly switch.
const getFrontmatter = (a: ProjectAnswers, reviewer: Reviewer): string =>
  [
    "---",
    `name: ${reviewer.name}`,
    `description: ${JSON.stringify(reviewer.description)}`,
    ...(a.agentTooling === "claude"
      ? [
          "tools: Read, Grep, Glob, Bash",
          "disallowedTools: Agent, Edit, Write, NotebookEdit",
        ]
      : ["readonly: true"]),
    "model: inherit",
    "---",
  ].join("\n");

const getReviewerContent = (a: ProjectAnswers, reviewer: Reviewer): string =>
  `${getFrontmatter(a, reviewer)}

You review changes in this repo against its handbook. You never edit files.

## Read these first

You don't see the conversation that started you, so read these before any code:

${reviewer.readFirst.map(([file, why]) => `- \`${file}\`: ${why}`).join("\n")}

When a rule below and the handbook disagree, the handbook wins. If a heading has moved, search the page for the topic.

## What to check

Review the files the caller names. If it names none, list this branch's changes with \`git diff --name-only $(git merge-base HEAD ${getBaseBranch(a)})\` and review ${reviewer.scope}. Report only problems on changed lines.

${reviewer.checks.map((check, index) => `${index + 1}. ${check}`).join("\n")}

## Output

Return only this:

- **Verdict:** PASS or ISSUES FOUND
- **Findings:** one per line, as \`severity · file:line · rule · fix\` (severity is high, medium, or low)
`;

/** Each reviewer's path and contents, for the project's agent tooling. */
export const getReviewerFiles = (
  a: ProjectAnswers,
): (readonly [path: string, content: string])[] =>
  getReviewers(a).map((reviewer) => [
    `${getAgentDir(a)}/agents/${reviewer.name}.md`,
    getReviewerContent(a, reviewer),
  ]);
