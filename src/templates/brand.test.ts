import { describe, expect, it } from "vitest";
import type { ProjectAnswers } from "../types.js";
import { BRAND_TEMPLATE_MARKER, getBrandMd } from "./brand.js";
import { getSkillFiles } from "./skills.js";

const answers = (overrides: Partial<ProjectAnswers>): ProjectAnswers =>
  ({
    agentTooling: "claude",
    cms: "none",
    includeClaudePipeline: false,
    includeI18n: false,
    includePlaywright: false,
    projectDescription: "Careers site for Rhythm.",
    projectType: "careers",
    siteName: "Rhythm Careers",
    testRunner: "jest",
    ...overrides,
  }) as ProjectAnswers;

const skill = (a: ProjectAnswers, name: string): string =>
  getSkillFiles(a).find(([file]) => file.includes(`/skills/${name}/`))?.[1] ??
  "";

describe("BRAND.md", () => {
  it("starts as a template that says so on its first line", () => {
    expect(getBrandMd(answers({})).split("\n")[0]).toContain(
      BRAND_TEMPLATE_MARKER,
    );
  });

  it("fills in what kickoff already knows about the project", () => {
    const brand = getBrandMd(answers({}));

    expect(brand).toContain("Rhythm Careers");
    expect(brand).toContain("Careers site for Rhythm.");
  });

  it("has writing rules that apply before anyone fills it in", () => {
    const brand = getBrandMd(answers({}));
    const rules = brand.split("## Writing rules")[1] ?? "";

    expect(rules).toMatch(/seamless/);
    expect(rules).toMatch(/invent/i);
  });

  it("asks for Spanish in the same voice when the site is bilingual", () => {
    expect(getBrandMd(answers({}))).not.toContain("Spanish");
    expect(getBrandMd(answers({ includeI18n: true }))).toContain("Spanish");
  });
});

describe("brand skills", () => {
  it("has a brand-setup skill that fills BRAND.md by interview and removes the marker", () => {
    const setup = skill(answers({}), "brand-setup");

    expect(setup).toMatch(/^name: brand-setup$/m);
    expect(setup).toContain("BRAND.md");
    expect(setup).toContain(BRAND_TEMPLATE_MARKER);
    expect(setup).toMatch(/one question at a time|a few questions at a time/i);
  });

  it("has create-component read BRAND.md before writing copy", () => {
    const create = skill(answers({}), "create-component");
    const reading = create.split("## Read these first")[1]?.split("\n## ")[0];

    expect(reading).toContain("`BRAND.md`");
    expect(create).toContain(BRAND_TEMPLATE_MARKER);
  });
});
