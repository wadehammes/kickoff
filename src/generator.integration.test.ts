import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateProject } from "./generator.js";
import type { ProjectAnswers } from "./types.js";

const baseAnswers = (
  overrides: Partial<ProjectAnswers> = {},
): ProjectAnswers => ({
  agentTooling: "cursor",
  bgColor: "#ffffff",
  designDirection: "",
  designSource: "",
  devPort: 3000,
  extraPackages: [],
  hosting: "vercel",
  includeClaudePipeline: false,
  cms: "contentful",
  includeForms: false,
  includePlaywright: false,
  projectDescription: "",
  projectType: "marketing",
  includeGA: false,
  includeI18n: false,
  includeRecaptcha: false,
  includeResend: false,
  primaryColor: "#000000",
  prodUrl: "https://example.com",
  projectName: "test-site",
  siteName: "Test Site",
  stagingUrl: "https://staging.example.com",
  textColor: "#000000",
  testRunner: "jest",
  useCurrentDir: true,
  ...overrides,
});

let testPrevCwd: string | undefined;
let testTmpDir: string | undefined;

afterEach(() => {
  if (testPrevCwd !== undefined && testTmpDir !== undefined) {
    process.chdir(testPrevCwd);
    rmSync(testTmpDir, { force: true, maxRetries: 3, recursive: true });
    testPrevCwd = undefined;
    testTmpDir = undefined;
  }
});

const runInTemp = async (answers: ProjectAnswers): Promise<string> => {
  testPrevCwd = process.cwd();
  testTmpDir = mkdtempSync(path.join(tmpdir(), "kickoff-gen-"));
  process.chdir(testTmpDir);
  await generateProject(answers);
  return testTmpDir;
};

