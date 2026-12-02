import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import { generateProject, renderProject } from "../generator.js";
import {
  getKickoffVersion,
  hashContent,
  MANIFEST_FILE,
  readManifest,
} from "../manifest.js";
import type { ProjectAnswers } from "../types.js";
import {
  applyMigration,
  compareVersions,
  isVersion,
  pendingMigrations,
  planMigration,
} from "./apply.js";
import { detectAnswers } from "./detect.js";
import { OURS_MARKER, theirsMarker, withConflictMarkers } from "./markers.js";
import { MIGRATIONS } from "./migrations.js";
import { getMigrationPrompt } from "./prompt.js";
import type { Migration } from "./types.js";

const answers = (overrides: Partial<ProjectAnswers> = {}): ProjectAnswers => ({
  agentTooling: "cursor",
  bgColor: "#ffffff",
  cms: "none",
  designDirection: "",
  designSource: "",
  devPort: 3000,
  extraPackages: [],
  hosting: "vercel",
  includeClaudePipeline: false,
  includeForms: false,
  includeGA: false,
  includeI18n: false,
  includePlaywright: false,
  includeRecaptcha: false,
  includeResend: false,
  primaryColor: "#112233",
  prodUrl: "https://example.com",
  projectDescription: "A site for testing migrations.",
  projectName: "migrate-site",
  projectType: "content",
  siteName: "Migrate Site",
  stagingUrl: "https://staging.example.com",
  testRunner: "jest",
  textColor: "#000000",
  useCurrentDir: false,
  ...overrides,
});

const roots: string[] = [];
let previousCwd: string | undefined;

afterEach(() => {
  if (previousCwd !== undefined) {
    process.chdir(previousCwd);
    previousCwd = undefined;
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, maxRetries: 3, recursive: true });
  }
});

const tempDir = (): string => {
  const dir = mkdtempSync(path.join(tmpdir(), "kickoff-migrate-"));
  roots.push(dir);
  return dir;
};

const generate = async (a: ProjectAnswers): Promise<string> => {
  const dir = tempDir();
  previousCwd ??= process.cwd();
  process.chdir(dir);
  await generateProject(a);
  return path.join(dir, a.projectName);
};

const writeFiles = (root: string, files: Record<string, string>) => {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
};

const read = (root: string, file: string) =>
  readFileSync(path.join(root, file), "utf-8");

describe("versions", () => {
  it("compares versions by number, not by text", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareVersions("1.5.0", "1.5.1")).toBeLessThan(0);
    expect(compareVersions("1.5.1", "1.5.1")).toBe(0);
    expect(isVersion("1.4.0")).toBe(true);
    expect(isVersion("v1.4")).toBe(false);
  });

  it("runs only the migrations newer than the project's version, oldest first", () => {
    const versions = (from: string) =>
      pendingMigrations(from).map((migration) => migration.version);

    expect(versions("1.4.0")).toEqual([
      "1.5.0",
      "1.5.1",
      "1.5.2",
      "1.6.0",
      "1.7.0",
      "1.8.0",
      "1.8.1",
    ]);
    expect(versions("1.5.0")).toEqual([
      "1.5.1",
      "1.5.2",
      "1.6.0",
      "1.7.0",
      "1.8.0",
      "1.8.1",
    ]);
    expect(versions("1.5.2")).toEqual(["1.6.0", "1.7.0", "1.8.0", "1.8.1"]);
    expect(
      pendingMigrations("1.4.0", "1.5.1").map((migration) => migration.version),
    ).toEqual(["1.5.0", "1.5.1"]);
    expect(versions("1.6.0")).toEqual(["1.7.0", "1.8.0", "1.8.1"]);
    expect(versions("1.7.0")).toEqual(["1.8.0", "1.8.1"]);
    expect(versions("1.7.1")).toEqual(["1.8.0", "1.8.1"]);
    expect(versions("1.8.0")).toEqual(["1.8.1"]);
    expect(versions("1.8.1")).toEqual([]);
  });

  it("lists each release once, in order", () => {
    const versions = MIGRATIONS.map((migration) => migration.version);

    expect(versions.every(isVersion)).toBe(true);
    expect(new Set(versions).size).toBe(versions.length);
    expect(
      [...versions].sort(compareVersions),
      "MIGRATIONS is oldest first",
    ).toEqual(versions);
  });
});

