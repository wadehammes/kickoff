import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import { generateProject } from "./generator.js";
import { getBiomePluginMessages } from "./templates/biome.js";
import type { ProjectAnswers } from "./types.js";
import { validateProjectAnswers } from "./validateAnswers.js";

// kickoff's own Biome is the same 2.x line generated projects pin.
const biomeBin = path.resolve(
  import.meta.dirname,
  "../node_modules/.bin/biome",
);

const FIXTURE = JSON.parse(
  readFileSync(
    path.resolve(
      import.meta.dirname,
      "../fixtures/scaffold-e2e/cursor-static.json",
    ),
    "utf-8",
  ),
) as Record<string, unknown>;

const answers = (overrides: Partial<ProjectAnswers> = {}): ProjectAnswers => {
  const validated = validateProjectAnswers({ ...FIXTURE, ...overrides });
  if (typeof validated === "string") {
    throw new Error(validated);
  }
  return validated;
};

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

const generate = async (a: ProjectAnswers): Promise<string> => {
  const previous = process.cwd();
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "kickoff-biome-")));
  roots.push(root);
  process.chdir(root);
  try {
    await generateProject(a);
  } finally {
    process.chdir(previous);
  }
  return root;
};

const writeFiles = (root: string, files: Record<string, string>) => {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
};

type Finding = { file: string; line: number; rule: string; message: string };

const lint = (root: string, ...files: string[]): Finding[] =>
  spawnSync(
    biomeBin,
    ["lint", "--reporter=github", "--max-diagnostics=none", ...files],
    { cwd: root, encoding: "utf-8" },
  )
    .stdout.split("\n")
    .flatMap((line) => {
      const match = line.match(
        /^::(?:error|warning) title=([^,]+),file=([^,]+),line=(\d+),.*?::(.*)$/,
      );
      return match
        ? [
            {
              file: path.relative(root, match[2] as string),
              line: Number(match[3]),
              message: match[4] as string,
              rule: match[1] as string,
            },
          ]
        : [];
    });

const handbookFindings = (findings: Finding[]) =>
  findings.filter(
    (finding) => finding.rule === "plugin" || finding.rule.endsWith("noEnum"),
  );

const messageFor = (start: string): string =>
  getBiomePluginMessages().find((message) =>
    message.startsWith(start),
  ) as string;

const byLocation = (
  a: { at: string; message: string },
  b: { at: string; message: string },
) =>
  a.at.localeCompare(b.at, "en", { numeric: true }) ||
  a.message.localeCompare(b.message);

describe("Biome handbook plugins", () => {
  it.each([
    [
      "cursor with Contentful and Vitest",
      { cms: "contentful", testRunner: "vitest" },
    ],
    [
      "claude with Sanity and the pipeline",
      { agentTooling: "claude", cms: "sanity", includeClaudePipeline: true },
    ],
    [
      "claude with Prismic and i18n",
      { agentTooling: "claude", cms: "prismic", includeI18n: true },
    ],
  ] as const)(
    "pass on the code kickoff generates (%s)",
    async (_, overrides) => {
      const root = await generate(
        answers(overrides as Partial<ProjectAnswers>),
      );

      expect(handbookFindings(lint(root))).toEqual([]);
    },
  );

  it("catch each rule, and leave the handbook's own patterns alone", async () => {
    const root = await generate(answers());
    writeFiles(root, {
      "src/components/Bad/Bad.component.tsx": [
        'import classNames from "classnames";',
        'import type { FC } from "react";',
        'import { helper } from "../../utils/helper";',
        'import styles from "./Bad.module.css";',
        "export function Bad() { return null; }",
        "export const Typed: FC = () => null;",
        "export const Conditional = ({ isOpen }: { isOpen: boolean }) => {",
        "  const tmp = isOpen && styles.open;",
        "  const temperature = classNames(styles.menu, { [styles.open]: isOpen });",
        "  return <div className={classNames(tmp, temperature, helper)} />;",
        "};",
        'enum Color { Red = "red" }',
        "export const red = Color.Red;",
        "export function* sequence() { yield 1; }",
        "class StrayFactory extends BaseFactory<string> {}",
        "export const stray = new StrayFactory();",
        "",
      ].join("\n"),
      "src/components/Bad/Bad.module.css": [
        ".menu {",
        "  margin-top: 4px;",
        "  scroll-margin-top: 8px;",
        "",
        "  @media (width >= 800px) {",
        "    color: red;",
        "  }",
        "}",
        "",
        "@media (width >= 1120px) {",
        "  .menu {",
        "    color: blue;",
        "  }",
        "}",
        "",
        "@custom-media --wide (width >= 800px);",
        "",
      ].join("\n"),
      "src/components/Bad/Bad.po.tsx":
        'import { screen } from "@testing-library/react";\nexport const find = () => screen.getByTestId("rhBad");\n',
      "src/components/Bad/Bad.spec.tsx": [
        'import { useThingQuery } from "src/hooks/queries/useThingQuery";',
        'jest.mock("src/hooks/queries/useThingQuery");',
        "jest.mocked(useThingQuery);",
        'jest.mock("src/api/urls");',
        "jest.mocked(fetch);",
        "",
      ].join("\n"),
      "src/components/Bad/index.ts":
        'export { Bad } from "src/components/Bad/Bad.component";\n',
      "src/hooks/queries/useThingQuery.spec.ts":
        'describe("useThingQuery", () => {});\n',
      "src/tests/factories/Kept.factory.ts":
        "export class KeptFactory extends BaseFactory<string> {}\n",
    });

    const findings = handbookFindings(lint(root, "src"))
      .map(({ file, line, message, rule }) => ({
        at: `${file}:${line}`,
        message: rule === "plugin" ? message : rule,
      }))
      .sort(byLocation);

    expect(findings).toEqual(
      [
        ["src/components/Bad/Bad.component.tsx:3", messageFor("Import with")],
        ["src/components/Bad/Bad.component.tsx:5", messageFor("Use an arrow")],
        ["src/components/Bad/Bad.component.tsx:6", messageFor("Type props")],
        [
          "src/components/Bad/Bad.component.tsx:8",
          messageFor("Combine classes"),
        ],
        ["src/components/Bad/Bad.component.tsx:8", messageFor("Name what")],
        ["src/components/Bad/Bad.component.tsx:12", "lint/style/noEnum"],
        [
          "src/components/Bad/Bad.component.tsx:15",
          messageFor("Factories live"),
        ],
        [
          "src/components/Bad/Bad.module.css:2",
          messageFor("Don't use margin-top"),
        ],
        ["src/components/Bad/Bad.module.css:10", messageFor("Nest @media")],
        ["src/components/Bad/Bad.module.css:16", messageFor("Use range media")],
        ["src/components/Bad/Bad.po.tsx:2", messageFor("Page objects")],
        ["src/components/Bad/Bad.spec.tsx:2", messageFor("Mock src/api/urls")],
        ["src/components/Bad/Bad.spec.tsx:3", messageFor("Mock src/api/urls")],
        ["src/components/Bad/index.ts:1", messageFor("Don't re-export")],
        [
          "src/hooks/queries/useThingQuery.spec.ts:1",
          messageFor("Don't write specs"),
        ],
      ]
        .map(([at, message]) => ({ at, message }))
        .sort(byLocation),
    );
  });
});

