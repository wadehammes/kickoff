import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ProjectAnswers } from "./types.js";
import { readAnswersFile, validateProjectAnswers } from "./validateAnswers.js";

const valid: Omit<
  ProjectAnswers,
  | "extraPackages"
  | "hosting"
  | "includeForms"
  | "includePlaywright"
  | "projectDescription"
  | "projectType"
  | "testRunner"
  | "cms"
> = {
  agentTooling: "cursor",
  bgColor: "#ffffff",
  devPort: 3000,
  includeClaudePipeline: false,
  includeGA: false,
  includeI18n: false,
  includeRecaptcha: false,
  includeResend: false,
  primaryColor: "#000000",
  prodUrl: "https://example.com",
  projectName: "my-site",
  siteName: "My Site",
  stagingUrl: "https://staging.example.com",
  textColor: "#000000",
  useCurrentDir: false,
};

describe("validateAnswers", () => {
  it("accepts a valid object", () => {
    const r = validateProjectAnswers(valid);
    expect(typeof r).toBe("object");
    expect((r as ProjectAnswers).projectName).toBe("my-site");
  });

  it("rejects non-objects", () => {
    expect(typeof validateProjectAnswers(null)).toBe("string");
    expect(typeof validateProjectAnswers("x")).toBe("string");
  });

  it("rejects missing keys", () => {
    const { projectName: _, ...rest } = valid;
    expect(typeof validateProjectAnswers(rest)).toBe("string");
  });

  it("rejects unknown keys", () => {
    expect(typeof validateProjectAnswers({ ...valid, extra: true })).toBe(
      "string",
    );
  });

  it("rejects bad projectName", () => {
    expect(
      typeof validateProjectAnswers({ ...valid, projectName: "Bad_Name" }),
    ).toBe("string");
  });

  it("rejects bad agentTooling", () => {
    expect(
      typeof validateProjectAnswers({ ...valid, agentTooling: "codex" }),
    ).toBe("string");
  });

  it("accepts includeClaudePipeline with Claude tooling", () => {
    const r = validateProjectAnswers({
      ...valid,
      agentTooling: "claude",
      includeClaudePipeline: true,
    });
    expect(typeof r).toBe("object");
  });

  it("rejects includeClaudePipeline without Claude tooling", () => {
    expect(
      typeof validateProjectAnswers({ ...valid, includeClaudePipeline: true }),
    ).toBe("string");
  });

  it("rejects bad URL", () => {
    expect(
      typeof validateProjectAnswers({ ...valid, prodUrl: "not-a-url" }),
    ).toBe("string");
  });

  it.each([
    [{ projectName: 7 }, "projectName must be a string"],
    [{ useCurrentDir: "yes" }, "useCurrentDir must be a boolean"],
    [{ siteName: "  " }, "siteName must be a non-empty string"],
    [{ stagingUrl: 3 }, "stagingUrl must be a string"],
    [{ stagingUrl: "nope" }, "stagingUrl must be a valid URL"],
    [{ devPort: 30.5 }, "devPort must be an integer"],
    [{ devPort: "3000" }, "devPort must be an integer"],
    [{ devPort: 0 }, "devPort must be between 1 and 65535"],
    [{ devPort: 65536 }, "devPort must be between 1 and 65535"],
    [{ primaryColor: 1 }, "primaryColor must be a string"],
    [{ bgColor: "white" }, "bgColor must be a valid hex color (e.g. #000000)"],
    [
      { textColor: "#12345" },
      "textColor must be a valid hex color (e.g. #000000)",
    ],
    [{ includeGA: "false" }, "includeGA must be a boolean"],
    [{ includeClaudePipeline: 1 }, "includeClaudePipeline must be a boolean"],
  ])("rejects %o with %s", (override, message) => {
    expect(validateProjectAnswers({ ...valid, ...override })).toBe(message);
  });

  it("accepts three-digit hex colors", () => {
    expect(typeof validateProjectAnswers({ ...valid, bgColor: "#fff" })).toBe(
      "object",
    );
  });

  it("reads and validates an answers file", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "kickoff-answers-"));
    const good = path.join(dir, "good.json");
    const invalid = path.join(dir, "invalid.json");
    const broken = path.join(dir, "broken.json");

    writeFileSync(good, JSON.stringify(valid));
    writeFileSync(invalid, JSON.stringify({ ...valid, devPort: 0 }));
    writeFileSync(broken, "{ not json");

    expect(readAnswersFile(good)).toMatchObject({
      ...valid,
      hosting: "vercel",
    });
    expect(readAnswersFile(invalid)).toBe(
      "Invalid answers: devPort must be between 1 and 65535",
    );
    expect(readAnswersFile(broken)).toBe(
      `Could not read or parse JSON from: ${broken}`,
    );
    expect(readAnswersFile(path.join(dir, "missing.json"))).toBe(
      `Could not read or parse JSON from: ${path.join(dir, "missing.json")}`,
    );

    rmSync(dir, { force: true, recursive: true });
  });

  it("defaults hosting to Vercel and accepts other hosts", () => {
    expect(validateProjectAnswers(valid)).toMatchObject({ hosting: "vercel" });
    expect(
      validateProjectAnswers({ ...valid, hosting: "other" }),
    ).toMatchObject({ hosting: "other" });
  });

  it("rejects an unknown host, and the Claude pipeline without Vercel", () => {
    expect(validateProjectAnswers({ ...valid, hosting: "netlify" })).toBe(
      'hosting must be "vercel" or "other"',
    );
    expect(
      validateProjectAnswers({
        ...valid,
        agentTooling: "claude",
        hosting: "other",
        includeClaudePipeline: true,
      }),
    ).toBe('includeClaudePipeline requires hosting "vercel"');
  });

  it("defaults the project profile so older answers files still work", () => {
    expect(validateProjectAnswers(valid)).toMatchObject({
      extraPackages: [],
      includeForms: false,
      includePlaywright: false,
      designDirection: "",
      designSource: "",
      projectDescription: "",
      projectType: "marketing",
      testRunner: "jest",
    });
  });

  it("accepts a design file link and a description of the look", () => {
    expect(
      validateProjectAnswers({
        ...valid,
        designDirection: "  Editorial, serif headings, one bold accent.  ",
        designSource: "https://www.figma.com/design/abc/Site",
      }),
    ).toMatchObject({
      designDirection: "Editorial, serif headings, one bold accent.",
      designSource: "https://www.figma.com/design/abc/Site",
    });
  });

  it("defaults to no CMS and accepts Contentful", () => {
    expect(validateProjectAnswers(valid)).toMatchObject({ cms: "none" });
    expect(
      validateProjectAnswers({ ...valid, cms: "contentful" }),
    ).toMatchObject({ cms: "contentful" });
    expect(validateProjectAnswers({ ...valid, cms: "prismic" })).toMatchObject({
      cms: "prismic",
    });
  });

  it("maps the legacy includeContentful key onto cms", () => {
    const withContentful = validateProjectAnswers({
      ...valid,
      includeContentful: true,
    });

    expect(withContentful).toMatchObject({ cms: "contentful" });
    expect(withContentful).not.toHaveProperty("includeContentful");
    expect(
      validateProjectAnswers({ ...valid, includeContentful: false }),
    ).toMatchObject({ cms: "none" });
  });

  it("accepts Vitest as the test runner", () => {
    expect(
      validateProjectAnswers({ ...valid, testRunner: "vitest" }),
    ).toMatchObject({ testRunner: "vitest" });
  });

  it("always includes Playwright with the Claude pipeline", () => {
    expect(
      validateProjectAnswers({
        ...valid,
        agentTooling: "claude",
        includeClaudePipeline: true,
        includePlaywright: false,
      }),
    ).toMatchObject({ includePlaywright: true });
  });

  it("accepts a full project profile", () => {
    expect(
      validateProjectAnswers({
        ...valid,
        extraPackages: ["date-fns", "@radix-ui/react-slot"],
        includeForms: true,
        includePlaywright: true,
        projectDescription: "Careers site for Rhythm, in English and Spanish.",
        projectType: "careers",
      }),
    ).toMatchObject({
      extraPackages: ["date-fns", "@radix-ui/react-slot"],
      projectType: "careers",
    });
  });

  it.each([
    [
      { projectType: "blog" },
      'projectType must be one of "marketing", "careers", "content", "app"',
    ],
    [{ projectDescription: 4 }, "projectDescription must be a string"],
    [{ designSource: "figma" }, "designSource must be an http(s) URL or empty"],
    [
      { designSource: "javascript:alert(1)" },
      "designSource must be an http(s) URL or empty",
    ],
    [{ designDirection: 4 }, "designDirection must be a string"],
    [{ includeForms: "yes" }, "includeForms must be a boolean"],
    [{ includePlaywright: 1 }, "includePlaywright must be a boolean"],
    [{ testRunner: "mocha" }, 'testRunner must be "jest" or "vitest"'],
    [
      { cms: "wordpress" },
      'cms must be "none" or "contentful" or "prismic" or "sanity"',
    ],
    [{ includeContentful: "yes" }, "includeContentful must be a boolean"],
    [
      { cms: "none", includeContentful: true },
      "includeContentful conflicts with cms; use cms only",
    ],
    [
      { extraPackages: "date-fns" },
      "extraPackages must be a list of npm package names",
    ],
    [
      { extraPackages: ["Not A Package"] },
      "extraPackages must be a list of npm package names",
    ],
    [
      { extraPackages: ["next"] },
      "extraPackages already includes next; kickoff adds it",
    ],
  ])("rejects %o", (override, message) => {
    expect(validateProjectAnswers({ ...valid, ...override })).toBe(message);
  });
});
