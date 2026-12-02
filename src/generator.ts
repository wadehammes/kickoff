import path from "node:path";
import process from "node:process";
import fsExtra from "fs-extra";

const { ensureDir, writeFile } = fsExtra;

import {
  getKickoffVersion,
  hashContent,
  MANIFEST_FILE,
  serializeManifest,
} from "./manifest.js";
import { getCms } from "./templates/cms/index.js";
import type { CmsAdapter } from "./templates/cms/types.js";
import {
  DEFAULT_VERSIONS,
  usesPlaywright,
  usesVercel,
  type Versions,
} from "./templates/config.js";
import { sortImports } from "./templates/imports.js";
import {
  type AgentHookScriptName,
  BIOME_PLUGIN_TEST,
  FORMAT_BIOME_HOOK,
  getAgentHookScriptContent,
  getAgentsMd,
  getApiHelpers,
  getApiUrls,
  getAppError,
  getAppErrorCSS,
  getAppFonts,
  getAppLayout,
  getAppLoading,
  getAppManifest,
  getAppNotFound,
  getAppPage,
  getAppProviders,
  getAppRobots,
  getAppSitemap,
  getAppToast,
  getAppToastMock,
  getArrayHelpers,
  getArrayHelpersSpec,
  getAutoMergeWorkflow,
  getBaseFactory,
  getBasePageObject,
  getBiomeConfig,
  getBiomePluginFiles,
  getBiomePluginTest,
  getBrandMd,
  getBrowserslistrc,
  getButtonComponent,
  getButtonCSS,
  getCIWorkflow,
  getClaudeFixWorkflow,
  getClaudeHookScriptNames,
  getClaudeHooksLib,
  getClaudeHooksReadme,
  getClaudeMd,
  getClaudeReviewWorkflow,
  getClaudeSettingsJson,
  getClaudeWorkflow,
  getCodeowners,
  getCollapsibleComponent,
  getCollapsibleCSS,
  getCommonInterfaces,
  getConstants,
  getCopyGlobal,
  getCursorHookScriptNames,
  getCursorHooksJson,
  getCursorHooksLib,
  getCursorHooksReadme,
  getCursorRulesHandbook,
  getDependabotConfig,
  getDeployActiveRoute,
  getDeployBuildStatsComponent,
  getDeployBuildStatsRoute,
  getDeployButtonComponent,
  getDeployButtonPO,
  getDeployButtonTest,
  getDeployPageComponent,
  getDeployPageCSS,
  getDeployProgressStorage,
  getDeployProgressStorageSpec,
  getDeployQueryKeys,
  getDeployRoute,
  getDeployStatusRoute,
  getDeployTypes,
  getDesignMd,
  getDevWithPreview,
  getE2eSmokeSpec,
  getEditorConfig,
  getEnvironmentHelpers,
  getEnvironmentHelpersSpec,
  getEnvLocalExample,
  getExitDraftModeLink,
  getFactoryHelpers,
  getFieldErrorMessageComponent,
  getFooterComponent,
  getFooterCSS,
  getFormatBiomeMjs,
  getGitCommitSh,
  getGithooksCommitMsg,
  getGitignore,
  getGlobalError,
  getGlobalsCSS,
  getHandbookAgentWorkflow,
  getHandbookApiRoutes,
  getHandbookArchitecture,
  getHandbookComponents,
  getHandbookConventions,
  getHandbookCss,
  getHandbookDataStorage,
  getHandbookDecisions,
  getHandbookDistribution,
  getHandbookDriftCheckMjs,
  getHandbookEnv,
  getHandbookFactories,
  getHandbookGlossary,
  getHandbookIntegrations,
  getHandbookLanguages,
  getHandbookLlms,
  getHandbookNonNegotiables,
  getHandbookPatterns,
  getHandbookPlatform,
  getHandbookReact,
  getHandbookReadme,
  getHandbookRefreshContent,
  getHandbookReleases,
  getHandbookReviewCommand,
  getHandbookSourceLayout,
  getHandbookSyncCheckSh,
  getHandbookTesting,
  getI18nCopyGlobal,
  getI18nProxyTs,
  getI18nRequest,
  getI18nRootLayout,
  getI18nRootNotFound,
  getI18nRouting,
  getJestConfig,
  getKeysMatch,
  getKnipConfig,
  getLabelerWorkflow,
  getLabelerYml,
  getLanguageSwitcherComponent,
  getLanguageSwitcherCSS,
  getLintHandbookEditMjs,
  getLocaleLayout,
  getLocalePage,
  getLocaleSlugPage,
  getMakefile,
  getMockIntersectionObserver,
  getMockMatchMedia,
  getMockNextNavigation,
  getNavigationComponent,
  getNavigationCSS,
  getNextConfig,
  getNextEnvDeclaration,
  getNextUpgradeWorkflow,
  getNotFoundPageComponent,
  getNotFoundPageCSS,
  getNpmrc,
  getPackageJson,
  getPlaywrightConfig,
  getPnpmWorkspace,
  getPostcssConfig,
  getPreviewE2eWorkflow,
  getPreviewLocal,
  getProductionSmokeWorkflow,
  getProxyTs,
  getPullRequestTemplate,
  getQualityGateSh,
  getReadme,
  getRefreshContentAccess,
  getRefreshContentAccessSpec,
  getRefreshContentPage,
  getReleaseWorkflow,
  getReviewerFiles,
  getRichTextDocumentFactory,
  getRuntimeVariablesJson,
  getScaffoldSh,
  getSchema,
  getScriptsTsConfig,
  getSetEnvVars,
  getSetupTests,
  getSkillFiles,
  getStagingSmokeWorkflow,
  getStopChecksSh,
  getStringHelpers,
  getStringHelpersSpec,
  getStyleHelpers,
  getStylelintConfig,
  getSvgMock,
  getTestRunner,
  getToastHostComponent,
  getToastHostCSS,
  getToolVersions,
  getTsConfig,
  getTypesReactDts,
  getUiReadme,
  getUrlHelpers,
  getUrlHelpersSpec,
  getUseDeployBuildStatsQuery,
  getUseDeployMonitor,
  getUseIsBrowser,
  getUseTriggerDeployMutation,
  getVariablesCSS,
  getVercelDeploymentStatus,
  getVercelDeploymentStatusSpec,
  getVerifyVercelForReleaseSh,
  getVerifyVercelRelease,
  getVerifyVercelReleaseTestMjs,
  getVitestConfig,
  getVitestSetupTests,
  getWatchReleaseSh,
  getWorkingWithClaudeGuide,
  LINT_HANDBOOK_EDIT_HOOK,
  QUALITY_GATE_HOOK_SCRIPT_NAME,
  toVitest,
  usesVitest,
} from "./templates/index.js";
import type { ProjectAnswers } from "./types.js";

