import type { ProjectAnswers } from "../types.js";
import { getProjectSummary } from "./docs.js";

/** The first line of an unfilled BRAND.md. brand-setup deletes it. */
export const BRAND_TEMPLATE_MARKER = "brand-template";

// BRAND.md: what the site says and how it sounds. It starts as a template;
// the writing rules apply from the first day, the rest once someone fills it in.
export const getBrandMd = (
  a: ProjectAnswers,
): string => `<!-- ${BRAND_TEMPLATE_MARKER}: delete this line once the sections below are filled in. -->

# Brand

What ${a.siteName} says and how it sounds. Anyone writing copy for the site, a person or an agent, reads this first. To fill it in, ask your agent to run the \`brand-setup\` skill; it asks a few questions and writes the answers here.

## Who we are

${getProjectSummary(a)}

- **What we do:** \`<two or three sentences: the product or service, who it's for, and what changes for them>\`
- **Why us:** \`<what we do that the alternatives don't, and the one fact that proves it>\`

## Audience

- **Primary:** \`<who they are, what brings them to the site, and what the site should get them to do>\`
- **Secondary:** \`<the next most important reader, if there is one>\`
- **Not for:** \`<who the site isn't written for>\`

## Voice

\`<one sentence: who the site sounds like>\`

| We are | We are not |
| --- | --- |
| \`<trait>\`: \`<what it looks like in a sentence>\` | \`<how that trait goes wrong>\` |

## Words

- **Use:** \`<names, terms, and phrases we always use, spelled the way we spell them>\`
- **Avoid:** \`<words we never use, and what we say instead>\`

## Facts copy may use

Names, numbers, and claims copy can repeat, and where each one comes from. Copy never states a number, customer, award, or result that isn't listed here or given in the request.

- \`<fact>\`: \`<source>\`

## Writing rules

These apply now, before the sections above are filled in. When **Voice** or **Words** says otherwise, they win.

- Say the specific thing. A number, a name, or an example beats an adjective.
- Use short sentences, plain words, and the active voice.
- Talk to the reader as "you".
- Use sentence case for headings and buttons. A button says what happens: "Apply for this role", not "Learn more".
- Leave out filler and hype: seamless, unlock, elevate, leverage, robust, cutting-edge, empower, world-class, game-changing, journey, delve.
- Leave out stock patterns: "not just X, but Y", lists of three out of habit, headings phrased as questions, and a sentence that repeats its heading.
- Never invent facts, quotes, people, or numbers. While this file is still a template, start any copy you write with \`[Placeholder]\` so nobody ships it by mistake.
${a.includeI18n ? "- Spanish copy follows the same voice. Translate the meaning, not the words, and keep names, products, and URLs as they are.\n" : ""}`;
