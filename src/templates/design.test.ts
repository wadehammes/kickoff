import { describe, expect, it } from "vitest";
import type { ProjectAnswers } from "../types.js";
import { DESIGN_TEMPLATE_MARKER, getDesignMd } from "./design.js";
import { getReviewerFiles } from "./reviewers.js";
import { getSkillFiles } from "./skills.js";
import { getVariablesCSS } from "./styles.js";

const answers = (overrides: Partial<ProjectAnswers>): ProjectAnswers =>
  ({
    agentTooling: "claude",
    bgColor: "#fafafa",
    cms: "none",
    includeClaudePipeline: false,
    includeForms: false,
    includeI18n: false,
    includePlaywright: false,
    primaryColor: "#0055ff",
    projectType: "marketing",
    siteName: "Test Site",
    testRunner: "jest",
    textColor: "#111111",
    ...overrides,
  }) as ProjectAnswers;

const readFirst = (content: string): string =>
  content.split("## Read these first")[1]?.split("\n## ")[0] ?? "";

describe("DESIGN.md", () => {
  it("starts as a template that says so on its first line", () => {
    expect(getDesignMd(answers({})).split("\n")[0]).toContain(
      DESIGN_TEMPLATE_MARKER,
    );
  });

  it("names only tokens that variables.css defines, and the project's colors", () => {
    const a = answers({});
    const defined = new Set(
      [...getVariablesCSS(a).matchAll(/(--[a-z0-9-]+):/g)].map(
        ([, name]) => name,
      ),
    );
    const named = [...getDesignMd(a).matchAll(/`(--[a-z0-9-]+)`/g)].map(
      ([, name]) => name,
    );

    expect(named.length).toBeGreaterThan(3);
    expect(named.filter((name) => !defined.has(name))).toEqual([]);
    expect(getDesignMd(a)).toContain("#0055ff");
  });

  it("has rules that apply before anyone fills it in", () => {
    const rules = getDesignMd(answers({})).split("## Do and don't")[1] ?? "";

    expect(rules).toMatch(/contrast/i);
    expect(rules).toMatch(/prefers-reduced-motion/);
  });

  it("puts the design file under Sources and the description under Direction", () => {
    const linked = getDesignMd(
      answers({ designSource: "https://www.figma.com/design/abc/Site" }),
    );
    const described = getDesignMd(
      answers({ designDirection: "Editorial, serif headings." }),
    );

    expect(linked).toContain(
      "- **Design file:** https://www.figma.com/design/abc/Site",
    );
    expect(linked).not.toContain("## Direction");
    expect(described).toContain("## Direction\n\nEditorial, serif headings.");
    expect(getDesignMd(answers({}))).not.toContain("## Direction");
    expect(described.split("\n")[0]).toContain(DESIGN_TEMPLATE_MARKER);
  });

  it("adds a form recipe only when the project has forms", () => {
    expect(getDesignMd(answers({}))).not.toContain("**Form fields:**");
    expect(getDesignMd(answers({ includeForms: true }))).toContain(
      "**Form fields:**",
    );
  });
});

describe("design in the agent tooling", () => {
  it("has the styling reviewer and create-component read DESIGN.md first", () => {
    const a = answers({});
    const styling = getReviewerFiles(a).find(([file]) =>
      file.endsWith("styling-reviewer.md"),
    )?.[1];
    const create = getSkillFiles(a).find(([file]) =>
      file.includes("/create-component/"),
    )?.[1];

    expect(readFirst(styling ?? "")).toContain("`DESIGN.md`");
    expect(readFirst(create ?? "")).toContain("`DESIGN.md`");
  });

  it("has a design-setup skill that keeps values in variables.css", () => {
    const setup =
      getSkillFiles(answers({})).find(([file]) =>
        file.includes("/design-setup/"),
      )?.[1] ?? "";

    expect(setup).toMatch(/^name: design-setup$/m);
    expect(setup).toContain("src/styles/variables.css");
    expect(setup).toContain(DESIGN_TEMPLATE_MARKER);
    expect(setup).toContain("pnpm lint:css");
  });
});
