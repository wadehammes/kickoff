import { describe, expect, it } from "vitest";
import { CMS_IDS, type ProjectAnswers } from "../../types.js";
import { DEFAULT_VERSIONS } from "../config.js";
import { getCms, usesCms } from "./index.js";

const answersFor = (cms: ProjectAnswers["cms"]) =>
  ({ cms }) as Pick<ProjectAnswers, "cms"> as ProjectAnswers;

const ADAPTERS = CMS_IDS.filter((id) => id !== "none").map((id) => {
  const cms = getCms(answersFor(id));

  if (!cms) {
    throw new Error(`no adapter for ${id}`);
  }

  return cms;
});

describe("CMS adapters", () => {
  it("has no adapter when content lives in code", () => {
    expect(getCms(answersFor("none"))).toBeUndefined();
    expect(usesCms(answersFor("none"))).toBe(false);
  });

  it.each(ADAPTERS)("$name meets the adapter contract", (cms) => {
    const files = new Map(cms.files(answersFor(cms.id)));
    const envNames = cms.envExample.map((line) => line.split("=")[0]);

    expect(files.get(`${cms.dir}/getPages.ts`)).toMatch(
      /export const fetchPages[\s\S]*export const fetchPage\b/,
    );
    expect(cms.generatedPaths.length).toBeGreaterThan(0);
    expect(cms.reviewer.description).toMatch(/\S/);
    expect(cms.reviewer.checks.length).toBeGreaterThan(3);
    expect(cms.componentSkill.inventory).toMatch(/\S/);
    expect(cms.componentSkill.steps.length).toBeGreaterThan(1);
    expect(cms.preview.routes().length).toBeGreaterThan(0);
    expect(cms.preview.routes().map(([route]) => route)).toContain(
      `src/app${cms.preview.exitPath}/route.ts`,
    );

    if (cms.preview.secretEnv) {
      expect(envNames).toContain(cms.preview.secretEnv);
    }
    expect(cms.handbook.file).toMatch(/^[a-z-]+\.md$/);
    expect(
      [...cms.dependencies, ...cms.devDependencies].filter(
        (name) => !(name in DEFAULT_VERSIONS),
      ),
    ).toEqual([]);
  });
});