export type GenerateProjectOptions = {
  dryRun?: boolean;
  verbose?: boolean;
  versions?: Versions;
};

type Write = (
  relativePath: string,
  content: string,
  options?: { executable?: boolean },
) => Promise<void>;

// Templates are written for Jest; Vitest projects get them translated.
const forTestRunner = (
  a: ProjectAnswers,
  relativePath: string,
  content: string,
): string =>
  usesVitest(a) &&
  !relativePath.startsWith("e2e/") &&
  /\.(spec|test)\.tsx?$|\.po\.tsx$|^src\/tests\/mocks\//.test(relativePath)
    ? toVitest(content)
    : content;

/** A file as kickoff renders it, before anything is written to disk. */
export type RenderedFile = { content: string; executable: boolean };

const render = (
  a: ProjectAnswers,
  relativePath: string,
  template: string,
): string => {
  const content = forTestRunner(a, relativePath, template);
  return content.endsWith("\n") ? content : `${content}\n`;
};

const createWriter = (
  a: ProjectAnswers,
  root: string,
  { dryRun = false, verbose = false }: GenerateProjectOptions = {},
  written?: Map<string, string>,
): Write => {
  return async (relativePath, template, options) => {
    const normalized = render(a, relativePath, template);
    written?.set(relativePath, normalized);
    if (dryRun) {
      console.log(relativePath);
      return;
    }
    const full = path.join(root, relativePath);
    await ensureDir(path.dirname(full));
    await writeFile(full, normalized, {
      encoding: "utf-8",
      mode: options?.executable ? 0o755 : undefined,
    });
    if (verbose) {
      console.log(`wrote ${relativePath}`);
    }
  };
};

