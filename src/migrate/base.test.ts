import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderProject } from "../generator.js";
import type { ProjectAnswers } from "../types.js";
import { validateProjectAnswers } from "../validateAnswers.js";
import { planMigration } from "./apply.js";
import { type FetchKickoff, renderBase } from "./base.js";
import { OURS_MARKER } from "./markers.js";
import { mergeThreeWay } from "./merge.js";

const ANSWERS = validateProjectAnswers(
  JSON.parse(
    readFileSync(
      path.resolve(
        import.meta.dirname,
        "../../fixtures/scaffold-e2e/cursor-static.json",
      ),
      "utf-8",
    ),
  ),
) as ProjectAnswers;

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
});

// A stand-in for an old kickoff release: it rejects designSource like a
// release from before that answer existed, then writes two files and an env
// example kickoff must never read.
const fakeRelease =
  (dependencies: Record<string, string> = { chalk: "^6.0.0" }): FetchKickoff =>
  (_version, dir) => {
    const root = path.join(dir, "package");
    mkdirSync(path.join(root, "dist"), { recursive: true });
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ dependencies, name: "@nthoftype/kickoff" }),
    );
    writeFileSync(
      path.join(root, "dist/index.js"),
      `import "chalk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const answers = JSON.parse(readFileSync(process.argv[3], "utf-8"));
if ("designSource" in answers) {
  console.error("✖ Invalid answers: Unknown field: designSource");
  process.exit(1);
}
mkdirSync("docs/handbook", { recursive: true });
writeFileSync("docs/handbook/css.md", "# CSS\\n\\nfor " + answers.siteName + "\\n");
writeFileSync(".env.local.example", "SECRET=1\\n");
`,
    );
    chmodSync(path.join(root, "dist/index.js"), 0o755);
    return root;
  };

describe("renderBase", () => {
  it("runs the old release with the answers it understands and reads what it wrote", () => {
    const base = renderBase(
      "1.4.0",
      { ...ANSWERS, designSource: "" },
      fakeRelease(),
    );

    expect(base).toEqual(
      new Map([["docs/handbook/css.md", "# CSS\n\nfor E2E Cursor Static\n"]]),
    );
  });

  it("gives up when the release can't be fetched, needs a missing package, or fails", () => {
    expect(renderBase("1.4.0", ANSWERS, () => undefined)).toBeUndefined();
    expect(
      renderBase(
        "1.4.0",
        ANSWERS,
        fakeRelease({ "not-a-real-kickoff-dependency": "1" }),
      ),
    ).toBeUndefined();
    expect(
      renderBase("1.4.0", ANSWERS, (version, dir) => {
        const root = fakeRelease({})(version, dir) as string;
        writeFileSync(path.join(root, "dist/index.js"), "process.exit(2);\n");
        return root;
      }),
    ).toBeUndefined();
  });
});

describe("mergeThreeWay", () => {
  const base = "one\ntwo\nthree\nfour\nfive\n";

  it("applies changes from both sides when they don't overlap", () => {
    expect(
      mergeThreeWay(
        "one\ntwo (ours)\nthree\nfour\nfive\n",
        base,
        "one\ntwo\nthree\nfour\nfive (kickoff)\n",
        "1.6.0",
      ),
    ).toEqual({
      conflicts: false,
      content: "one\ntwo (ours)\nthree\nfour\nfive (kickoff)\n",
    });
  });

  it("marks only the lines both sides changed", () => {
    const merged = mergeThreeWay(
      "one\nTWO\nthree\nfour\nfive\n",
      base,
      "one\n2\nthree\nfour\nfive (kickoff)\n",
      "1.6.0",
    );

    expect(merged?.conflicts).toBe(true);
    expect(merged?.content).toBe(
      `one\n${OURS_MARKER}\nTWO\n=======\n2\n>>>>>>> kickoff 1.6.0\nthree\nfour\nfive (kickoff)\n`,
    );
  });
});

describe("planMigration with a base", () => {
  const answers = ANSWERS;

  it("merges an edited file with kickoff's changes, and replaces an untouched one", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kickoff-base-plan-"));
    dirs.push(root);
    const rendered = await renderProject(answers);
    const css = rendered.get("docs/handbook/css.md")?.content ?? "";
    const react = rendered.get("docs/handbook/react.md")?.content ?? "";
    // The original lacked kickoff's latest first paragraph; the project added
    // a rule at the end and left react.md alone.
    const [title, , ...rest] = css.split("\n");
    const original = [title, "", "Old intro.", ...rest].join("\n");
    mkdirSync(path.join(root, "docs/handbook"), { recursive: true });
    writeFileSync(
      path.join(root, "docs/handbook/css.md"),
      `${original}\n## Ours\n\nLogical properties only.\n`,
    );
    writeFileSync(path.join(root, "docs/handbook/react.md"), "# Old React\n");

    const plan = planMigration({
      answers,
      base: new Map([
        ["docs/handbook/css.md", original],
        ["docs/handbook/react.md", "# Old React\n"],
      ]),
      files: {},
      migrations: [
        {
          steps: () => [
            { kind: "update", path: "docs/handbook/css.md" },
            { kind: "update", path: "docs/handbook/react.md" },
          ],
          summary: "test",
          version: "9.0.0",
        },
      ],
      rendered,
      root,
      toVersion: "9.0.0",
    });

    expect(plan.outcomes).toEqual([
      { path: "docs/handbook/css.md", result: "merged" },
      { path: "docs/handbook/react.md", result: "updated" },
    ]);
    expect(plan.conflicts).toEqual([]);
    expect(plan.changes.get("docs/handbook/css.md")?.content).toBe(
      `${css}\n## Ours\n\nLogical properties only.\n`,
    );
    expect(plan.changes.get("docs/handbook/react.md")?.content).toBe(react);
  });

  it("merges a moved file against the original at its old path", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kickoff-base-plan-"));
    dirs.push(root);
    const rendered = await renderProject(answers);
    const agents = rendered.get("AGENTS.md")?.content ?? "";
    writeFileSync(path.join(root, "CLAUDE.md"), agents);

    const plan = planMigration({
      answers,
      base: new Map([["CLAUDE.md", agents]]),
      files: {},
      migrations: [
        {
          steps: () => [
            { from: "CLAUDE.md", kind: "move", to: "AGENTS.md" },
            { kind: "update", path: "AGENTS.md" },
          ],
          summary: "test",
          version: "9.0.0",
        },
      ],
      rendered,
      root,
      toVersion: "9.0.0",
    });

    expect(plan.conflicts).toEqual([]);
    expect(plan.changes.get("AGENTS.md")?.content).toBe(agents);
  });
});
