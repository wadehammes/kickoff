import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Cms, ProjectAnswers, ProjectType } from "../types.js";

const PROJECT_TYPES: Record<string, ProjectType> = {
  "a careers or landing page": "careers",
  "a content site or blog": "content",
  "a marketing site": "marketing",
  "a web app": "app",
};

const readText = (root: string, file: string): string => {
  const full = path.join(root, file);
  return existsSync(full) ? readFileSync(full, "utf-8") : "";
};

const titleCase = (name: string): string =>
  name
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const expandHex = (hex: string | undefined, fallback: string): string => {
  if (!hex) {
    return fallback;
  }
  return /^#[0-9a-f]{3}$/i.test(hex)
    ? `#${[...hex.slice(1)].map((digit) => digit + digit).join("")}`
    : hex;
};

const isUrl = (value: string | undefined): value is string => {
  try {
    new URL(value ?? "");
    return true;
  } catch {
    return false;
  }
};

/**
 * Best guess at the answers a project was generated with, from the files
 * kickoff wrote: package.json, the agent folder, workflows, and a few
 * generated sources. `kickoff migrate` asks the person to confirm it. Never
 * reads env files.
 */
export const detectAnswers = (root: string): ProjectAnswers => {
  const pkg = JSON.parse(readText(root, "package.json") || "{}") as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    name?: string;
    scripts?: Record<string, string>;
  };
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const has = (name: string) => name in deps;
  const exists = (file: string) => existsSync(path.join(root, file));

  const projectName = (pkg.name ?? path.basename(root))
    .replace(/^@[^/]+\//, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const cms: Cms = has("next-sanity")
    ? "sanity"
    : has("@prismicio/client")
      ? "prismic"
      : has("contentful")
        ? "contentful"
        : "none";

  const agentTooling = exists(".claude") ? "claude" : "cursor";

  const instructions =
    readText(root, "AGENTS.md") || readText(root, "CLAUDE.md");
  const about =
    instructions.match(/## About this project\n\n(.+)\n/)?.[1] ?? "";
  const summary = about.match(/^(.+?) is (a [^.]+)\.\s*(.*)$/);

  const siteName =
    readText(root, "src/copy/global.ts").match(/siteName: "([^"]+)"/)?.[1] ??
    summary?.[1] ??
    titleCase(projectName);

  const [, stagingUrl, prodUrl] =
    readText(root, "src/utils/environment.helpers.ts").match(
      /return "([^"]+)";\n {2}}\n\n {2}return "([^"]+)";/,
    ) ?? [];

  const variables = readText(root, "src/styles/variables.css");
  const color = (token: string) =>
    variables.match(
      new RegExp(`--color-${token}:\\s*(#[0-9a-fA-F]{3,6});`),
    )?.[1];

  const devPort = Number(pkg.scripts?.dev?.match(/-p (\d+)/)?.[1] ?? 3000);

  return {
    agentTooling,
    bgColor: expandHex(color("bg"), "#ffffff"),
    cms,
    designDirection: "",
    designSource: "",
    devPort,
    extraPackages: [],
    hosting:
      exists("src/app/api/refresh-content") ||
      exists("docs/handbook/refresh-content.md")
        ? "vercel"
        : "other",
    includeClaudePipeline:
      agentTooling === "claude" &&
      exists(".github/workflows/claude-review.yml"),
    includeForms: has("react-hook-form"),
    includeGA: has("@next/third-parties"),
    includeI18n: has("next-intl"),
    includePlaywright: has("@playwright/test"),
    includeRecaptcha: has("react-google-recaptcha"),
    includeResend: has("resend"),
    primaryColor: expandHex(color("primary"), "#000000"),
    prodUrl: isUrl(prodUrl) ? prodUrl : `https://${projectName}.com`,
    projectDescription: summary?.[3] ?? "",
    projectName,
    projectType: PROJECT_TYPES[summary?.[2] ?? ""] ?? "marketing",
    siteName,
    stagingUrl: isUrl(stagingUrl)
      ? stagingUrl
      : `https://staging.${projectName}.com`,
    testRunner: has("vitest") ? "vitest" : "jest",
    textColor: expandHex(color("text"), "#000000"),
    useCurrentDir: true,
  };
};