describe("generateProject", () => {
  it("writes a Contentful scaffold with CMS routes and dependencies", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "with-cms" }));
    expect(existsSync(path.join(root, "package.json"))).toBe(true);
    expect(existsSync(path.join(root, "next.config.ts"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/layout.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "src/contentful/client.ts"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/api/draft/route.ts"))).toBe(
      true,
    );

    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as { dependencies?: Record<string, string>; name: string };
    expect(pkg.name).toBe("with-cms");
    expect(pkg.dependencies?.contentful).toBe("^11.12.10");
  });

  it("omits Contentful when cms is none", async () => {
    const root = await runInTemp(
      baseAnswers({ cms: "none", projectName: "static-site" }),
    );
    expect(existsSync(path.join(root, "package.json"))).toBe(true);
    expect(existsSync(path.join(root, "src/contentful/client.ts"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/draft/route.ts"))).toBe(
      false,
    );

    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as { dependencies?: Record<string, string>; name: string };
    expect(pkg.name).toBe("static-site");
    expect(pkg.dependencies?.contentful).toBeUndefined();
  });

  it("adds i18n routes when includeI18n is true", async () => {
    const root = await runInTemp(
      baseAnswers({ includeI18n: true, projectName: "i18n-site" }),
    );
    expect(existsSync(path.join(root, "src/i18n/routing.ts"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/[locale]/layout.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(root, "src/app/[slug]"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/page.tsx"))).toBe(false);
    expect(
      readFileSync(path.join(root, "src/app/[locale]/layout.tsx"), "utf-8"),
    ).toContain("<html lang={locale}>");
    expect(readFileSync(path.join(root, "src/proxy.ts"), "utf-8")).toContain(
      "createMiddleware(routing)",
    );
    expect(readFileSync(path.join(root, "next.config.ts"), "utf-8")).toContain(
      "withNextIntl(nextConfig)",
    );
    expect(
      readFileSync(path.join(root, "src/copy/global.ts"), "utf-8"),
    ).toContain("Record<Locale, GlobalCopy>");

    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as { dependencies?: Record<string, string>; name: string };
    expect(pkg.dependencies?.["next-intl"]).toBe("^4.14.9");
  });

  it("adds Google Analytics wiring when includeGA is true", async () => {
    const root = await runInTemp(
      baseAnswers({ includeGA: true, projectName: "ga-site" }),
    );
    const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf-8");
    expect(layout).toContain("@next/third-parties/google");
    expect(layout).toContain("GoogleAnalytics");
    const env = readFileSync(path.join(root, ".env.local.example"), "utf-8");
    expect(env).toContain("GA_MEASUREMENT_ID");
  });

  it("adds Resend env and dependency when includeResend is true", async () => {
    const root = await runInTemp(
      baseAnswers({ includeResend: true, projectName: "resend-site" }),
    );
    const env = readFileSync(path.join(root, ".env.local.example"), "utf-8");
    expect(env).toContain("RESEND_API_KEY");
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as { dependencies?: Record<string, string> };
    expect(pkg.dependencies?.resend).toBe("^6.35.0");
  });

  it("adds reCAPTCHA env and packages when includeRecaptcha is true", async () => {
    const root = await runInTemp(
      baseAnswers({ includeRecaptcha: true, projectName: "captcha-site" }),
    );
    const env = readFileSync(path.join(root, ".env.local.example"), "utf-8");
    expect(env).toContain("RECAPTCHA_SITE_KEY");
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["react-google-recaptcha"]).toBe("^3.1.0");
    expect(pkg.devDependencies?.["@types/react-google-recaptcha"]).toBe(
      "^2.1.9",
    );
  });

  it("generates Cursor agent hooks when agentTooling is cursor", async () => {
    const root = await runInTemp(
      baseAnswers({ agentTooling: "cursor", projectName: "cursor-site" }),
    );
    expect(existsSync(path.join(root, ".cursor/hooks.json"))).toBe(true);
    expect(existsSync(path.join(root, ".cursor/rules/handbook.mdc"))).toBe(
      true,
    );
    const cursorReview = readFileSync(
      path.join(root, ".cursor/commands/handbook-review.md"),
      "utf-8",
    );
    expect(cursorReview).toContain("use `staging`");
    expect(cursorReview).toContain(".cursor/hooks/README.md");
    expect(readFileSync(path.join(root, ".gitignore"), "utf-8")).toContain(
      "!.cursor/commands/",
    );
    expect(existsSync(path.join(root, ".claude/settings.json"))).toBe(false);
    expect(
      existsSync(path.join(root, ".cursor/hooks/block-query-hook-mocks.sh")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, ".cursor/hooks/enforce-handbook-edit.sh")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, "src/tests/utils/handbookEditGuard.ts")),
    ).toBe(true);
    expect(
      existsSync(
        path.join(root, "scripts/cursor-handbook-guard.runner.spec.ts"),
      ),
    ).toBe(true);
    expect(
      existsSync(path.join(root, "src/tests/utils/handbookTestRules.ts")),
    ).toBe(true);
    expect(existsSync(path.join(root, "scripts/watch-release.sh"))).toBe(true);
    expect(
      existsSync(path.join(root, ".cursor/hooks/session-stop-checks.sh")),
    ).toBe(true);
    expect(existsSync(path.join(root, ".cursor/hooks/_stop_checks.sh"))).toBe(
      true,
    );
    const hooks = JSON.parse(
      readFileSync(path.join(root, ".cursor/hooks.json"), "utf-8"),
    ) as {
      hooks?: {
        beforeShellExecution?: unknown[];
        stop?: { command: string }[];
      };
    };
    expect(hooks.hooks?.beforeShellExecution?.length).toBeGreaterThan(0);
    expect(hooks.hooks?.stop?.map((h) => h.command)).toEqual([
      ".cursor/hooks/session-stop-checks.sh",
    ]);
  });

  it("generates Claude Code agent hooks when agentTooling is claude", async () => {
    const root = await runInTemp(
      baseAnswers({ agentTooling: "claude", projectName: "claude-site" }),
    );
    expect(existsSync(path.join(root, ".claude/settings.json"))).toBe(true);
    expect(
      existsSync(path.join(root, ".claude/hooks/block-added-comments.sh")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, ".claude/hooks/handbook-drift-check.mjs")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, ".claude/hooks/block-destructive-git.sh")),
    ).toBe(true);
    expect(existsSync(path.join(root, "scripts/git-commit.sh"))).toBe(true);
    expect(existsSync(path.join(root, ".githooks/commit-msg"))).toBe(true);
    expect(
      readFileSync(
        path.join(root, "docs/handbook/non-negotiables.md"),
        "utf-8",
      ),
    ).toContain("testing.md#write-the-test-first");
    const claudeReview = readFileSync(
      path.join(root, ".claude/commands/handbook-review.md"),
      "utf-8",
    );
    expect(claudeReview).toContain(".claude/hooks/README.md");
    expect(readFileSync(path.join(root, ".gitignore"), "utf-8")).toContain(
      "!.claude/commands/",
    );
    expect(existsSync(path.join(root, ".cursor/hooks.json"))).toBe(false);
  });

  it("promotes staging to main with a token that can bypass the main ruleset", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "release-site" }));
    const workflow = readFileSync(
      path.join(root, ".github/workflows/release.yml"),
      "utf-8",
    );

    expect(workflow).toContain("persist-credentials: false");
    expect(workflow).toContain(
      "RELEASE_PUSH_TOKEN: $" + "{{ secrets.RELEASE_PUSH_TOKEN }}",
    );
    expect(workflow).toContain(
      "::error::Add repository secret RELEASE_PUSH_TOKEN",
    );
    expect(workflow).toContain("github.ref }}:main");
    expect(workflow.indexOf("persist-credentials: false")).toBeLessThan(
      workflow.indexOf("name: Reset Main"),
    );
  });

  it("has Dependabot keep both npm packages and pinned actions current", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "deps-site" }));
    const config = readFileSync(
      path.join(root, ".github/dependabot.yml"),
      "utf-8",
    );

    expect(config).toContain("package-ecosystem: npm");
    expect(config).toContain("package-ecosystem: github-actions");
  });

  it("builds draft preview URLs without a double slash", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "preview-site" }));
    const helper = path.join(root, "scripts/lib/preview-local.mjs");

    writeFileSync(
      helper,
      stripTypeScriptTypes(
        readFileSync(path.join(root, "scripts/lib/preview-local.ts"), "utf-8"),
      ),
    );

    const { getDraftPreviewUrl } = (await import(helper)) as {
      getDraftPreviewUrl: (secret: string, base: string) => string;
    };

    expect(getDraftPreviewUrl("s3cret", "http://localhost:3000/")).toBe(
      "http://localhost:3000/api/draft?previewSecret=s3cret&redirect=/",
    );
    expect(getDraftPreviewUrl("s3cret", "http://localhost:3000")).toBe(
      "http://localhost:3000/api/draft?previewSecret=s3cret&redirect=/",
    );
  });

  it("tells agents and people what the project is", async () => {
    const root = await runInTemp(
      baseAnswers({
        projectDescription: "Careers site for Rhythm, in English and Spanish.",
        projectName: "about-site",
        projectType: "careers",
      }),
    );
    const read = (file: string) => readFileSync(path.join(root, file), "utf-8");

    for (const file of ["AGENTS.md", "README.md", "docs/handbook/README.md"]) {
      expect(read(file), file).toContain(
        "Careers site for Rhythm, in English and Spanish.",
      );
    }
    expect(read("AGENTS.md")).toContain("## About this project");
    expect(read("AGENTS.md")).toContain("a careers or landing page");
  });

  it("names the project type even without a description", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "plain-site" }));

    expect(readFileSync(path.join(root, "AGENTS.md"), "utf-8")).toContain(
      "Test Site is a marketing site.",
    );
  });

  it.each(["claude", "cursor"] as const)(
    "adds read-only reviewer agents and points the handbook at them for %s",
    async (agentTooling) => {
      const root = await runInTemp(
        baseAnswers({
          agentTooling,
          cms: "contentful",
          projectName: `reviewers-${agentTooling}`,
        }),
      );
      const read = (file: string) =>
        readFileSync(path.join(root, file), "utf-8");
      const dir = agentTooling === "claude" ? ".claude" : ".cursor";

      expect(
        existsSync(path.join(root, `${dir}/agents/styling-reviewer.md`)),
      ).toBe(true);
      expect(
        existsSync(path.join(root, `${dir}/agents/contentful-reviewer.md`)),
      ).toBe(true);
      expect(read("docs/handbook/agent-workflow.md")).toContain(
        "contentful-reviewer",
      );
      expect(read("docs/handbook/agent-workflow.md")).toContain(
        "create-component",
      );
      expect(
        existsSync(path.join(root, `${dir}/skills/create-component/SKILL.md`)),
      ).toBe(true);
      expect(read(`${dir}/commands/handbook-review.md`)).toContain(
        "styling-reviewer",
      );
      expect(read(`${dir}/commands/handbook-review.md`)).toContain(
        "contentful-reviewer",
      );
    },
  );

  it.each(["claude", "cursor"] as const)(
    "keeps the agent instructions in AGENTS.md, imported by CLAUDE.md, for %s",
    async (agentTooling) => {
      const root = await runInTemp(
        baseAnswers({ agentTooling, projectName: `agents-md-${agentTooling}` }),
      );
      const read = (file: string) =>
        readFileSync(path.join(root, file), "utf-8");

      expect(read("CLAUDE.md")).toBe("@AGENTS.md\n");
      expect(read("BRAND.md")).toContain("brand-template");
      expect(read("DESIGN.md")).toContain("design-template");
      expect(read("docs/handbook/css.md")).toContain("DESIGN.md");
      expect(read("docs/handbook/llms.md")).toContain("../../DESIGN.md");
      expect(read("AGENTS.md")).toContain("BRAND.md");
      expect(read("docs/handbook/llms.md")).toContain("../../BRAND.md");
      expect(
        existsSync(
          path.join(
            root,
            `${agentTooling === "claude" ? ".claude" : ".cursor"}/skills/brand-setup/SKILL.md`,
          ),
        ),
      ).toBe(true);
      expect(read("AGENTS.md")).toContain("## About this project");
    },
  );

  it("documents browser tests and forms when those add-ons are on", async () => {
    const root = await runInTemp(
      baseAnswers({
        includeForms: true,
        includePlaywright: true,
        projectName: "addons-site",
      }),
    );
    const platform = readFileSync(
      path.join(root, "docs/handbook/platform.md"),
      "utf-8",
    );
    const patterns = readFileSync(
      path.join(root, "docs/handbook/patterns.md"),
      "utf-8",
    );

    expect(existsSync(path.join(root, "e2e/smoke.spec.ts"))).toBe(true);
    expect(platform).toContain("## Browser tests (Playwright)");
    expect(platform).toContain("pnpm test:e2e");
    expect(patterns).toContain("zodResolver");
  });

  it("keeps the Next.js docs index out of the context loaded every session", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "index-site" }));
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as { scripts: Record<string, string> };
    const claudeMd = readFileSync(path.join(root, "AGENTS.md"), "utf-8");

    expect(pkg.scripts["next:agents-md"]).toContain("--output docs/nextjs.md");
    expect(claudeMd).toContain("docs/nextjs.md");
    expect(claudeMd).not.toContain("NEXT-AGENTS-MD");
  });

  it.each(["cursor", "claude"] as const)(
    "keeps every file kickoff writes for %s out of .gitignore",
    async (agentTooling) => {
      const root = await runInTemp(
        baseAnswers({ agentTooling, projectName: `ignore-${agentTooling}` }),
      );
      spawnSync("git", ["init", "-q"], { cwd: root });

      const ignored = spawnSync(
        "git",
        ["ls-files", "--others", "--ignored", "--exclude-standard"],
        { cwd: root, encoding: "utf-8" },
      ).stdout;

      expect(ignored).toBe("");
    },
  );

  it("reminds about the handbook once per file per session", async () => {
    const root = await runInTemp(
      baseAnswers({ agentTooling: "claude", projectName: "nudge-site" }),
    );
    spawnSync("git", ["init", "-q"], { cwd: root });
    const nudge = (file: string, session: string) =>
      spawnSync("bash", [".claude/hooks/handbook-sync-nudge.sh"], {
        cwd: root,
        encoding: "utf-8",
        input: JSON.stringify({
          cwd: root,
          session_id: session,
          tool_input: { file_path: path.join(root, file) },
        }),
      }).stdout;

    expect(nudge("src/components/Footer/Footer.component.tsx", "s1")).toContain(
      "components.md",
    );
    expect(nudge("src/components/Footer/Footer.component.tsx", "s1")).toBe("");
    expect(nudge("src/styles/globals.module.css", "s1")).toContain("css.md");
    expect(nudge("src/components/Footer/Footer.component.tsx", "s2")).toContain(
      "components.md",
    );
  });

  it("runs the quality gate through rtk when it is installed", async () => {
    const root = await runInTemp(
      baseAnswers({
        agentTooling: "claude",
        includeClaudePipeline: true,
        projectName: "gate-site",
      }),
    );
    spawnSync("git", ["init", "-q"], { cwd: root });
    const bin = path.join(root, "fake-bin");
    mkdirSync(bin);
    writeFileSync(
      path.join(bin, "pnpm"),
      '#!/usr/bin/env bash\nif [ "$2" = tsc:ci ]; then echo "error TS2304: broken"; exit 2; fi\n',
      { mode: 0o755 },
    );
    const gate = (withRtk: boolean) => {
      if (withRtk) {
        writeFileSync(
          path.join(bin, "rtk"),
          '#!/usr/bin/env bash\nshift\nout="$("$@" 2>&1)"; code=$?\necho "[rtk] $out"\nexit $code\n',
          { mode: 0o755 },
        );
      } else {
        rmSync(path.join(bin, "rtk"), { force: true });
      }

      return spawnSync("bash", [".claude/hooks/quality-gate.sh"], {
        cwd: root,
        encoding: "utf-8",
        env: { ...process.env, PATH: `${bin}:/usr/bin:/bin:/opt/homebrew/bin` },
        input: JSON.stringify({ cwd: root }),
      }).stdout;
    };

    expect(gate(true)).toContain("[rtk] error TS2304: broken");
    expect(gate(false)).toContain("error TS2304: broken");
    expect(gate(false)).not.toContain("[rtk]");
  });

  it("injects the non-negotiables and the routing table at session start", async () => {
    const root = await runInTemp(
      baseAnswers({ agentTooling: "claude", projectName: "session-site" }),
    );
    const injected = spawnSync(
      "bash",
      [".claude/hooks/session-handbook-routing.sh"],
      {
        cwd: root,
        encoding: "utf-8",
        input: JSON.stringify({ cwd: root }),
      },
    ).stdout;

    expect(injected).toContain("| Any change, before anything else |");
    expect(injected).toContain("# Non-negotiables");
    expect(injected).toContain("| Always | Never | Page |");
    expect(injected).not.toContain("Outside this folder");
    expect(injected).not.toContain("Written for agents and tools");
  });

  it("recommends rtk for the agent tooling the project uses", async () => {
    for (const agentTooling of ["claude", "cursor"] as const) {
      const root = await runInTemp(
        baseAnswers({ agentTooling, projectName: `rtk-${agentTooling}` }),
      );
      const readme = readFileSync(path.join(root, "README.md"), "utf-8");
      const workflow = readFileSync(
        path.join(root, "docs/handbook/agent-workflow.md"),
        "utf-8",
      );

      expect(readme).toContain("brew install rtk");
      expect(readme).toContain(`rtk init --agent ${agentTooling}`);
      expect(workflow).toContain("rtk");
    }
  });

  it("sets up Vitest instead of Jest when testRunner is vitest", async () => {
    const root = await runInTemp(baseAnswers({ testRunner: "vitest" }));
    const read = (file: string) => readFileSync(path.join(root, file), "utf-8");
    const pkg = JSON.parse(read("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };

    expect(existsSync(path.join(root, "vitest.config.ts"))).toBe(true);
    expect(existsSync(path.join(root, "jest.config.ts"))).toBe(false);
    expect(existsSync(path.join(root, ".jest"))).toBe(false);
    expect(read(".vitest/setupTests.ts")).toContain(
      "@testing-library/jest-dom/vitest",
    );
    expect(pkg.scripts["test:ci"]).toBe("vitest run --passWithNoTests");
    expect(pkg.scripts["test:file"]).toBe("vitest run");
    expect(deps).toHaveProperty("vitest");
    expect(Object.keys(deps).filter((name) => /jest/.test(name))).toEqual([
      "@testing-library/jest-dom",
    ]);
    expect(read("tsconfig.json")).not.toContain('"jest"');
    expect(read("tsconfig.json")).toContain(".vitest/globals.d.ts");
    expect(read(".vitest/globals.d.ts")).toContain("vitest/globals");

    const jestUses = spawnSync(
      "grep",
      ["-rlE", "\\bjest\\.|@jest/", "src", "scripts", ".vitest"],
      { cwd: root, encoding: "utf-8" },
    );
    expect(jestUses.stdout).toBe("");
  });

  it("flags vi.mock of query hooks in Vitest projects", async () => {
    const root = await runInTemp(baseAnswers({ testRunner: "vitest" }));
    const rules = path.join(root, "handbookTestRules.mjs");

    writeFileSync(
      rules,
      stripTypeScriptTypes(
        readFileSync(
          path.join(root, "src/tests/utils/handbookTestRules.ts"),
          "utf-8",
        ),
      ),
    );

    const { validateFeatureTestSource } = (await import(rules)) as {
      validateFeatureTestSource: (
        filePath: string,
        source: string,
      ) => { rule: string }[];
    };

    expect(
      validateFeatureTestSource(
        "src/components/Thing/Thing.spec.tsx",
        'import { useThingQuery } from "src/hooks/queries/useThing";\nvi.mock("src/hooks/queries/useThing");\nvi.mocked(useThingQuery);\n',
      ).map((violation) => violation.rule),
    ).toEqual(["module-mock-query-hook", "module-mocked-query-hook"]);
    expect(
      readFileSync(
        path.join(root, "src/tests/mocks/mockNextNavigation.ts"),
        "utf-8",
      ),
    ).toContain(".vitest/setupTests.ts");
  });

  it("runs hook checks through the project's test runner", async () => {
    const root = await runInTemp(baseAnswers({ testRunner: "vitest" }));
    const hooksDir = path.join(root, ".cursor/hooks");
    const hooks = readdirSync(hooksDir)
      .map((file) => readFileSync(path.join(hooksDir, file), "utf-8"))
      .join("\n");

    expect(hooks).not.toContain("exec jest");

    const result = spawnSync(
      path.join(hooksDir, "block-query-hook-mocks.sh"),
      [],
      {
        cwd: root,
        encoding: "utf-8",
        input: JSON.stringify({
          tool_input: {
            content:
              'import { describe } from "vitest";\nvi.mock("src/hooks/queries/useThing");\n',
            file_path: path.join(root, "src/components/Thing/Thing.spec.tsx"),
          },
          tool_name: "Write",
        }),
      },
    );

    expect(result.stdout).toContain("src/hooks/queries");
    expect(result.stdout).toContain("deny");
  });

  it("blocks mocked() wrappers on query and mutation hooks", async () => {
    const root = await runInTemp(baseAnswers({ testRunner: "vitest" }));
    const runHook = (content: string) =>
      spawnSync(
        path.join(root, ".cursor/hooks/block-query-hook-mocks.sh"),
        [],
        {
          cwd: root,
          encoding: "utf-8",
          input: JSON.stringify({
            tool_input: {
              content,
              file_path: path.join(root, "src/components/Thing/Thing.spec.tsx"),
            },
            tool_name: "Write",
          }),
        },
      ).stdout;

    expect(
      runHook(
        'import { useSaveThingMutation } from "src/hooks/mutations/useSaveThing";\nvi.mocked(useSaveThingMutation);\n',
      ),
    ).toContain("src/hooks/mutations/");
    expect(
      runHook(
        "import { useThingQuery } from 'src/hooks/queries/useThing';\nvi.mocked(useThingQuery);\n",
      ),
    ).toContain("src/hooks/queries/");
    expect(
      runHook(
        'import { render } from "src/tests/test-utils";\nvi.mocked(fetch);\n',
      ),
    ).toBe("");
  });

  it("lets Sanity's Presentation tool preview the site with click-to-edit overlays", async () => {
    const root = await runInTemp(
      baseAnswers({ cms: "sanity", devPort: 4100, projectName: "sanity-ve" }),
    );
    const read = (file: string) => readFileSync(path.join(root, file), "utf-8");

    expect(read("sanity.config.ts")).toContain("presentationTool({");
    expect(read("sanity.config.ts")).toContain(
      'enable: "/api/draft-mode/enable"',
    );
    expect(read("sanity.config.ts")).toContain("http://localhost:4100");
    expect(read("src/app/api/draft-mode/enable/route.ts")).toContain(
      "defineEnableDraftMode",
    );
    expect(read("src/app/layout.tsx")).toContain("<SanityVisualEditing />");
    expect(read("src/sanity/visualEditing.tsx")).toContain("draftMode()");
    expect(read("src/sanity/client.ts")).toContain("stega:");
    expect(read("src/sanity/getPages.ts")).toContain("stegaClean(");
    expect(read("next.config.ts")).toContain(
      // A literal "\${" in the generated file, split so it isn't read as a template.
      "frame-ancestors 'self' $" +
        '{process.env.SANITY_STUDIO_URL ?? "http://localhost:3333"}',
    );
    expect(read(".env.local.example")).toContain("SANITY_STUDIO_URL=");
    expect(read(".env.local.example")).toContain("SANITY_STUDIO_PREVIEW_URL=");
  });

  it("lets only the Sanity Studio frame pages, and only in Sanity projects", async () => {
    const root = await runInTemp(
      baseAnswers({ cms: "contentful", projectName: "no-frames" }),
    );

    expect(
      readFileSync(path.join(root, "next.config.ts"), "utf-8"),
    ).not.toContain("frame-ancestors");
  });

  it("writes a Prismic scaffold with previews through Prismic's toolbar", async () => {
    const root = await runInTemp(baseAnswers({ cms: "prismic" }));
    const read = (file: string) => readFileSync(path.join(root, file), "utf-8");
    const pkg = JSON.parse(read("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };

    for (const file of [
      "prismic.config.json",
      "src/prismic/client.ts",
      "src/prismic/getPages.ts",
      "src/app/api/preview/route.ts",
      "src/app/api/exit-preview/route.ts",
      "src/app/api/revalidate/route.ts",
      "docs/handbook/prismic.md",
    ]) {
      expect(existsSync(path.join(root, file)), file).toBe(true);
    }

    expect(existsSync(path.join(root, "src/contentful"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/draft"))).toBe(false);
    expect(read("src/app/layout.tsx")).toContain(
      "<PrismicPreview repositoryName={repositoryName} />",
    );
    expect(read("next.config.ts")).toContain('hostname: "images.prismic.io"');
    expect(read("next.config.ts")).toContain("static.cdn.prismic.io");
    expect(read("tsconfig.json")).toContain(
      '"prismic.config.json": ["./prismic.config.json"]',
    );
    expect(
      read("src/components/ExitDraftModeLink/ExitDraftModeLink.component.tsx"),
    ).toContain("/api/exit-preview?redirect=");
    expect(pkg.dependencies).toHaveProperty("@prismicio/client");
    expect(pkg.dependencies).toHaveProperty("@prismicio/next");
    expect(pkg.dependencies).not.toHaveProperty("contentful");
    expect(pkg.scripts["types:prismic"]).toBe("prismic pull");

    const mentions = spawnSync(
      "grep",
      ["-rli", "contentful", ".", "--exclude-dir=node_modules"],
      { cwd: root, encoding: "utf-8" },
    );
    expect(mentions.stdout).toBe("");
  });

  it("renders Prismic slices and serves the slice simulator to the Page Builder", async () => {
    const root = await runInTemp(baseAnswers({ cms: "prismic" }));
    const read = (file: string) => readFileSync(path.join(root, file), "utf-8");
    const barrelHook = (file: string) =>
      spawnSync(path.join(root, ".cursor/hooks/block-barrel-files.sh"), [], {
        cwd: root,
        encoding: "utf-8",
        input: JSON.stringify({
          tool_input: { content: "", file_path: path.join(root, file) },
          tool_name: "Write",
        }),
      }).stdout;

    expect(read("src/slices/index.ts")).toContain("export const components");
    expect(read("src/app/slice-simulator/page.tsx")).toContain(
      "<SliceSimulator>",
    );
    expect(read("src/app/[slug]/page.tsx")).toContain(
      "<SliceZone components={components} slices={page.slices} />",
    );
    expect(read("src/prismic/getPages.ts")).toContain(
      "slices: page.data.slices",
    );
    expect(read("next.config.ts")).toContain('source: "/slice-simulator"');
    expect(read("next.config.ts")).toContain(
      "frame-ancestors 'self' https://*.prismic.io;",
    );
    expect(barrelHook("src/slices/Hero/index.tsx")).toBe("");
    expect(barrelHook("src/components/Hero/index.ts")).toContain("deny");
  });

  it("puts the slice simulator under [locale] with i18n", async () => {
    const root = await runInTemp(
      baseAnswers({ cms: "prismic", includeI18n: true }),
    );

    expect(
      existsSync(path.join(root, "src/app/[locale]/slice-simulator/page.tsx")),
    ).toBe(true);
    expect(existsSync(path.join(root, "src/app/slice-simulator"))).toBe(false);
    expect(readFileSync(path.join(root, "next.config.ts"), "utf-8")).toContain(
      'source: "/:locale/slice-simulator"',
    );
  });

  it("leaves slices out of Contentful projects", async () => {
    const root = await runInTemp(baseAnswers({ cms: "contentful" }));

    expect(existsSync(path.join(root, "src/slices"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/slice-simulator"))).toBe(false);
    expect(
      readFileSync(path.join(root, "next.config.ts"), "utf-8"),
    ).not.toContain("frame-ancestors");
  });

  it("keeps server-only secrets out of next.config env", async () => {
    const root = await runInTemp(
      baseAnswers({
        includeRecaptcha: true,
        includeResend: true,
        projectName: "secret-site",
      }),
    );
    const nextConfig = readFileSync(path.join(root, "next.config.ts"), "utf-8");
    for (const secret of [
      "VERCEL_API_TOKEN",
      "RESEND_API_KEY",
      "RECAPTCHA_SECRET_KEY",
      "CONTENTFUL_PREVIEW_API_KEY",
      "CONTENTFUL_PREVIEW_SECRET",
    ]) {
      expect(nextConfig).not.toContain(secret);
    }
    expect(nextConfig).toContain("RECAPTCHA_SITE_KEY");
  });

  it("pins dependency resolution to releases at least 7 days old", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "age-site" }));
    const workspace = readFileSync(
      path.join(root, "pnpm-workspace.yaml"),
      "utf-8",
    );
    expect(workspace).toContain("minimumReleaseAge: 10080");
  });

  it("keeps the staging release flow when includeClaudePipeline is false", async () => {
    const root = await runInTemp(
      baseAnswers({ agentTooling: "claude", projectName: "staging-site" }),
    );
    const ci = readFileSync(
      path.join(root, ".github/workflows/ci.yml"),
      "utf-8",
    );
    expect(ci).toContain("- staging");
    expect(existsSync(path.join(root, ".github/workflows/release.yml"))).toBe(
      true,
    );
    expect(existsSync(path.join(root, ".github/CODEOWNERS"))).toBe(false);
    expect(existsSync(path.join(root, "playwright.config.ts"))).toBe(false);
    const settings = JSON.parse(
      readFileSync(path.join(root, ".claude/settings.json"), "utf-8"),
    ) as { permissions?: unknown };
    expect(settings.permissions).toBeUndefined();
  });

  it("generates the hands-off pipeline when includeClaudePipeline is true", async () => {
    const root = await runInTemp(
      baseAnswers({
        agentTooling: "claude",
        includeClaudePipeline: true,
        projectName: "pipeline-site",
      }),
    );

    for (const file of [
      ".github/workflows/claude.yml",
      ".github/workflows/claude-review.yml",
      ".github/workflows/auto-merge.yml",
      ".github/workflows/preview-e2e.yml",
      ".github/workflows/production-smoke.yml",
      ".github/workflows/staging-smoke.yml",
      ".github/workflows/claude-fix.yml",
      "docs/working-with-claude.md",
      ".github/CODEOWNERS",
      ".github/pull_request_template.md",
      ".claude/hooks/quality-gate.sh",
      "playwright.config.ts",
      "e2e/smoke.spec.ts",
    ]) {
      expect(existsSync(path.join(root, file)), file).toBe(true);
    }
    for (const file of [
      ".github/workflows/release.yml",
      "scripts/verify-vercel-release.ts",
      "scripts/verify-vercel-for-release.sh",
    ]) {
      expect(existsSync(path.join(root, file)), file).toBe(false);
    }
    expect(
      readFileSync(
        path.join(root, ".claude/commands/handbook-review.md"),
        "utf-8",
      ),
    ).toContain("use `main`");

    const ci = readFileSync(
      path.join(root, ".github/workflows/ci.yml"),
      "utf-8",
    );
    expect(ci).toContain("- main");
    expect(ci).not.toContain("- staging");

    const review = readFileSync(
      path.join(root, ".github/workflows/claude-review.yml"),
      "utf-8",
    );
    expect(review).toContain("--json-schema");
    expect(review).toContain("steps.review.outputs.structured_output");

    const smoke = readFileSync(
      path.join(root, ".github/workflows/production-smoke.yml"),
      "utf-8",
    );
    expect(smoke).toContain("BASE_URL: https://example.com");
    expect(smoke).toContain("rollback");
    expect(smoke).toContain("gh issue create");

    const staging = readFileSync(
      path.join(root, ".github/workflows/staging-smoke.yml"),
      "utf-8",
    );
    expect(staging).toContain("vercel.deployment.ready");
    expect(staging).toContain(
      'alias set "$DEPLOYMENT_URL" staging.example.com',
    );
    expect(staging).toContain("BASE_URL: https://staging.example.com");

    const fix = readFileSync(
      path.join(root, ".github/workflows/claude-fix.yml"),
      "utf-8",
    );
    expect(fix).toContain("workflows: [CI, Claude Review Gate]");
    expect(fix).toContain(
      "startsWith(github.event.workflow_run.head_branch, 'claude/')",
    );
    expect(fix).toContain("<!-- claude-fix-escalated -->");

    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf-8"),
    ) as {
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    expect(pkg.scripts["test:e2e"]).toBe("playwright test");
    expect(pkg.scripts.typecheck).toBeDefined();
    expect(pkg.scripts["lint:check"]).toContain("origin/main");
    expect(pkg.devDependencies["@playwright/test"]).toBeDefined();

    const settings = JSON.parse(
      readFileSync(path.join(root, ".claude/settings.json"), "utf-8"),
    ) as {
      hooks: { Stop: { hooks: { command: string }[] }[] };
      permissions: { allow: string[]; deny: string[] };
    };
    expect(settings.permissions.deny).toContain("Edit(./.github/**)");
    expect(settings.permissions.allow).toContain("Bash(git revert:*)");
    expect(
      settings.hooks.Stop.map((entry) => entry.hooks[0]?.command),
    ).toContain(".claude/hooks/quality-gate.sh");

    const claudeMd = readFileSync(path.join(root, "AGENTS.md"), "utf-8");
    expect(claudeMd).toContain("Hands-off pipeline");
    expect(claudeMd).toContain("Working with non-technical requesters");
    expect(claudeMd).toContain("src/copy/");
    const releases = readFileSync(
      path.join(root, "docs/handbook/releases.md"),
      "utf-8",
    );
    expect(releases).toContain("Hands-off Claude pipeline");
    expect(releases).not.toContain("make release");
  });

  it("handbook-sync-check runs in a Claude project and suggests chapters", async () => {
    const root = await runInTemp(
      baseAnswers({ agentTooling: "claude", projectName: "sync-site" }),
    );
    const git = (...args: string[]) =>
      spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...args], {
        cwd: root,
        encoding: "utf-8",
      });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "init");

    writeFileSync(
      path.join(root, "src/components/Button/Button.component.tsx"),
      "export const Button = () => null;\nexport default Button;\n",
    );
    git("commit", "-qam", "change component");
    const failing = spawnSync(
      "bash",
      ["scripts/handbook-sync-check.sh", "HEAD~1"],
      {
        cwd: root,
        encoding: "utf-8",
      },
    );
    expect(failing.status).toBe(1);
    expect(failing.stderr).toContain("components.md");

    writeFileSync(
      path.join(root, "docs/handbook/components.md"),
      "# Components\n",
    );
    git("commit", "-qam", "update handbook");
    const passing = spawnSync(
      "bash",
      ["scripts/handbook-sync-check.sh", "HEAD~2"],
      {
        cwd: root,
        encoding: "utf-8",
      },
    );
    expect(passing.status).toBe(0);
  });

  it("generates knip config, svg mock, and CI knip step", async () => {
    const root = await runInTemp(baseAnswers({ projectName: "knip-site" }));
    const knip = JSON.parse(
      readFileSync(path.join(root, "knip.json"), "utf-8"),
    ) as {
      ignore: string[];
      ignoreDependencies: string[];
    };

    expect(knip.ignore).toContain("scripts/**");
    expect(knip.ignoreDependencies).toContain("jest-mock");
    expect(knip.ignoreDependencies).not.toContain("@svgr/webpack");
    expect(knip.ignoreDependencies).not.toContain("styled-components");
    expect(existsSync(path.join(root, "cssprops.d.ts"))).toBe(false);
    expect(existsSync(path.join(root, "src/tests/mocks/svgMock.tsx"))).toBe(
      true,
    );

    const ci = readFileSync(
      path.join(root, ".github/workflows/ci.yml"),
      "utf-8",
    );
    expect(ci).toContain("pnpm knip:ci");
  });

  it("dry-run does not write any files", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const prev = process.cwd();
    const dir = mkdtempSync(path.join(tmpdir(), "kickoff-dry-"));
    try {
      process.chdir(dir);
      await generateProject(baseAnswers({ projectName: "dry-site" }), {
        dryRun: true,
      });
      expect(readdirSync(dir).length).toBe(0);
    } finally {
      logSpy.mockRestore();
      process.chdir(prev);
      rmSync(dir, { force: true, maxRetries: 3, recursive: true });
    }
  });
});
