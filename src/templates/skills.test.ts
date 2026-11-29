import { describe, expect, it } from "vitest";
import type { ProjectAnswers } from "../types.js";
import { getSkillFiles } from "./skills.js";

const answers = (overrides: Partial<ProjectAnswers>): ProjectAnswers =>
  ({
    agentTooling: "claude",
    cms: "none",
    includeClaudePipeline: false,
    includePlaywright: false,
    testRunner: "jest",
    ...overrides,
  }) as ProjectAnswers;

const skill = (overrides: Partial<ProjectAnswers>): string =>
  getSkillFiles(answers(overrides)).find(([file]) =>
    file.includes("/create-component/"),
  )?.[1] ?? "";

describe("create-component skill", () => {
  it.each([
    ["claude", ".claude/skills/create-component/SKILL.md"],
    ["cursor", ".cursor/skills/create-component/SKILL.md"],
  ] as const)("lives where %s loads skills", (agentTooling, file) => {
    expect(
      getSkillFiles(answers({ agentTooling })).map(([path]) => path),
    ).toContain(file);
  });

  it("names itself after its folder and says when to use it", () => {
    const header = skill({}).split("---\n")[1] ?? "";

    expect(header).toMatch(/^name: create-component$/m);
    expect(header).toMatch(/^description: .+/m);
  });

  it("checks for an existing component before building one", () => {
    const content = skill({});

    expect(content).toContain("## Read these first");
    expect(content.indexOf("Reuse")).toBeLessThan(
      content.indexOf("pnpm scaffold"),
    );
    expect(content).toContain("src/components/");
  });

  it("ends by running every reviewer the project has", () => {
    expect(skill({})).toContain("styling-reviewer");
    expect(skill({ cms: "prismic" })).toContain("prismic-reviewer");
  });

  it.each([
    ["contentful", "ContentRenderer"],
    ["prismic", "npx prismic slice create"],
  ] as const)("walks through wiring %s content", (cms, step) => {
    expect(skill({ cms })).toContain(step);
    expect(skill({ cms })).toContain(`docs/handbook/${cms}.md`);
  });

  it("asks for a browser test only when the project has Playwright", () => {
    expect(skill({})).not.toContain("e2e/");
    expect(skill({ includePlaywright: true })).toContain("e2e/");
  });
});
