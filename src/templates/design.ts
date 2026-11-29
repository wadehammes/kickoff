import type { ProjectAnswers } from "../types.js";

/** The first line of an unfilled DESIGN.md. design-setup deletes it. */
export const DESIGN_TEMPLATE_MARKER = "design-template";

// What each token in src/styles/variables.css is for. Values stay in the CSS,
// so this file can't drift from them; the generation matrix checks every name.
const getTokenRoles = (
  a: ProjectAnswers,
): readonly (readonly [string, string])[] => [
  ["--color-primary", `Buttons, links, and accents (${a.primaryColor})`],
  ["--color-bg", `Page background (${a.bgColor})`],
  ["--color-text", `Body text (${a.textColor})`],
  ["--font-family-text", "Body text, buttons, and forms"],
  ["--font-family-heading", "Headings"],
  ["--default-padding", "Space between content and the edge of the screen"],
  ["--gap", "Space between sections, and between siblings with `gap`"],
  [
    "--color-toast-default-bg",
    "Toasts only, with the other `--color-toast-*` and `--toast-*` tokens",
  ],
];

// DESIGN.md: how the site looks. It starts as a template; the rules under
// "Do and don't" apply from the first day.
export const getDesignMd = (
  a: ProjectAnswers,
): string => `<!-- ${DESIGN_TEMPLATE_MARKER}: delete this line once the sections below are filled in. -->

# Design

How ${a.siteName} looks. \`src/styles/variables.css\` holds the values; this file says what each one is for and how to put them together. Read it before building anything a visitor sees. To fill it in from a design file, screenshots, or a few questions, ask your agent to run the \`design-setup\` skill.

When sources disagree, the approved design file wins, then this file, then screenshots and mockups. If they disagree on something that matters, ask.

## Sources

- **Design file:** ${a.designSource || "`<link to the approved Figma file or other design source>`"}
- **Tokens:** \`src/styles/variables.css\`

${
  a.designDirection
    ? `## Direction

${a.designDirection}

A brief from the person who set up the project, not a spec. Use it to choose between options until the sections below are filled in.

`
    : ""
}## Tokens

| Token | Use it for |
| --- | --- |
${getTokenRoles(a)
  .map(([token, role]) => `| \`${token}\` | ${role} |`)
  .join("\n")}

A value that isn't a token yet goes into \`variables.css\` first, and gets a row here.

## Type

| Style | Font, size, weight, and line height | Use it for |
| --- | --- | --- |
| Display | \`<…>\` | \`<the one big heading on a landing page>\` |
| Heading | \`<…>\` | \`<section headings>\` |
| Body | \`<…>\` | \`<paragraphs and lists>\` |
| Small | \`<…>\` | \`<captions, labels, and legal text>\` |

## Layout

- **Breakpoints:** styles are mobile-first. \`variables.css\` widens \`--default-padding\` and \`--gap\` at 600px. \`<other breakpoints and what changes at each>\`
- **Content width:** \`<the widest a line of text or a grid gets>\`
- **Sections:** \`<how a section is built: heading, intro, content, and the space between them>\`

## Components

- **Buttons:** \`<primary and secondary: fill, border, radius, padding, hover and focus states>\`
- **Links:** \`<color, underline, hover and focus states>\`
- **Cards:** \`<background, border or shadow, radius, padding>\`
${a.includeForms ? "- **Form fields:** `<label position, border, radius, error and focus states>`\n" : ""}
## Do and don't

These apply now, before the sections above are filled in.

- Use a token from \`variables.css\` instead of a raw color, font, or spacing value. Don't add a color or font this file doesn't name.
- Text meets WCAG AA contrast: 4.5:1 for body text, 3:1 for large text and icons.
- Every link, button, and field has a visible focus state.
- One primary button per section. Everything else is secondary or a link.
- Animations respect \`prefers-reduced-motion\`.
- Images have meaningful \`alt\` text, or \`alt=""\` when they're decoration.
`;