const writeHandbook = async (a: ProjectAnswers, write: Write) => {
  await write("docs/handbook/README.md", getHandbookReadme(a));
  await write("docs/handbook/llms.md", getHandbookLlms(a));
  await write("docs/handbook/non-negotiables.md", getHandbookNonNegotiables(a));
  await write("docs/handbook/glossary.md", getHandbookGlossary(a));
  await write("docs/handbook/decisions.md", getHandbookDecisions(a));
  await write("docs/handbook/agent-workflow.md", getHandbookAgentWorkflow(a));
  await write("docs/handbook/api-routes.md", getHandbookApiRoutes(a));
  await write("docs/handbook/factories.md", getHandbookFactories(a));
  await write("docs/handbook/data-storage.md", getHandbookDataStorage(a));
  await write("docs/handbook/architecture.md", getHandbookArchitecture(a));
  await write("docs/handbook/conventions.md", getHandbookConventions(a));
  await write("docs/handbook/react.md", getHandbookReact(a));
  await write("docs/handbook/css.md", getHandbookCss(a));
  await write("docs/handbook/testing.md", getHandbookTesting(a));
  const cms = getCms(a);

  if (cms) {
    await write(`docs/handbook/${cms.handbook.file}`, cms.handbook.content(a));
  }
  await write("docs/handbook/components.md", getHandbookComponents(a));
  await write("docs/handbook/patterns.md", getHandbookPatterns(a));
  await write("docs/handbook/platform.md", getHandbookPlatform(a));
  await write("docs/handbook/env.md", getHandbookEnv(a));
  await write("docs/handbook/releases.md", getHandbookReleases(a));
  if (usesVercel(a)) {
    await write(
      "docs/handbook/refresh-content.md",
      getHandbookRefreshContent(a),
    );
  }
  if (a.includeI18n) {
    await write("docs/handbook/languages.md", getHandbookLanguages());
  }
  await write("docs/handbook/integrations.md", getHandbookIntegrations(a));
  await write("docs/handbook/distribution.md", getHandbookDistribution(a));
  await write("docs/handbook/source-layout.md", getHandbookSourceLayout(a));
};

const writeVercelDeploy = async (
  a: ProjectAnswers,
  write: Write,
  pagesDir: string,
) => {
  await write(`${pagesDir}/refresh-content/page.tsx`, getRefreshContentPage(a));
  await write("src/app/api/refresh-content/deploy/route.ts", getDeployRoute());
  await write(
    "src/app/api/refresh-content/deploy/status/route.ts",
    getDeployStatusRoute(),
  );
  await write(
    "src/app/api/refresh-content/deploy/active/route.ts",
    getDeployActiveRoute(),
  );
  await write(
    "src/app/api/refresh-content/deploy/build-stats/route.ts",
    getDeployBuildStatsRoute(),
  );
  await write(
    "src/components/DeployPage/DeployPage.component.tsx",
    getDeployPageComponent(a),
  );
  await write(
    "src/components/DeployPage/DeployPage.module.css",
    getDeployPageCSS(),
  );
  await write(
    "src/components/DeployPage/DeployBuildStats.component.tsx",
    getDeployBuildStatsComponent(),
  );
  await write(
    "src/components/DeployButton/DeployButton.component.tsx",
    getDeployButtonComponent(),
  );
  await write(
    "src/components/DeployButton/DeployButton.po.tsx",
    getDeployButtonPO(),
  );
  await write(
    "src/components/DeployButton/DeployButton.test.tsx",
    getDeployButtonTest(),
  );
  await write("src/api/deploy.types.ts", getDeployTypes());
  await write("src/hooks/useDeployMonitor.ts", getUseDeployMonitor());
  await write(
    "src/hooks/queries/useDeployBuildStats.query.ts",
    getUseDeployBuildStatsQuery(),
  );
  await write(
    "src/hooks/mutations/useTriggerDeploy.mutation.ts",
    getUseTriggerDeployMutation(),
  );
  await write("src/hooks/queries/deployQueryKeys.ts", getDeployQueryKeys());
  await write("src/lib/refreshContentAccess.ts", getRefreshContentAccess());
  await write(
    "src/lib/refreshContentAccess.spec.ts",
    getRefreshContentAccessSpec(),
  );
  await write("src/lib/deployProgressStorage.ts", getDeployProgressStorage());
  await write(
    "src/lib/deployProgressStorage.spec.ts",
    getDeployProgressStorageSpec(),
  );
  await write("src/lib/vercelDeploymentStatus.ts", getVercelDeploymentStatus());
  await write(
    "src/lib/vercelDeploymentStatus.spec.ts",
    getVercelDeploymentStatusSpec(),
  );
};

export const generateHandbook = async (
  a: ProjectAnswers,
  root: string,
  options?: GenerateProjectOptions,
): Promise<void> => {
  await writeHandbook(a, createWriter(a, root, options));
};

export const getScaffoldRoot = (a: ProjectAnswers): string =>
  a.useCurrentDir ? process.cwd() : path.resolve(process.cwd(), a.projectName);

export const generateProject = async (
  a: ProjectAnswers,
  options?: GenerateProjectOptions,
): Promise<void> => {
  const root = getScaffoldRoot(a);
  const written = new Map<string, string>();

  if (!options?.dryRun) {
    await ensureDir(root);
  }

  await writeProject(
    a,
    createWriter(a, root, options, written),
    options?.versions ?? DEFAULT_VERSIONS,
  );

  // Last, so it records a hash of every file above for `kickoff migrate`.
  await createWriter(
    a,
    root,
    options,
  )(
    MANIFEST_FILE,
    serializeManifest({
      answers: a,
      files: Object.fromEntries(
        [...written].map(([file, content]) => [file, hashContent(content)]),
      ),
      version: getKickoffVersion(),
    }),
  );
};

