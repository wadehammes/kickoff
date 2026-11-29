import { describe, expect, it } from "vitest";
import type { ProjectAnswers } from "../types.js";
import { getReviewerFiles } from "./reviewers.js";

const answers = (overrides: Partial<ProjectAnswers>): ProjectAnswers =>
  ({
    agentTooling: "claude",
    cms: "none",
    includeClaudePipeline: false,
    ...overrides,
  }) as ProjectAnswers;

const frontmatter = (content: string): string =>
  content.split("---\n")[1] ?? "";

describe("reviewer agents", () => {
  it("adds a styling reviewer to every project, and a CMS reviewer when it uses one", () => {
    expect(getReviewerFiles(answers({})).map(([file]) => file)).toEqual([
      ".claude/agents/styling-reviewer.md",
    ]);
    expect(
      getReviewerFiles(answers({ cms: "prismic" })).map(([file]) => file),
    ).toEqual([
      ".claude/agents/styling-reviewer.md",
      ".claude/agents/prismic-reviewer.md",
    ]);
  });

  it("gives Claude Code reviewers read-only tools and no way to start agents", () => {
    for (const [, content] of getReviewerFiles(
      answers({ cms: "contentful" }),
    )) {
      const header = frontmatter(content);

      expect(header).toMatch(/^tools: Read, Grep, Glob, Bash$/m);
      expect(header).toMatch(/^disallowedTools: .*\bAgent\b/m);
      expect(header).toMatch(/^disallowedTools: .*\bEdit\b.*\bWrite\b/m);
      expect(header).not.toContain("readonly");
    }
  });

  it("puts Cursor reviewers in .cursor/agents as readonly subagents", () => {
    const files = getReviewerFiles(
      answers({ agentTooling: "cursor", cms: "contentful" }),
    );

    expect(files.map(([file]) => file)).toEqual([
      ".cursor/agents/styling-reviewer.md",
      ".cursor/agents/contentful-reviewer.md",
    ]);
    for (const [, content] of files) {
      expect(frontmatter(content)).toMatch(/^readonly: true$/m);
      expect(frontmatter(content)).not.toContain("tools:");
    }
  });

  it("names itself, says what to read first, and returns a fixed report", () => {
    for (const [file, content] of getReviewerFiles(
      answers({ cms: "prismic" }),
    )) {
      const name = file.split("/").at(-1)?.replace(/\.md$/, "");

      expect(frontmatter(content)).toMatch(new RegExp(`^name: ${name}$`, "m"));
      expect(frontmatter(content)).toMatch(/^description: .+/m);
      expect(content).toContain("## Read these first");
      expect(content).toContain("**Verdict:** PASS or ISSUES FOUND");
      expect(content).toContain("severity · file:line · rule · fix");
      expect(content).toMatch(/never edit/i);
    }
  });

  it.each(["contentful", "prismic"] as const)(
    "has the %s reviewer guard every generated path",
    (cms) => {
      const [, content] = getReviewerFiles(answers({ cms }))[1] ?? ["", ""];

      expect(content).toContain(`docs/handbook/${cms}.md`);
      for (const generated of cms === "contentful"
        ? ["src/contentful/types/"]
        : ["prismicio-types.d.ts", "customtypes/", "src/slices/index.ts"]) {
        expect(content).toContain(generated);
      }
    },
  );
});
