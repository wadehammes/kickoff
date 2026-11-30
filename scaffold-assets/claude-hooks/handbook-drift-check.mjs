#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_REPORTED = 20;

const PNPM_BUILTINS = new Set([
  "add",
  "audit",
  "dlx",
  "exec",
  "install",
  "list",
  "outdated",
  "remove",
  "run",
  "store",
  "up",
  "why",
]);

// kickoff fills these in for projects with a CMS.
const CMS_DIR = null;
const CMS_REMINDER = "";

const ROUTING_FOOTER =
  "Routing: docs/handbook/llms.md. Chapters most often left stale: platform.md (scripts, CI), env.md (env vars, next.config), testing.md (test setup, mocks), factories.md, source-layout.md (where files live), architecture.md (directory map, data flow), README.md (the setup a new engineer follows on day one).";

const readStdin = async () => {
  const chunks = [];

  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf8");
};

const git = (args) => {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
};

const lines = (value) => value.split("\n").filter(Boolean);

const handbookDocs = () => {
  try {
    return readdirSync("docs/handbook")
      .filter((name) => name.endsWith(".md"))
      .sort()
      .map((name) => join("docs/handbook", name));
  } catch {
    return [];
  }
};

const docPaths = () =>
  [...handbookDocs(), "README.md", "AGENTS.md"].filter((doc) =>
    existsSync(doc),
  );

const withoutFencedCode = (markdown) => {
  const kept = [];
  let fence = null;

  for (const line of markdown.split("\n")) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];

    if (fence === null && marker) {
      fence = marker;
    } else if (
      fence !== null &&
      marker &&
      marker[0] === fence[0] &&
      marker.length >= fence.length &&
      line.trim() === marker
    ) {
      fence = null;
    } else if (fence === null) {
      kept.push(line);
    }
  }

  return kept.join("\n");
};

export const headingSlugs = (path) => {
  const slugs = new Set();

  for (const [, heading] of withoutFencedCode(readFileSync(path, "utf8")).matchAll(
    /^#+\s+(.*)$/gm,
  )) {
    slugs.add(
      heading
        .replaceAll("`", "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_\s-]/gu, "")
        .trim()
        .replaceAll(" ", "-"),
    );
  }

  return slugs;
};

export const findBrokenLinks = (docs = docPaths()) => {
  const broken = [];

  for (const doc of docs) {
    const base = dirname(doc) || ".";

    for (const [, target] of withoutFencedCode(readFileSync(doc, "utf8")).matchAll(
      /\[[^\]]+\]\(([^)\s]+)\)/g,
    )) {
      if (/^([a-z][a-z0-9+.-]*:|#)/i.test(target)) {
        continue;
      }

      const [path, anchor] = target.split("#");

      if (!path) {
        continue;
      }

      const resolved = normalize(join(base, path));

      if (!existsSync(resolved)) {
        broken.push(`${doc}: ${target} (file does not exist)`);
      } else if (
        anchor &&
        resolved.endsWith(".md") &&
        !headingSlugs(resolved).has(anchor)
      ) {
        broken.push(`${doc}: ${target} (no such heading)`);
      }
    }
  }

  return broken;
};

// Each Biome handbook plugin's message ends with the section that states its rule.
export const findBrokenPluginLinks = (root = ".") => {
  const dir = "tools/biome/plugins";
  let plugins;

  try {
    plugins = readdirSync(join(root, dir))
      .filter((name) => name.endsWith(".grit"))
      .sort();
  } catch {
    return [];
  }

  return plugins.flatMap((name) => {
    const plugin = join(dir, name);
    const [, page, anchor] =
      readFileSync(join(root, plugin), "utf8").match(
        /See (docs\/handbook\/[\w-]+\.md)(?:#([\w-]+))?\./,
      ) ?? [];

    if (!page) {
      return [`${plugin}: the message doesn't end with a handbook link`];
    }
    if (!existsSync(join(root, page))) {
      return [`${plugin}: ${page} (file does not exist)`];
    }
    return anchor && !headingSlugs(join(root, page)).has(anchor)
      ? [`${plugin}: ${page}#${anchor} (no such heading)`]
      : [];
  });
};

const fencedAndInlineCodeIn = (body) => [
  ...[...body.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map(([, code]) => code),
  ...[...body.matchAll(/`([^`\n]+)`/g)].map(([, code]) => code),
];

const findMissingScripts = () => {
  let scripts;

  try {
    scripts = new Set(
      Object.keys(
        JSON.parse(readFileSync("package.json", "utf8")).scripts ?? {},
      ),
    );
  } catch {
    return [];
  }

  const missing = new Set();

  for (const doc of docPaths()) {
    for (const snippet of fencedAndInlineCodeIn(readFileSync(doc, "utf8"))) {
      for (const [, name] of snippet.matchAll(/\bpnpm ([a-z][a-z0-9:_-]*)/g)) {
        if (PNPM_BUILTINS.has(name) || scripts.has(name)) {
          continue;
        }

        missing.add(`${doc}: \`pnpm ${name}\` is not a script in package.json`);
      }
    }
  }

  return [...missing].sort().slice(0, MAX_REPORTED);
};

