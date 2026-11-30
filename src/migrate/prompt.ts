import { OURS_MARKER, SPLIT_MARKER, theirsMarker } from "./markers.js";

type MigrationPromptInput = {
  conflicts: string[];
  from: string;
  tasks: string[];
  to: string;
};

/** What an agent needs to finish a migration kickoff couldn't apply alone. */
export const getMigrationPrompt = ({
  conflicts,
  from,
  tasks,
  to,
}: MigrationPromptInput): string => {
  const sections = [
    `kickoff just migrated this repo from version ${from} to ${to}. It applied every change it could make safely; finish the rest. Read \`AGENTS.md\` and \`docs/handbook/llms.md\` first, and follow the handbook.`,
  ];

  if (conflicts.length > 0) {
    sections.push(`## Resolve conflicts

kickoff changed these files, and this repo had changed them too. Each place they differ is marked like this:

\`\`\`
${OURS_MARKER}
(this repo's lines)
${SPLIT_MARKER}
(kickoff ${to}'s lines)
${theirsMarker(to)}
\`\`\`

For each one, keep what this repo changed on purpose (its own content, names, and project-specific rules) and take kickoff's new guidance, fixes, and structure. When both changed the same lines, combine them. Remove every marker.

${conflicts.map((file) => `- \`${file}\``).join("\n")}`);
  }

  if (tasks.length > 0) {
    sections.push(`## Also do these

${tasks.map((task) => `- ${task}`).join("\n")}`);
  }

  sections.push(`## Finish

1. Search the repo for \`${OURS_MARKER}\` and \`${theirsMarker(to)}\`; none should be left.
2. Run the checks in \`package.json\` (lint, type check, and tests) and fix what the migration broke.
3. Leave the changes uncommitted, and finish with a short list of what you changed and anything a person should look at.`);

  return `${sections.join("\n\n")}\n`;
};
