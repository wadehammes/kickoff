import type { ProjectAnswers } from "../types.js";
import { BRAND_TEMPLATE_MARKER } from "./brand.js";
import { getCms } from "./cms/index.js";
import { getAgentDir, usesPlaywright } from "./config.js";
import { DESIGN_TEMPLATE_MARKER } from "./design.js";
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
    ["BRAND.md", "what the site says and how it sounds"],
    ["DESIGN.md", "how it looks: tokens, type, layout, and component recipes"],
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
description: ${JSON.stringify(description)}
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
2. Write the component the way \`react.md\` and \`components.md\` describe: an arrow function with typed props, named and default exports, and a \`data-testid="rh<Name>"\` root. A control that goes in a form hands its \`ref\` to the part the user focuses.
3. Style it in \`<Name>.module.css\` the way \`css.md\` describes, with the tokens and recipes in \`DESIGN.md\`. If you have a design file, screenshot, or mockup, match it, and say where you couldn't.
4. Text a visitor reads goes in \`src/copy/\`, not in the component, written the way \`BRAND.md\` says. While its first line says \`${BRAND_TEMPLATE_MARKER}\`, start new copy with \`[Placeholder]\` and invent no facts.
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

const getBrandSetupSkill = (a: ProjectAnswers): Skill => ({
  content: `---
name: brand-setup
description: ${JSON.stringify(`Fill in BRAND.md (who the site is for, how it sounds, and the words and facts copy may use) by interviewing the person who owns the brand. Use when BRAND.md still starts with ${BRAND_TEMPLATE_MARKER}, before writing the site's first real copy, or when asked to set or change the site's voice.`)}
---

# Brand setup

\`BRAND.md\` is what every piece of copy follows, so it has to be in the owner's words, not yours. You ask, they answer, you write it down.

## Read these first

- \`BRAND.md\`: the sections to fill and the writing rules
- \`src/copy/\`: the copy the site has today

## 1. Start from what exists

Read \`BRAND.md\`, the copy in \`src/copy/\`, and anything the person shares (a deck, a style guide, a link). Draft what you can from it, and mark each line you inferred so they can confirm or fix it.

## 2. Ask

Ask a few questions at a time, in plain words, and wait for the answers. Go through the empty sections in order:

1. **Who we are**: what the site offers, who it's for, and what makes it different, with one fact that proves it.
2. **Audience**: who reads the site, what brings them there, and what they should do next.
3. **Voice**: two or three brands or writers they'd like to sound like, one sentence they love, and one they'd never publish.
4. **Words**: terms to always use (and how they're spelled), and words to avoid.
5. **Facts**: the numbers, names, and claims copy may use, and where each one comes from.

Use their words. When they don't know an answer, leave that placeholder and say so. Never fill a gap with something that sounds right.

## 3. Write it

Fill each section from the answers. Keep the headings, and keep **Writing rules** unless they ask to change one. Delete the \`${BRAND_TEMPLATE_MARKER}\` line only once **Who we are**, **Audience**, and **Voice** are filled in.

## 4. Check it

Take one heading and paragraph from \`src/copy/\`, rewrite it in the new voice, and show the two versions side by side. Ask whether the new one sounds right, and fix \`BRAND.md\` from the answer. Change \`src/copy/\` itself only if they ask${a.includeI18n ? "; the Spanish copy changes in the same pass" : ""}.

## 5. Report

Say which sections are filled in, which still have placeholders and what you'd need to fill them, and whether the template line is gone.
`,
  name: "brand-setup",
  summary:
    "fills in `BRAND.md` by interviewing the person who owns the brand. Run it before the site's first real copy",
});

const getDesignSetupSkill = (): Skill => ({
  content: `---
name: design-setup
description: ${JSON.stringify(`Fill in DESIGN.md and the tokens in src/styles/variables.css from a design file, screenshots, an existing site, or a few questions. Use when DESIGN.md still starts with ${DESIGN_TEMPLATE_MARKER}, when a new design or brand refresh arrives, or when asked to set the site's colors, fonts, or type scale.`)}
---

# Design setup

Values live in \`src/styles/variables.css\`. \`DESIGN.md\` says what each one is for and how components use them. Keep it that way: never copy a value into \`DESIGN.md\`.

## Read these first

- \`DESIGN.md\`: the sections to fill and the rules that apply now
- \`src/styles/variables.css\`: the tokens and values the site has today
- \`docs/handbook/css.md\`: how tokens are declared and used

## 1. Find the source

If **Sources** already links a design file, or **Direction** has a brief, start from it. Otherwise ask what the design comes from, in this order of preference: an approved design file (if this session can read Figma, read its variables and text styles), screenshots or mockups, a live site to match, or answers to a few questions. Note the source under **Sources**.

## 2. Tokens

Update \`src/styles/variables.css\` from the source: colors, fonts, spacing, and the breakpoints where they change. Rename or remove a token only after searching \`src/\` for every use and updating them in the same change. Give each new token a row in the **Tokens** table saying what it's for. Fonts load through \`next/font\`, not CSS imports.

## 3. Type, layout, and components

Fill in **Type**, **Layout**, and **Components** from the source, naming tokens rather than values. Where the source doesn't say, ask; don't guess at a radius or a shadow.

## 4. Check it

Run \`pnpm lint:css\`. Check every text and background pair in **Tokens** against WCAG AA contrast, and report any that fail with the ratio. Change components only if asked; list the ones that no longer match the new recipes.

## 5. Finish

Delete the \`${DESIGN_TEMPLATE_MARKER}\` line once **Sources**, **Tokens**, **Type**, and **Components** are filled in. Report what changed, what's still a placeholder, and the components that need updating.
`,
  name: "design-setup",
  summary:
    "fills in `DESIGN.md` and the tokens in `variables.css` from a design file, screenshots, or a few questions",
});

export const getSkills = (a: ProjectAnswers): Skill[] => [
  getCreateComponentSkill(a),
  getBrandSetupSkill(a),
  getDesignSetupSkill(),
];

/** Each skill's path and contents, for the project's agent tooling. */
export const getSkillFiles = (
  a: ProjectAnswers,
): (readonly [path: string, content: string])[] =>
  getSkills(a).map((skill) => [
    `${getAgentDir(a)}/skills/${skill.name}/SKILL.md`,
    skill.content,
  ]);