export const collectFindings = () => {
  const changed = [
    ...new Set([
      ...lines(git(["diff", "--name-only", "HEAD"])),
      ...lines(git(["ls-files", "--others", "--exclude-standard"])),
    ]),
  ].sort();

  const matching = (pattern) => changed.filter((file) => pattern.test(file));

  const codeChanged = matching(/^src\/(?!copy\/).*\.(ts|tsx|css)$/);
  const opsChanged = matching(
    /^(package\.json|(?:jest|vitest)\.config\.ts|next\.config\.ts|biome\.json|knip\.json|tools\/biome\/.*|stylelint\.config\.mjs|pnpm-workspace\.yaml|Makefile|\.tool-versions|\.(?:jest|vitest)\/.*|\.github\/.*|scripts\/.*|i18next\.config\.ts)$/,
  );
  const docsChanged = matching(
    /^(docs\/handbook\/.*\.md|README\.md|AGENTS\.md|CLAUDE\.md)$/,
  );
  const cmsChanged = CMS_DIR ? matching(CMS_DIR) : [];
  const movedOrDeleted = lines(
    git(["diff", "--name-only", "--diff-filter=DR", "HEAD"]),
  );

  const findings = [];
  const brokenLinks = [...findBrokenLinks(), ...findBrokenPluginLinks()].slice(
    0,
    MAX_REPORTED,
  );
  const missingScripts = findMissingScripts();

  if (brokenLinks.length > 0) {
    findings.push(
      `Broken handbook links (a referenced file moved, was renamed, or the heading changed) — fix the link or the doc text:\n${brokenLinks.join("\n")}`,
    );
  }

  if (missingScripts.length > 0) {
    findings.push(
      `Docs reference pnpm scripts that no longer exist — update the doc to the real script name (or add the script):\n${missingScripts.join("\n")}`,
    );
  }

  if (cmsChanged.length > 0 && existsSync(".env.local")) {
    findings.push(CMS_REMINDER);
  }

  if (codeChanged.length + opsChanged.length > 0 && docsChanged.length === 0) {
    const scope = [];

    if (codeChanged.length > 0) {
      scope.push(`Changed code:\n${codeChanged.join("\n")}`);
    }

    if (opsChanged.length > 0) {
      scope.push(
        `Changed config/ops (documented in platform.md for scripts and CI, env.md for env vars and next.config, testing.md for test runner config):\n${opsChanged.join("\n")}`,
      );
    }

    findings.push(
      `This session changed code or config but no handbook chapter. If any change affects how we build things, name the matching page and section (docs/handbook/llms.md routes them) and update it, asking the engineer first if AGENTS.md says to. If nothing documented changed, you may stop.\n\n${scope.join("\n")}`,
    );
  }

  if (movedOrDeleted.length > 0) {
    findings.push(
      `This session renamed or deleted files. Grep the handbook and README for each old path — a moved file leaves a dead link and a wrong instruction behind:\n${movedOrDeleted.join("\n")}`,
    );
  }

  return findings;
};

const main = async () => {
  let payload = {};

  try {
    payload = JSON.parse(await readStdin());
  } catch {
    payload = {};
  }

  if (payload.stop_hook_active === true) {
    return;
  }

  process.chdir(process.env.CLAUDE_PROJECT_DIR ?? ".");

  const findings = collectFindings();

  if (findings.length === 0) {
    return;
  }

  const reason = `Handbook-drift check:\n\n${findings.join("\n\n")}\n\n${ROUTING_FOOTER}`;

  process.stdout.write(JSON.stringify({ decision: "block", reason }));
};

const isEntryPoint = () => {
  try {
    return (
      realpathSync(process.argv[1] ?? "") ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
};

if (isEntryPoint()) {
  await main();
}
