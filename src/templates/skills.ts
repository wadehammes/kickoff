import type { ProjectAnswers } from "../types.js";
import { getCms } from "./cms/index.js";
import { getAgentDir, usesPlaywright } from "./config.js";
import { getReviewers } from "./reviewers.js";

/**
 * A repeatable workflow the agent loads only when a task matches its
 * description. Its body costs nothing until then, so it can carry the full
 * checklist that the always-loaded context only points to.
 */
type Skill = {
  content: string;
  name: string;
  /** One line for the handbook's list of skills. */
  summary: string;
};

const getCreateComponentSkill = (a: ProjectAnswers): Skill => {
  const cms = getCms(a);
  const reviewers = getReviewers(a).map((reviewer) => `\`${reviewer.name}\``);
  const readFirst = [
    ["docs/handbook/components.md", "the component folder and the scaffold"],
    ["docs/handbook/react.md", "how components are written"],
    ["docs/handbook/css.md", "how they're styled"],
    ["docs/handbook/testing.md", "page objects, specs, and factories"],
    ...(cms
      ? [
          [
            `docs/handbook/${cms.handbook.file}`,
            `how ${cms.name} content reaches components`,
          ],
        ]
      : []),
  ];
  const description = `Build a new component or page section, after checking whether an existing one already covers it. Reuses or extends what's there when it can, scaffolds new components with pnpm scaffold, ${cms ? `wires ${cms.name} content in, ` : ""}writes the page object and spec, and runs the read-only reviewers before finishing. Use when asked for a new component, section, or block, or whether the site already has one that fits a design.`;

  return {
    content: `---
name: create-component
description: ${description}
---

# Create a component

The components that exist decide whether anything needs building. The handbook decides how it's built. The reviewers check it before you finish.

## Read these first

${readFirst.map(([file, why]) => `- \`${file}\`: ${why}`).join("\n")}

## 1. Check what exists

Answer this before writing code. Two components that draw the same thing cost twice the upkeep, and the next person has to guess which to use.

- \`src/components/\`: one folder per component. Read the two or three closest to the request.
- \`src/ui/\`: headless primitives built on Base UI.
${cms ? `- ${cms.componentSkill.inventory}\n` : ""}
Compare by layout first (a heading over a grid of cards, media beside text, a list), then props, behavior (client state like tabs or a carousel), and purpose. Ignore the copy: a heading with three cards is the same component whatever the cards say.

| Decision | When | Next |
| --- | --- | --- |
| **Reuse** | An existing component draws it, maybe with different props | Stop. Say which component and which props to use |
| **Extend** | One covers most of it and stays clear with an optional prop or variant | Steps 2–5 on its folder. New props are optional and default to today's look, so every existing use renders exactly as before |
| **New** | Nothing covers the layout, the behavior differs, or extending would muddle the existing one | Steps 2–5 in full |

When two choices both fit, ask the engineer instead of picking.

## 2. Build it

1. For a new component, run \`pnpm scaffold <Name>\` (PascalCase). Don't create the folder by hand.
2. Write the component the way \`react.md\` and \`components.md\` describe: an arrow function with typed props, named and default exports, and a \`data-testid="rh<Name>"\` root.
3. Style it in \`<Name>.module.css\` the way \`css.md\` describes.
4. Text a visitor reads goes in \`src/copy/\`, not in the component.
${
  cms
    ? `
### When editors place it from ${cms.name}

These steps come first, and override the ones above where they differ:

${cms.componentSkill.steps.map((step, index) => `${index + 1}. ${step}`).join("\n")}
`
    : ""
}
## 3. Test it

- Write the page object (\`<Name>.po.tsx\`) and spec (\`<Name>.spec.tsx\`) the way \`testing.md\` describes, with test data from a factory in \`src/tests/factories/\`.
- Run the spec with \`pnpm test:file <path>\`.
${usesPlaywright(a) ? "- If a visitor sees it, add a check to the Playwright suite in `e2e/`.\n" : ""}
## 4. Review it

Run ${reviewers.join(" and ")} in parallel on the files you changed, from \`${getAgentDir(a)}/agents/\`. Fix every finding, then run \`pnpm lint:all\`. If the component needed a pattern the handbook doesn't describe, follow \`AGENTS.md\` on updating the handbook.

## 5. Report

Tell the engineer:

- the decision from step 1, and why
- the files you added or changed
- what the reviewers found, and what you fixed
- anything left for them${cms ? `, like a change to the ${cms.name} model` : ""}
`,
    name: "create-component",
    summary:
      "a new component or section. Checks whether one already exists first, and runs the reviewers at the end",
  };
};

export const getSkills = (a: ProjectAnswers): Skill[] => [
  getCreateComponentSkill(a),
];

/** Each skill's path and contents, for the project's agent tooling. */
export const getSkillFiles = (
  a: ProjectAnswers,
): (readonly [path: string, content: string])[] =>
  getSkills(a).map((skill) => [
    `${getAgentDir(a)}/skills/${skill.name}/SKILL.md`,
    skill.content,
  ]);