/** Every file kickoff writes for these answers, in memory, for `kickoff migrate`. */
export const renderProject = async (
  a: ProjectAnswers,
  versions: Versions = DEFAULT_VERSIONS,
): Promise<Map<string, RenderedFile>> => {
  const files = new Map<string, RenderedFile>();

  await writeProject(
    a,
    async (relativePath, template, options) => {
      files.set(relativePath, {
        content: render(a, relativePath, template),
        executable: options?.executable ?? false,
      });
    },
    versions,
  );

  return files;
};

const writeProject = async (
  a: ProjectAnswers,
  write: Write,
  versions: Versions,
): Promise<void> => {
  const cms = getCms(a);

  // ── Root config files ──────────────────────────────────────────────────────
  await write("package.json", getPackageJson(a, versions));
  await write("tsconfig.json", getTsConfig(a));
  await write("biome.json", getBiomeConfig(a));
  for (const plugin of getBiomePluginFiles(a)) {
    await write(plugin.path, plugin.content);
  }
  await write(BIOME_PLUGIN_TEST, getBiomePluginTest(a));
  await write("stylelint.config.mjs", getStylelintConfig());
  await write("postcss.config.json", getPostcssConfig());
  // Detect running Node and pnpm versions to write into .tool-versions
  const nodeVersion = process.version.replace(/^v/, "");
  const pnpmVersion =
    process.env.npm_config_user_agent?.match(/pnpm\/(\S+)/)?.[1] ?? "latest";

  await write(".tool-versions", getToolVersions(nodeVersion, pnpmVersion));
  await write(".editorconfig", getEditorConfig());
  await write(".npmrc", getNpmrc());
  await write(".browserslistrc", getBrowserslistrc());
  await write(".gitignore", getGitignore(a));
  await write("pnpm-workspace.yaml", getPnpmWorkspace(a));
  if (!a.includeClaudePipeline) {
    await write("Makefile", getMakefile(a));
  }
  if (usesVitest(a)) {
    await write("vitest.config.ts", getVitestConfig());
  } else {
    await write("jest.config.ts", getJestConfig());
  }
  await write("knip.json", getKnipConfig(a));
  await write("next-env.d.ts", getNextEnvDeclaration());
  await write("next.config.ts", getNextConfig(a));
  await write(".env.local.example", getEnvLocalExample(a));
  await write("README.md", getReadme(a));

  // ── AGENTS.md, and CLAUDE.md importing it ─────────────────────────────────
  await write("AGENTS.md", getAgentsMd(a));
  await write("CLAUDE.md", getClaudeMd());
  await write("BRAND.md", getBrandMd(a));
  await write("DESIGN.md", getDesignMd(a));

  // ── docs/handbook/ ─────────────────────────────────────────────────────────
  await writeHandbook(a, write);

  // ── Agent hooks (Cursor or Claude Code) ────────────────────────────────────
  if (a.agentTooling === "cursor") {
    await write(".cursor/hooks.json", getCursorHooksJson(a));
    await write(".cursor/hooks/_lib.sh", getCursorHooksLib(), {
      executable: true,
    });
    await write(".cursor/hooks/_stop_checks.sh", getStopChecksSh(), {
      executable: true,
    });
    await write(
      `.cursor/hooks/${LINT_HANDBOOK_EDIT_HOOK}`,
      getLintHandbookEditMjs("cursor"),
      { executable: true },
    );
    await write(
      `.cursor/hooks/${FORMAT_BIOME_HOOK}`,
      getFormatBiomeMjs("cursor"),
      { executable: true },
    );
    for (const scriptName of getCursorHookScriptNames(a)) {
      await write(
        `.cursor/hooks/${scriptName}`,
        getAgentHookScriptContent(scriptName as AgentHookScriptName, {
          cms,
          tooling: "cursor",
        }),
        { executable: true },
      );
    }
    await write(".cursor/hooks/README.md", getCursorHooksReadme());
    await write(".cursor/rules/handbook.mdc", getCursorRulesHandbook(a));
    await write(
      ".cursor/commands/handbook-review.md",
      getHandbookReviewCommand(a),
    );
  } else {
    await write(".claude/settings.json", getClaudeSettingsJson(a));
    await write(".claude/hooks/_lib.sh", getClaudeHooksLib(), {
      executable: true,
    });
    await write(
      ".claude/hooks/handbook-drift-check.mjs",
      getHandbookDriftCheckMjs(cms),
      { executable: true },
    );
    await write(
      `.claude/hooks/${LINT_HANDBOOK_EDIT_HOOK}`,
      getLintHandbookEditMjs("claude"),
      { executable: true },
    );
    await write(
      `.claude/hooks/${FORMAT_BIOME_HOOK}`,
      getFormatBiomeMjs("claude"),
      { executable: true },
    );
    for (const scriptName of getClaudeHookScriptNames(a)) {
      await write(
        `.claude/hooks/${scriptName}`,
        getAgentHookScriptContent(scriptName as AgentHookScriptName, {
          cms,
          tooling: "claude",
          trunkBased: a.includeClaudePipeline,
        }),
        { executable: true },
      );
    }
    if (a.includeClaudePipeline) {
      await write(
        `.claude/hooks/${QUALITY_GATE_HOOK_SCRIPT_NAME}`,
        getQualityGateSh(),
        { executable: true },
      );
    }
    await write(".claude/hooks/README.md", getClaudeHooksReadme(a));
    await write(
      ".claude/commands/handbook-review.md",
      getHandbookReviewCommand(a),
    );
    await write("scripts/git-commit.sh", getGitCommitSh(), {
      executable: true,
    });
    await write(".githooks/commit-msg", getGithooksCommitMsg(), {
      executable: true,
    });
  }

  // ── Read-only reviewer agents ─────────────────────────────────────────────
  for (const [file, content] of getReviewerFiles(a)) {
    await write(file, content);
  }

  // ── Skills ─────────────────────────────────────────────────────────────────
  for (const [file, content] of getSkillFiles(a)) {
    await write(file, content);
  }

  // ── public/ ────────────────────────────────────────────────────────────────

  // ── .github/ ───────────────────────────────────────────────────────────────
  await write(".github/workflows/ci.yml", getCIWorkflow(a));
  if (a.includeClaudePipeline) {
    await write(".github/workflows/claude.yml", getClaudeWorkflow());
    await write(
      ".github/workflows/claude-review.yml",
      getClaudeReviewWorkflow(a),
    );
    await write(".github/workflows/claude-fix.yml", getClaudeFixWorkflow());
    await write(".github/workflows/auto-merge.yml", getAutoMergeWorkflow());
    await write("docs/working-with-claude.md", getWorkingWithClaudeGuide(a));
    await write(".github/workflows/preview-e2e.yml", getPreviewE2eWorkflow());
    await write(".github/workflows/next-upgrade.yml", getNextUpgradeWorkflow());
    await write(
      ".github/workflows/staging-smoke.yml",
      getStagingSmokeWorkflow(a, versions),
    );
    await write(
      ".github/workflows/production-smoke.yml",
      getProductionSmokeWorkflow(a, versions),
    );
    await write(".github/CODEOWNERS", getCodeowners(a));
    await write(".github/pull_request_template.md", getPullRequestTemplate());
  } else {
    await write(".github/workflows/release.yml", getReleaseWorkflow());
  }
  await write(".github/dependabot.yml", getDependabotConfig());
  await write(".github/labeler.yml", getLabelerYml(a));
  await write(".github/workflows/labeler.yml", getLabelerWorkflow());

  // ── test setup (.jest/ or .vitest/) ────────────────────────────────────────
  const { setupDir } = getTestRunner(a);
  await write(`${setupDir}/setEnvVars.ts`, getSetEnvVars());
  await write(
    `${setupDir}/setupTests.ts`,
    usesVitest(a) ? getVitestSetupTests() : getSetupTests(),
  );
  if (usesVitest(a)) {
    // tsconfig typeRoots only covers @types, so the globals load by reference.
    await write(
      ".vitest/globals.d.ts",
      '/// <reference types="vitest/globals" />\n',
    );
  }

  // ── scripts/ ───────────────────────────────────────────────────────────────
  await write("scripts/scaffold.sh", getScaffoldSh(a));
  if (!a.includeClaudePipeline) {
    await write("scripts/watch-release.sh", getWatchReleaseSh(), {
      executable: true,
    });
  }
  await write("scripts/tsconfig.json", getScriptsTsConfig());
  if (!a.includeClaudePipeline && usesVercel(a)) {
    await write("scripts/verify-vercel-release.ts", getVerifyVercelRelease());
    await write(
      "scripts/verify-vercel-for-release.sh",
      getVerifyVercelForReleaseSh(),
    );
    await write(
      "scripts/verify-vercel-release.test.mjs",
      getVerifyVercelReleaseTestMjs(),
    );
  }
  await write("scripts/handbook-sync-check.sh", getHandbookSyncCheckSh(a));
  await write("scripts/lib/preview-local.ts", getPreviewLocal());
  await write("scripts/dev-with-preview.ts", getDevWithPreview(a));

  // ── e2e/ (browser tests) ─────────────────────────────────────────────────
  if (usesPlaywright(a)) {
    await write("playwright.config.ts", getPlaywrightConfig(a));
    await write("e2e/smoke.spec.ts", getE2eSmokeSpec(a));
  }

  // ── src/@types/ ────────────────────────────────────────────────────────────
  await write("src/@types/react.d.ts", getTypesReactDts());

  // ── src/app/ ───────────────────────────────────────────────────────────────
  // With i18n, every page lives under [locale] and [locale]/layout.tsx renders <html>.
  const pagesDir = a.includeI18n ? "src/app/[locale]" : "src/app";

  await write(
    "src/app/layout.tsx",
    a.includeI18n ? getI18nRootLayout() : getAppLayout(a),
  );
  await write(
    "src/app/not-found.tsx",
    a.includeI18n ? getI18nRootNotFound() : getAppNotFound(),
  );
  await write("src/app/providers.tsx", getAppProviders());
  await write("src/app/fonts.ts", getAppFonts());
  await write(`${pagesDir}/error.tsx`, getAppError());
  await write(`${pagesDir}/error.module.css`, getAppErrorCSS());
  await write(`${pagesDir}/loading.tsx`, getAppLoading());
  await write("src/app/robots.ts", getAppRobots(a));
  await write("src/app/sitemap.ts", getAppSitemap(a));
  await write("src/app/manifest.ts", getAppManifest(a));
  await write("src/app/fonts/.gitkeep", "");
  await write("src/app/global-error.tsx", getGlobalError());

  if (!a.includeI18n) {
    await write("src/app/page.tsx", getAppPage());
    await write(
      "src/app/[slug]/page.tsx",
      cms ? getSlugPage(cms) : getSlugPageWithoutCms(),
    );
  }

  // ── src/app/api/ ───────────────────────────────────────────────────────────
  for (const [file, content] of cms?.preview.routes() ?? []) {
    await write(file, content);
  }

  const simulator = cms?.preview.simulator;

  if (simulator) {
    await write(
      `src/app/${a.includeI18n ? "[locale]/" : ""}${simulator.route}/page.tsx`,
      simulator.page(),
    );
  }

  // ── src/components/ ────────────────────────────────────────────────────────
  await write(
    "src/components/Navigation/Navigation.component.tsx",
    getNavigationComponent(a),
  );
  await write(
    "src/components/Navigation/Navigation.module.css",
    getNavigationCSS(),
  );
  await write(
    "src/components/Footer/Footer.component.tsx",
    getFooterComponent(a),
  );
  await write("src/components/Footer/Footer.module.css", getFooterCSS());
  await write(
    "src/components/ExitDraftModeLink/ExitDraftModeLink.component.tsx",
    getExitDraftModeLink(cms?.preview.exitPath),
  );
  await write(
    "src/components/NotFoundPage/NotFoundPage.component.tsx",
    getNotFoundPageComponent(),
  );
  await write(
    "src/components/NotFoundPage/NotFoundPage.module.css",
    getNotFoundPageCSS(),
  );
  await write(
    "src/components/Button/Button.component.tsx",
    getButtonComponent(),
  );
  await write("src/components/Button/Button.module.css", getButtonCSS());
  await write(
    "src/components/Toast/ToastHost.component.tsx",
    getToastHostComponent(),
  );
  await write("src/components/Toast/ToastHost.module.css", getToastHostCSS());

  // ── CMS client, getters, parsers, and helpers ──────────────────────────────
  for (const [file, content] of cms?.files(a) ?? []) {
    await write(file, content);
  }

  // ── src/types/ ───────────────────────────────────────────────────────────────
  await write("src/types/KeysMatch.ts", getKeysMatch());

  // ── src/api/ ───────────────────────────────────────────────────────────────
  await write("src/api/helpers.ts", getApiHelpers());
  await write("src/api/urls.ts", getApiUrls(a));

  // ── src/copy/ ───────────────────────────────────────────────────────────────
  await write(
    "src/copy/global.ts",
    a.includeI18n ? getI18nCopyGlobal(a) : getCopyGlobal(a),
  );

  // ── src/hooks/ ───────────────────────────────────────────────────────────────
  await write("src/hooks/useIsBrowser.ts", getUseIsBrowser());
  await write("src/lib/toast/appToast.ts", getAppToast());

  // ── src/interfaces/ ────────────────────────────────────────────────────────
  await write("src/interfaces/common.interfaces.ts", getCommonInterfaces());

  // ── src/lib/ ───────────────────────────────────────────────────────────────
  await write("src/lib/schema.ts", getSchema(a));

  if (usesVercel(a)) {
    await writeVercelDeploy(a, write, pagesDir);
  }

  // ── src/styles/ ────────────────────────────────────────────────────────────
  await write("src/styles/globals.css", getGlobalsCSS(a));
  await write("src/styles/variables.css", getVariablesCSS(a));
  await write("src/styles/runtime-variables.json", getRuntimeVariablesJson());

  await write("src/ui/README.md", getUiReadme());
  await write(
    "src/ui/Collapsible/Collapsible.component.tsx",
    getCollapsibleComponent(),
  );
  await write("src/ui/Collapsible/Collapsible.module.css", getCollapsibleCSS());
  await write(
    "src/ui/Field/FieldErrorMessage.component.tsx",
    getFieldErrorMessageComponent(),
  );

  // ── src/tests/ ─────────────────────────────────────────────────────────────
  await write("src/tests/basePageObject.po.ts", getBasePageObject());
  await write("src/tests/test-utils.tsx", getTestUtils());
  await write(
    "src/tests/mocks/mockIntersectionObserver.ts",
    getMockIntersectionObserver(),
  );
  await write("src/tests/mocks/mockMatchMedia.ts", getMockMatchMedia());
  await write("src/tests/mocks/mockNextNavigation.ts", getMockNextNavigation());
  await write("src/tests/mocks/svgMock.tsx", getSvgMock());
  await write("src/tests/mocks/appToast.mock.ts", getAppToastMock());

  // ── src/tests/factories/ ───────────────────────────────────────────────────
  await write("src/tests/factories/BaseFactory.ts", getBaseFactory());
  await write(
    "src/tests/factories/RichTextDocument.factory.ts",
    getRichTextDocumentFactory(a),
  );

  // ── src/utils/ ─────────────────────────────────────────────────────────────
  await write("src/utils/constants.ts", getConstants());
  await write("src/utils/array.helpers.ts", getArrayHelpers());
  await write("src/utils/array.helpers.spec.ts", getArrayHelpersSpec());
  await write("src/utils/string.helpers.ts", getStringHelpers());
  await write("src/utils/string.helpers.spec.ts", getStringHelpersSpec());
  await write("src/utils/url.helpers.ts", getUrlHelpers());
  await write("src/utils/url.helpers.spec.ts", getUrlHelpersSpec());
  await write("src/utils/environment.helpers.ts", getEnvironmentHelpers(a));
  await write(
    "src/utils/environment.helpers.spec.ts",
    getEnvironmentHelpersSpec(a),
  );
  await write("src/utils/style.helpers.ts", getStyleHelpers());
  await write("src/utils/factory.helpers.ts", getFactoryHelpers());

  // ── src/proxy.ts ───────────────────────────────────────────────────────────────
  await write("src/proxy.ts", a.includeI18n ? getI18nProxyTs(a) : getProxyTs());

  // ── i18n (conditional) ───────────────────────────────────────────────────────
  if (a.includeI18n) {
    await write("src/i18n/routing.ts", getI18nRouting());
    await write("src/i18n/request.ts", getI18nRequest());
    await write("src/app/[locale]/layout.tsx", getLocaleLayout(a));
    await write("src/app/[locale]/page.tsx", getLocalePage());
    await write("src/app/[locale]/[slug]/page.tsx", getLocaleSlugPage());
    await write("src/app/[locale]/not-found.tsx", getAppNotFound());
    await write(
      "src/components/LanguageSwitcher/LanguageSwitcher.component.tsx",
      getLanguageSwitcherComponent(),
    );
    await write(
      "src/components/LanguageSwitcher/LanguageSwitcher.module.css",
      getLanguageSwitcherCSS(),
    );
  }
};

