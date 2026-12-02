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
import {
  getBiomePluginMessages,
  HANDBOOK_BUILTIN_RULES,
} from "./templates/biome.js";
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
    (finding) =>
      finding.rule === "plugin" ||
      finding.rule === "lint/style/noEnum" ||
      (HANDBOOK_BUILTIN_RULES as readonly string[]).includes(finding.rule),
  );

const messageFor = (start: string): string =>
  getBiomePluginMessages().find((message) =>
    message.startsWith(start),
  ) as string;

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

      const format = spawnSync(biomeBin, ["format", "biome.json"], {
        cwd: root,
        encoding: "utf-8",
      });
      expect(format.status, `${format.stdout}${format.stderr}`).toBe(0);
    },
  );

  it("scope Biome's own import and barrel rules to src/, minus generated CMS files", async () => {
    const root = await generate(answers({ cms: "sanity" }));
    writeFiles(root, {
      "scripts/probe.ts": 'export { probe } from "../src/probe";\n',
      "src/components/Probe/index.ts":
        'export { Probe } from "src/components/Probe/Probe.component";\n',
      "src/components/Probe/Probe.component.tsx":
        'import { helper } from "../helper";\nexport const Probe = () => helper;\n',
      "src/sanity/types.ts": 'export * from "../generated";\n',
    });

    expect(
      handbookFindings(lint(root))
        .map(({ file, line, rule }) => `${file}:${line} ${rule}`)
        .sort(),
    ).toEqual([
      "src/components/Probe/Probe.component.tsx:1 lint/style/noRestrictedImports",
      "src/components/Probe/index.ts:1 lint/performance/noBarrelFile",
    ]);
  });

  it.each([
    ["Jest", "jest"],
    ["Vitest", "vitest"],
  ] as const)(
    "pass the cases the project ships, with %s",
    async (_, testRunner) => {
      const root = await generate(answers({ testRunner }));
      mkdirSync(path.join(root, "node_modules/.bin"), { recursive: true });
      symlinkSync(biomeBin, path.join(root, "node_modules/.bin/biome"));

      const result = spawnSync(
        process.execPath,
        ["--test", "tools/biome/plugins/plugin-cases.mjs"],
        { cwd: root, encoding: "utf-8" },
      );

      expect(result.stdout).toMatch(/^ℹ pass [1-9]\d*$/m);
      expect(result.stdout, result.stdout).toMatch(/^ℹ fail 0$/m);
      expect(result.status).toBe(0);
    },
  );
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

describe("format-biome.mjs", () => {
  const unformatted = "export const total = (a:number,b:number)=>a+b\n";
  const formatted = "export const total = (a: number, b: number) => a + b;\n";

  const runHook = (
    root: string,
    tooling: "claude" | "cursor",
    phase: "edit" | "stop",
    input: Record<string, unknown> = {},
  ) =>
    spawnSync(path.join(root, `.${tooling}/hooks/format-biome.mjs`), [phase], {
      cwd: root,
      encoding: "utf-8",
      env: { ...process.env, CLAUDE_PROJECT_DIR: root },
      input: JSON.stringify(input),
    }).stdout;

  const committed = async (a: ProjectAnswers, withBiome = true) => {
    const root = await generate(a);
    if (withBiome) {
      mkdirSync(path.join(root, "node_modules/.bin"), { recursive: true });
      symlinkSync(biomeBin, path.join(root, "node_modules/.bin/biome"));
    }
    const git = (...args: string[]) =>
      spawnSync(
        "git",
        [
          "-c",
          "user.name=kickoff",
          "-c",
          "user.email=kickoff@example.com",
          ...args,
        ],
        { cwd: root },
      );
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "init", "--no-verify");
    return root;
  };

  const read = (root: string, file: string) =>
    readFileSync(path.join(root, file), "utf-8");

  it("formats the file an agent edited, and only that file", async () => {
    const root = await committed(answers({ agentTooling: "claude" }));
    writeFiles(root, {
      "src/utils/other.helpers.ts": unformatted,
      "src/utils/sum.helpers.ts": unformatted,
    });

    expect(
      runHook(root, "claude", "edit", {
        tool_input: { file_path: path.join(root, "src/utils/sum.helpers.ts") },
      }),
    ).toBe("");
    expect(read(root, "src/utils/sum.helpers.ts")).toBe(formatted);
    expect(read(root, "src/utils/other.helpers.ts")).toBe(unformatted);
  });

  it("formats every changed file at stop and asks Claude to keep it, once", async () => {
    const root = await committed(answers({ agentTooling: "claude" }));
    writeFiles(root, {
      "docs/notes.md": "a  b\n",
      "src/utils/sum.helpers.ts": unformatted,
    });

    const output = JSON.parse(runHook(root, "claude", "stop")) as {
      decision: string;
      reason: string;
    };

    expect(output.decision).toBe("block");
    expect(output.reason).toContain("src/utils/sum.helpers.ts");
    expect(output.reason).not.toContain("docs/notes.md");
    expect(read(root, "src/utils/sum.helpers.ts")).toBe(formatted);
    expect(runHook(root, "claude", "stop")).toBe("");

    writeFiles(root, { "src/utils/sum.helpers.ts": unformatted });
    expect(runHook(root, "claude", "stop", { stop_hook_active: true })).toBe(
      "",
    );
  });

  it("gives Cursor the formatted files as a follow-up", async () => {
    const root = await committed(answers());
    writeFiles(root, { "src/styles/extra.css": ".a{color:red}\n" });

    expect(JSON.parse(runHook(root, "cursor", "stop"))).toEqual({
      followup_message: expect.stringContaining("src/styles/extra.css"),
    });
  });

  it("stays quiet when the project has no Biome installed", async () => {
    const root = await committed(answers({ agentTooling: "claude" }), false);
    writeFiles(root, { "src/utils/sum.helpers.ts": unformatted });

    expect(runHook(root, "claude", "stop")).toBe("");
    expect(read(root, "src/utils/sum.helpers.ts")).toBe(unformatted);
  });
});