describe("withConflictMarkers", () => {
  it("marks only the lines that differ", () => {
    const marked = withConflictMarkers(
      "# Title\n\nkept\nours\nend\n",
      "# Title\n\nkept\ntheirs\nend\n",
      "1.6.0",
    );

    expect(marked).toBe(
      `# Title\n\nkept\n${OURS_MARKER}\nours\n=======\ntheirs\n${theirsMarker("1.6.0")}\nend\n`,
    );
  });

  it("leaves identical files alone", () => {
    expect(withConflictMarkers("same\n", "same\n", "1.6.0")).toBe("same\n");
  });
});

describe("migrations", () => {
  it("only name files kickoff writes for some project", async () => {
    const rendered = new Set<string>();
    for (const a of [
      answers(),
      answers({ testRunner: "vitest" }),
      answers({ agentTooling: "claude", includeClaudePipeline: true }),
    ]) {
      for (const file of (await renderProject(a)).keys()) {
        rendered.add(file);
      }
    }
    const named = MIGRATIONS.flatMap((migration) =>
      [answers(), answers({ agentTooling: "claude" })].flatMap((a) =>
        migration
          .steps(a)
          .flatMap((step) =>
            step.kind === "create" || step.kind === "update"
              ? [step.path]
              : step.kind === "move"
                ? [step.to]
                : [],
          ),
      ),
    );

    const unknown = named.filter((file) =>
      file.endsWith("/")
        ? ![...rendered].some((path) => path.startsWith(file))
        : !rendered.has(file),
    );

    expect(unknown).toEqual([]);
  });

  it("add the Biome plugin test script to package.json once", () => {
    const step = MIGRATIONS.find((migration) => migration.version === "1.7.0")
      ?.steps(answers())
      .find(
        (candidate) =>
          candidate.kind === "transform" && candidate.path === "package.json",
      );
    if (step?.kind !== "transform") {
      throw new Error("1.7.0 has no package.json transform");
    }

    const added = step.apply(
      '{\n  "name": "site",\n  "scripts": {\n    "dev": "next dev"\n  }\n}\n',
    );

    expect(added).toBe(
      '{\n  "name": "site",\n  "scripts": {\n    "test:biome-plugins": "node --test tools/biome/plugins/plugin-cases.mjs",\n    "dev": "next dev"\n  }\n}\n',
    );
    expect(step.apply(added as string)).toBe(added);
    expect(step.apply('{ "name": "site" }\n')).toBeUndefined();
  });

  it("only remove files kickoff no longer writes", async () => {
    for (const a of [answers(), answers({ agentTooling: "claude" })]) {
      const rendered = await renderProject(a);
      const removed = MIGRATIONS.flatMap((migration) =>
        migration
          .steps(a)
          .flatMap((step) => (step.kind === "remove" ? [step.path] : [])),
      );

      expect(removed.length).toBeGreaterThan(0);
      expect(removed.filter((file) => rendered.has(file))).toEqual([]);
    }
  });

  it("delete files kickoff stopped writing, unless the project changed them", async () => {
    const a = answers();
    const root = tempDir();
    const why = "Biome checks this rule now";
    const script = "kickoff's script\n";
    const migration: Migration = {
      steps: () => [
        { kind: "remove", path: "hooks/recorded.sh", why },
        { kind: "remove", path: "hooks/original.sh", why },
        { kind: "remove", path: "hooks/edited.sh", why },
        { kind: "remove", path: "hooks/gone.sh", why },
      ],
      summary: "test",
      version: "9.0.0",
    };
    writeFiles(root, {
      "hooks/edited.sh": `${script}a local tweak\n`,
      "hooks/original.sh": script,
      "hooks/recorded.sh": script,
    });

    const plan = planMigration({
      answers: a,
      base: new Map([
        ["hooks/edited.sh", script],
        ["hooks/original.sh", script],
      ]),
      files: { "hooks/recorded.sh": hashContent(script) },
      migrations: [migration],
      rendered: await renderProject(a),
      root,
      toVersion: "9.0.0",
    });
    applyMigration(root, plan);

    expect(plan.outcomes).toEqual([
      { path: "hooks/recorded.sh", result: "removed" },
      { path: "hooks/original.sh", result: "removed" },
      { note: "edited here", path: "hooks/edited.sh", result: "kept" },
    ]);
    expect(existsSync(path.join(root, "hooks/recorded.sh"))).toBe(false);
    expect(existsSync(path.join(root, "hooks/original.sh"))).toBe(false);
    expect(read(root, "hooks/edited.sh")).toContain("a local tweak");
    expect(plan.tasks).toEqual([
      `\`hooks/edited.sh\`: kickoff no longer writes this file (${why}). This project changed it, so delete it unless something here still uses it.`,
    ]);
    expect(plan.manifest.files).not.toHaveProperty("hooks/recorded.sh");
  });

  it("bring a 1.4.0 project up to date without touching files it never changed", async () => {
    const a = answers();
    const root = await generate(a);
    // Roll the project back to what 1.4.0 wrote: instructions in CLAUDE.md, no
    // 1.5 files, and the 1.5 reviewers still unquoted. No manifest yet.
    writeFiles(root, { "CLAUDE.md": read(root, "AGENTS.md") });
    for (const file of [
      "AGENTS.md",
      "BRAND.md",
      "DESIGN.md",
      ".cursor/agents",
      ".cursor/skills",
      MANIFEST_FILE,
    ]) {
      rmSync(path.join(root, file), { force: true, recursive: true });
    }
    writeFiles(root, {
      ".gitignore": read(root, ".gitignore").replace(
        "!.cursor/agents/\n!.cursor/skills/\n",
        "",
      ),
    });

    const plan = planMigration({
      answers: a,
      files: {},
      migrations: pendingMigrations("1.4.0"),
      rendered: await renderProject(a),
      root,
      toVersion: "1.7.0",
    });
    applyMigration(root, plan);

    expect(read(root, "CLAUDE.md")).toBe("@AGENTS.md\n");
    expect(read(root, "AGENTS.md")).toContain("## About this project");
    expect(existsSync(path.join(root, "BRAND.md"))).toBe(true);
    expect(existsSync(path.join(root, "DESIGN.md"))).toBe(true);
    expect(read(root, ".cursor/agents/styling-reviewer.md")).toMatch(
      /^description: "/m,
    );
    expect(read(root, ".gitignore")).toContain(
      "!.cursor/commands/\n!.cursor/agents/\n!.cursor/skills/\n",
    );
    // Files that already match kickoff's copy never get markers.
    expect(plan.conflicts).toEqual([]);
    expect(plan.tasks).toHaveLength(3);
    expect(plan.tasks.at(-1)).toContain("Biome now checks accessible markup");
    expect(existsSync(path.join(root, "tools/biome/plugins"))).toBe(true);

    const manifest = readManifest(root);
    expect(typeof manifest).toBe("object");
    expect(manifest && typeof manifest === "object" && manifest.version).toBe(
      "1.7.0",
    );
  });

  it("replace a file kickoff wrote, and mark one the project edited", async () => {
    const a = answers();
    const root = tempDir();
    const migration: Migration = {
      steps: () => [
        { kind: "update", path: "docs/handbook/css.md" },
        { kind: "update", path: "docs/handbook/react.md" },
        { kind: "update", path: "docs/handbook/testing.md" },
      ],
      summary: "test",
      version: "9.0.0",
    };
    writeFiles(root, {
      "docs/handbook/css.md": "# CSS\n\nkickoff's old line\n",
      "docs/handbook/react.md": "# React\n\nthis project's line\n",
    });

    const plan = planMigration({
      answers: a,
      files: {
        "docs/handbook/css.md": hashContent("# CSS\n\nkickoff's old line\n"),
        "docs/handbook/react.md": hashContent("# React\n\nkickoff's line\n"),
      },
      migrations: [migration],
      rendered: await renderProject(a),
      root,
      toVersion: "9.0.0",
    });
    applyMigration(root, plan);

    expect(plan.outcomes).toEqual([
      { path: "docs/handbook/css.md", result: "updated" },
      { path: "docs/handbook/react.md", result: "conflict" },
      {
        note: "removed from this project",
        path: "docs/handbook/testing.md",
        result: "skipped",
      },
    ]);
    expect(read(root, "docs/handbook/css.md")).not.toContain("old line");
    expect(read(root, "docs/handbook/react.md")).toContain(
      `${OURS_MARKER}\nthis project's line`,
    );
    expect(existsSync(path.join(root, "docs/handbook/testing.md"))).toBe(false);
  });

  it("change nothing in a project that's already current", async () => {
    for (const a of [
      answers(),
      answers({ agentTooling: "claude", includeClaudePipeline: true }),
    ]) {
      const root = await generate(a);
      const plan = planMigration({
        answers: a,
        files: {},
        migrations: pendingMigrations("1.4.0"),
        rendered: await renderProject(a),
        root,
        toVersion: "1.7.0",
      });

      expect(plan.changes.size).toBe(0);
      expect(plan.conflicts).toEqual([]);
      expect(plan.tasks.join("\n")).not.toContain("Merge what's still useful");
    }
  });

  it("mark a file once when several releases change it", async () => {
    const a = answers();
    const root = tempDir();
    writeFiles(root, { "docs/handbook/css.md": "# CSS\n\nours\n" });
    const update: Migration = {
      steps: () => [{ kind: "update", path: "docs/handbook/css.md" }],
      summary: "test",
      version: "9.0.0",
    };

    const plan = planMigration({
      answers: a,
      files: {},
      migrations: [update, { ...update, version: "9.1.0" }],
      rendered: await renderProject(a),
      root,
      toVersion: "9.1.0",
    });

    expect(plan.conflicts).toEqual(["docs/handbook/css.md"]);
    expect(
      plan.changes.get("docs/handbook/css.md")?.content.split(OURS_MARKER),
    ).toHaveLength(2);
  });

  it("leave a move to the agent when the destination exists", async () => {
    const a = answers();
    const root = tempDir();
    writeFiles(root, {
      "AGENTS.md": "# Ours\n",
      "CLAUDE.md": "# Old instructions\n",
    });

    const plan = planMigration({
      answers: a,
      files: {},
      migrations: [
        {
          steps: () => [{ from: "CLAUDE.md", kind: "move", to: "AGENTS.md" }],
          summary: "test",
          version: "9.0.0",
        },
      ],
      rendered: await renderProject(a),
      root,
      toVersion: "9.0.0",
    });

    expect(plan.changes.size).toBe(0);
    expect(plan.tasks[0]).toContain(
      "Merge what's still useful from `CLAUDE.md`",
    );
  });

  it("quote the frontmatter of reviewers and skills the project wrote itself", async () => {
    const a = answers({ agentTooling: "claude" });
    const root = tempDir();
    writeFiles(root, {
      ".claude/agents/custom-reviewer.md":
        "---\nname: custom-reviewer\ndescription: Checks things: carefully\n---\n\nBody: stays.\n",
      ".claude/agents/quoted.md":
        '---\nname: quoted\ndescription: "Already: fine"\n---\n',
    });

    const plan = planMigration({
      answers: a,
      files: {},
      migrations: pendingMigrations("1.5.0").slice(0, 1),
      rendered: await renderProject(a),
      root,
      toVersion: "1.5.1",
    });

    expect(plan.outcomes).toEqual([
      { path: ".claude/agents/custom-reviewer.md", result: "transformed" },
    ]);
    expect(plan.changes.get(".claude/agents/custom-reviewer.md")?.content).toBe(
      '---\nname: custom-reviewer\ndescription: "Checks things: carefully"\n---\n\nBody: stays.\n',
    );
  });
});