// Re-export for use in generator
const getSlugPageWithoutCms = (): string => {
  return `import type { Metadata } from "next";
import { draftMode } from "next/headers";
import {
  createBreadcrumbSchema,
  createOrganizationSchema,
  createSchemaGraph,
  createWebPageSchema,
} from "src/lib/schema";
import { envUrl } from "src/utils/environment.helpers";

export const revalidate = 2592000;
export const dynamicParams = false;

interface PageParams {
  slug: string;
}

interface PageProps {
  params: Promise<PageParams>;
}

export const generateStaticParams = async (): Promise<PageParams[]> => {
  return [];
};

export const generateMetadata = async ({
  params,
}: PageProps): Promise<Metadata> => {
  const { slug } = await params;
  void slug;

  return {
    title: slug,
    robots:
      process.env.ENVIRONMENT === "production"
        ? "index, follow"
        : "noindex, nofollow",
  };
};

const Page = async ({ params }: PageProps) => {
  const { slug } = await params;
  const draft = await draftMode();
  void draft;

  const pageUrl = \`\${envUrl()}/\${slug}\`;
  const publisher = createOrganizationSchema();
  const breadcrumb = createBreadcrumbSchema([
    { name: "Home", url: envUrl() },
    { name: slug, url: pageUrl },
  ]);
  const webPage = createWebPageSchema({
    url: pageUrl,
    name: slug,
    breadcrumb,
    publisher,
  });
  const schemaGraph = createSchemaGraph([webPage]);

  return (
    <>
      <pre style={{ display: "none" }}>{JSON.stringify(schemaGraph)}</pre>
      <div className="page-container">
        <h1>{slug}</h1>
        <p>
          This project has no CMS. Add routes in{" "}
          <code>generateStaticParams</code> or pick a CMS when you run kickoff.
        </p>
      </div>
    </>
  );
};

export default Page;
`;
};