describe("lint-handbook-edit.mjs", () => {
  const runHook = (
    root: string,
    tooling: "claude" | "cursor",
    phase: "before" | "after",
    file: string,
  ) =>
    spawnSync(
      path.join(root, `.${tooling}/hooks/lint-handbook-edit.mjs`),
      [phase],
      {
        cwd: root,
        encoding: "utf-8",
        env: { ...process.env, CLAUDE_PROJECT_DIR: root },
        input: JSON.stringify({
          tool_input: { file_path: path.join(root, file) },
          tool_use_id: "edit-1",
        }),
      },
    ).stdout;

  const edit = (
    root: string,
    tooling: "claude" | "cursor",
    file: string,
    content: string,
  ) => {
    runHook(root, tooling, "before", file);
    writeFiles(root, { [file]: content });
    return runHook(root, tooling, "after", file);
  };

  const withBiome = async (a: ProjectAnswers) => {
    const root = await generate(a);
    mkdirSync(path.join(root, "node_modules/.bin"), { recursive: true });
    symlinkSync(biomeBin, path.join(root, "node_modules/.bin/biome"));
    return root;
  };

  it("blocks Claude on a rule the edit broke, not one the file already broke", async () => {
    const root = await withBiome(answers({ agentTooling: "claude" }));
    const file = "src/utils/legacy.helpers.ts";
    writeFiles(root, { [file]: "export function legacy() { return 1; }\n" });

    expect(
      edit(
        root,
        "claude",
        file,
        "export function legacy() { return 1; }\nexport const count = 2;\n",
      ),
    ).toBe("");

    const output = JSON.parse(
      edit(
        root,
        "claude",
        file,
        "export function legacy() { return 1; }\nexport const tmp = 2;\n",
      ),
    ) as { decision: string; reason: string };

    expect(output.decision).toBe("block");
    expect(output.reason).toContain("src/utils/legacy.helpers.ts");
    expect(output.reason).toContain(`${messageFor("Name what")} (line 2)`);
    expect(output.reason).not.toContain("arrow function");
  });

  it("gives Cursor the break as context, and skips files Biome doesn't lint", async () => {
    const root = await withBiome(answers());

    expect(
      JSON.parse(
        edit(
          root,
          "cursor",
          "src/styles/extra.css",
          ".a {\n  margin-top: 4px;\n}\n",
        ),
      ),
    ).toEqual({
      additional_context: expect.stringContaining(
        `${messageFor("Don't use margin-top")} (line 2)`,
      ),
    });
    expect(edit(root, "cursor", "docs/notes.md", "margin-top: 4px\n")).toBe("");
  });

  it("follows a project path through a symlink, which Biome can't", async () => {
    const root = await withBiome(answers({ agentTooling: "claude" }));
    const link = `${root}-link`;
    symlinkSync(root, link);
    roots.push(link);

    expect(
      edit(link, "claude", "src/utils/x.helpers.ts", "export const tmp = 1;\n"),
    ).toContain(messageFor("Name what"));
  });

  it("stays quiet when the project has no Biome installed", async () => {
    const root = await generate(answers({ agentTooling: "claude" }));

    expect(
      edit(root, "claude", "src/utils/x.helpers.ts", "export const tmp = 1;\n"),
    ).toBe("");
  });
});