describe("manifest", () => {
  it("records the version, answers, and a hash of every file kickoff wrote", async () => {
    const a = answers({ agentTooling: "claude" });
    const root = await generate(a);
    const manifest = readManifest(root);

    if (manifest === undefined || typeof manifest === "string") {
      throw new Error(`no manifest: ${manifest}`);
    }
    expect(manifest.version).toBe(getKickoffVersion());
    expect(manifest.answers).toEqual(a);
    expect(manifest.files["AGENTS.md"]).toBe(
      hashContent(read(root, "AGENTS.md")),
    );
    expect(Object.keys(manifest.files)).not.toContain(MANIFEST_FILE);
  });
});

describe("detectAnswers", () => {
  it.each([
    answers(),
    answers({
      agentTooling: "claude",
      cms: "sanity",
      hosting: "other",
      includeForms: true,
      includeI18n: true,
      testRunner: "vitest",
    }),
    answers({
      agentTooling: "claude",
      cms: "prismic",
      devPort: 3100,
      includeClaudePipeline: true,
      includeGA: true,
      includePlaywright: true,
      includeRecaptcha: true,
      includeResend: true,
      projectType: "app",
    }),
    answers({
      cms: "contentful",
      primaryColor: "#abc",
      projectDescription: "",
    }),
  ])(
    "recovers the answers a project was made with ($agentTooling, $cms)",
    async (a) => {
      const root = await generate(a);
      rmSync(path.join(root, MANIFEST_FILE));

      expect(detectAnswers(root)).toEqual({
        ...a,
        primaryColor: a.primaryColor === "#abc" ? "#aabbcc" : a.primaryColor,
        useCurrentDir: true,
      });
    },
  );
});