const getSlugPage = (cms: CmsAdapter): string => {
  const imports = sortImports([
    'import type { Metadata } from "next";',
    'import { draftMode } from "next/headers";',
    'import { notFound } from "next/navigation";',
    `import { fetchPage, fetchPages } from "${cms.dir}/getPages";`,
    `import {
  createBreadcrumbSchema,
  createOrganizationSchema,
  createSchemaGraph,
  createWebPageSchema,
} from "src/lib/schema";`,
    `import {
  EXCLUDED_PAGE_SLUGS_FROM_BUILD,
  HOME_PAGE_SLUG,
} from "src/utils/constants";`,
    'import { envUrl } from "src/utils/environment.helpers";',
    ...(cms.pageBody?.imports ?? []),
  ]).join("\n");
  const body = cms.pageBody ? `\n        ${cms.pageBody.jsx}` : "";

  return `${imports}

export const revalidate = 2592000;
export const dynamicParams = false;

interface PageParams {
  slug: string;
}

interface PageProps {
  params: Promise<PageParams>;
}

export const generateStaticParams = async (): Promise<PageParams[]> => {
  const pages = await fetchPages({ preview: false });

  return pages
    .filter((page) => !EXCLUDED_PAGE_SLUGS_FROM_BUILD.includes(page.pageSlug))
    .map((page) => ({ slug: page.pageSlug }));
};

export const generateMetadata = async ({
  params,
}: PageProps): Promise<Metadata> => {
  const { slug } = await params;
  const draft = await draftMode();

  const page = await fetchPage({ slug, preview: draft.isEnabled });

  if (!page) {
    return notFound();
  }

  const url =
    page.pageSlug === HOME_PAGE_SLUG
      ? envUrl()
      : \`\${envUrl()}/\${page.pageSlug}\`;
  const title = page.pageTitle;

  return {
    metadataBase: new URL(url),
    alternates: { canonical: "/" },
    title,
    description: page.pageDescription,
    robots:
      page.enableIndexing && process.env.ENVIRONMENT === "production"
        ? "index, follow"
        : "noindex, nofollow",
    openGraph: {
      title,
      description: page.pageDescription,
      url,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: page.pageDescription,
    },
  };
};

const Page = async ({ params }: PageProps) => {
  const { slug } = await params;
  const draft = await draftMode();

  const page = await fetchPage({ slug, preview: draft.isEnabled });

  if (!page) {
    return notFound();
  }

  const pageUrl =
    page.pageSlug === HOME_PAGE_SLUG
      ? envUrl()
      : \`\${envUrl()}/\${page.pageSlug}\`;

  const publisher = createOrganizationSchema();
  const breadcrumbItems: { name: string; url: string }[] = [
    { name: "Home", url: envUrl() },
  ];

  if (page.pageSlug !== HOME_PAGE_SLUG) {
    breadcrumbItems.push({
      name: page.pageTitle,
      url: pageUrl,
    });
  }

  const breadcrumb = createBreadcrumbSchema(breadcrumbItems);

  const webPage = createWebPageSchema({
    url: pageUrl,
    name: page.pageTitle,
    description: page.pageDescription,
    datePublished: page.publishDate,
    dateModified: page.updatedAt,
    breadcrumb,
    publisher,
  });

  const schemaGraph = createSchemaGraph([webPage]);

  return (
    <>
      {/* TODO: Add JsonLd component and page-specific component here */}
      <pre style={{ display: "none" }}>{JSON.stringify(schemaGraph)}</pre>
      <div className="page-container">
        <h1>{page.pageTitle}</h1>${body}
      </div>
    </>
  );
};

export default Page;
`;
};

const getTestUtils = (): string => {
  return `import { type RenderOptions, render } from "@testing-library/react";
import type { ReactElement } from "react";
import Providers from "src/app/providers";

const customRender = (
  ui: ReactElement,
  options?: Omit<RenderOptions, "queries">,
) => render(ui, { wrapper: Providers, ...options });

export * from "@testing-library/react";

export { customRender as render };
`;
};