describe("edge cases", () => {
  it("marks two separate hunks with the shared line between them", () => {
    expect(withConflictMarkers("a\nX\nb\nY\nc", "a\nP\nb\nQ\nc", "1.6.0")).toBe(
      `a\n${OURS_MARKER}\nX\n=======\nP\n${theirsMarker("1.6.0")}\nb\n${OURS_MARKER}\nY\n=======\nQ\n${theirsMarker("1.6.0")}\nc`,
    );
  });

  it("applies a move and makes new scripts executable", async () => {
    const a = answers();
    const root = tempDir();
    writeFiles(root, { "OLD.md": "# Old\n" });

    const plan = planMigration({
      answers: a,
      files: {},
      migrations: [
        {
          steps: () => [
            { from: "OLD.md", kind: "move", to: "NEW.md" },
            { kind: "create", path: ".cursor/hooks/_lib.sh" },
          ],
          summary: "test",
          version: "9.0.0",
        },
      ],
      rendered: await renderProject(a),
      root,
      toVersion: "9.0.0",
    });
    applyMigration(root, plan);

    expect(existsSync(path.join(root, "OLD.md"))).toBe(false);
    expect(read(root, "NEW.md")).toBe("# Old\n");
    expect(
      statSync(path.join(root, ".cursor/hooks/_lib.sh")).mode & 0o111,
    ).not.toBe(0);
  });

  it("hands a transform it can't apply to the agent, and leaves files without frontmatter alone", async () => {
    const a = answers();
    const root = tempDir();
    writeFiles(root, {
      ".cursor/agents/notes.md": "No frontmatter: here.\n",
      "README.md": "# Site\n",
    });

    const plan = planMigration({
      answers: a,
      files: {},
      migrations: [
        ...pendingMigrations("1.5.0").slice(0, 1),
        {
          steps: () => [
            {
              apply: () => undefined,
              describe: "Rename the site.",
              kind: "transform",
              path: "README.md",
            },
            {
              apply: () => "never",
              describe: "unused",
              kind: "transform",
              path: "MISSING.md",
            },
          ],
          summary: "test",
          version: "9.0.0",
        },
      ],
      rendered: await renderProject(a),
      root,
      toVersion: "9.0.0",
    });

    expect(plan.changes.size).toBe(0);
    expect(plan.tasks).toEqual(["`README.md`: Rename the site."]);
  });

  it("writes a prompt with only conflicts, or only tasks", () => {
    const conflictsOnly = getMigrationPrompt({
      conflicts: ["a.md"],
      from: "1.4.0",
      tasks: [],
      to: "1.6.0",
    });
    const tasksOnly = getMigrationPrompt({
      conflicts: [],
      from: "1.4.0",
      tasks: ["Do it."],
      to: "1.6.0",
    });

    expect(conflictsOnly).not.toContain("## Also do these");
    expect(tasksOnly).not.toContain("## Resolve conflicts");
  });

  it("falls back to sensible answers when the files don't say", () => {
    const root = tempDir();
    writeFiles(root, {
      "package.json": JSON.stringify({
        dependencies: { contentful: "1" },
        name: "@acme/My_Site",
      }),
    });

    expect(detectAnswers(root)).toMatchObject({
      bgColor: "#ffffff",
      cms: "contentful",
      devPort: 3000,
      prodUrl: "https://my-site.com",
      projectName: "my-site",
      projectType: "marketing",
      siteName: "My Site",
      stagingUrl: "https://staging.my-site.com",
    });

    writeFiles(root, { "package.json": "" });
    expect(detectAnswers(root).projectName).toBe(
      path
        .basename(root)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    );
  });
});

describe("getMigrationPrompt", () => {
  it("lists the conflicts and tasks, and how to finish", () => {
    const prompt = getMigrationPrompt({
      conflicts: ["docs/handbook/css.md"],
      from: "1.4.0",
      tasks: ["Point docs at AGENTS.md."],
      to: "1.6.0",
    });

    expect(prompt).toContain("from version 1.4.0 to 1.6.0");
    expect(prompt).toContain("- `docs/handbook/css.md`");
    expect(prompt).toContain("- Point docs at AGENTS.md.");
    expect(prompt).toContain(theirsMarker("1.6.0"));
  });
});
