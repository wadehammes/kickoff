import type { ProjectAnswers } from "../types.js";
import { getCms } from "./cms/index.js";
import { getTestRunner } from "./testRunner.js";

/**
 * Handbook rules a linter can check, written as Biome GritQL plugins so they
 * run in the editor, in `pnpm lint`, in CI, and after every agent edit. Each
 * message ends with the handbook section that states the rule; the generation
 * matrix fails if that section doesn't exist.
 *
 * `includes` scopes a plugin with project-relative globs through a Biome
 * override. `$filename` is absolute, so a regex like `.*\/src\/.*` would also
 * match every file in a project checked out under `~/src/`.
 *
 * Every plugin lists code it must flag and code it must leave alone. Those
 * cases become `tools/biome/plugins/plugin-cases.mjs` in the project, which
 * fails if a plugin is missing either kind.
 *
 * Regexes stay capture-free (`(?:…)`): a capture group crashes the plugin.
 */

/** Where the generated test writes each kind of probe file. */
const PROBE_FILES = {
  component: "src/components/Probe/Probe.component.tsx",
  css: "src/components/Probe/Probe.module.css",
  factory: "src/tests/factories/Probe.factory.ts",
  hookSpec: "src/hooks/queries/useProbeQuery.spec.ts",
  mutationSpec: "src/hooks/mutations/useSaveProbeMutation.spec.ts",
  outsideSrc: "scripts/probe.ts",
  pageObject: "src/components/Probe/Probe.po.tsx",
  plainTs: "src/utils/probe.helpers.ts",
  queryHook: "src/hooks/queries/useProbeQuery.ts",
  spec: "src/components/Probe/Probe.spec.tsx",
} as const;

type ProbeFile = keyof typeof PROBE_FILES;

/** [where the code goes, the code, what the case shows] */
type PluginCase = [file: ProbeFile, code: string, scenario: string];

type BiomePlugin = {
  name: string;
  language: "css" | "js";
  message: string;
  /** Project-relative globs; omitted means every file Biome lints. */
  includes?: string[];
  /** GritQL pattern; `register_diagnostic` uses `message`. */
  pattern: (message: string, a: ProjectAnswers) => string;
  flags: (a: ProjectAnswers) => PluginCase[];
  allows: (a: ProjectAnswers) => PluginCase[];
};

const APP_SOURCE = ["src/**"];
const TEST_FILE = '$filename <: r".*\\.(?:spec|test|po)\\.tsx?"';

const diagnostic = (span: string, message: string) =>
  `register_diagnostic(span=${span}, message="${message}")`;

const BIOME_PLUGINS: BiomePlugin[] = [
  {
    allows: () => [
      ["plainTs", "export const arrow = () => 1;", "an arrow function"],
      [
        "plainTs",
        "export const legacy = function () {\n  return 1;\n};",
        "a function expression",
      ],
      [
        "plainTs",
        "export function* sequence() {\n  yield 1;\n}",
        "a generator, which needs the keyword",
      ],
      ["outsideSrc", "function script() {\n  return 1;\n}", "outside src/"],
    ],
    flags: () => [
      ["component", "function helper() {\n  return 1;\n}", "a declaration"],
      [
        "component",
        "export function Exported() {\n  return null;\n}",
        "an export",
      ],
      [
        "component",
        "export default function DefaultExported() {\n  return null;\n}",
        "a default export",
      ],
      [
        "plainTs",
        "export async function loadAll() {\n  return 1;\n}",
        "an async function",
      ],
      [
        "plainTs",
        "function identity<T>(value: T) {\n  return value;\n}",
        "type parameters",
      ],
      [
        "component",
        'export const Resizer = () => {\n  useEffect(() => {\n    function onResize() {\n      return 1;\n    }\n    window.addEventListener("resize", onResize);\n  }, []);\n\n  return null;\n};',
        "a declaration nested in an effect",
      ],
      ["spec", "function makeRow() {\n  return 1;\n}", "a spec"],
    ],
    includes: APP_SOURCE,
    language: "js",
    message:
      "Use an arrow function, not a function declaration: const name = () => {}. See docs/handbook/conventions.md#typescript.",
    name: "js-no-function-declarations",
    pattern: (message) => `or {
  JsFunctionDeclaration(),
  JsFunctionExportDefaultDeclaration()
} as $fn where {
  not $fn <: r"(?s)(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?function\\s*\\*.*",
  ${diagnostic("$fn", message)}
}`,
  },
  {
    allows: () => [
      [
        "component",
        "interface IconProps {\n  icon?: FC<SvgProps>;\n}",
        "a component-typed prop",
      ],
      [
        "component",
        "export const icons: Record<string, FC> = {};",
        "a map of components",
      ],
      [
        "component",
        "export const Typed = (props: TypedProps) => <div>{props.label}</div>;",
        "typed props",
      ],
      ["outsideSrc", "export const Wrapper: FC = () => null;", "outside src/"],
    ],
    flags: () => [
      ["component", "export const WithFc: FC<Props> = (props) => null;", "FC"],
      [
        "component",
        "export const WithReactFc: React.FC = () => null;",
        "React.FC",
      ],
      [
        "component",
        "export const WithFunctionComponent: FunctionComponent<Props> = () => null;",
        "FunctionComponent",
      ],
      [
        "component",
        "export const WithReactFunctionComponent: React.FunctionComponent = () => null;",
        "React.FunctionComponent",
      ],
      ["component", "export const WithVfc: VFC<Props> = () => null;", "VFC"],
    ],
    includes: APP_SOURCE,
    language: "js",
    message:
      "Type props explicitly instead of using React.FC. See docs/handbook/react.md#components.",
    name: "js-no-react-fc",
    pattern: (message) => `\`const $name: $type = $value\` where {
  $type <: r"(?s)(?:React\\.)?(?:FC|FunctionComponent|VFC)(?:<.*>)?",
  ${diagnostic("$type", message)}
}`,
  },
  {
    allows: () => [
      [
        "component",
        "export const objectForm = classNames(styles.row, { [styles.open]: isOpen });",
        "the object form",
      ],
      [
        "component",
        "export const withProp = classNames(styles.row, className);",
        "a className prop",
      ],
      [
        "component",
        "export const element = isOpen ? <div className={styles.open} /> : null;",
        "a ternary that renders an element",
      ],
      [
        "outsideSrc",
        "export const shortcut = isOpen && styles.open;",
        "outside src/",
      ],
    ],
    flags: () => [
      [
        "component",
        "export const andShortcut = classNames(styles.row, isOpen && styles.open);",
        "&&",
      ],
      [
        "component",
        "export const negated = classNames(styles.row, !isOpen && styles.closed);",
        "a negated &&",
      ],
      [
        "component",
        "export const chained = classNames(isOpen && isActive && styles.both);",
        "a chained &&",
      ],
      [
        "component",
        "export const toUndefined = isOpen ? styles.open : undefined;",
        "a ternary to undefined",
      ],
      [
        "component",
        'export const toEmpty = isOpen ? styles.open : "";',
        "a ternary to an empty string",
      ],
      [
        "component",
        "export const twoClasses = isOpen ? styles.open : styles.closed;",
        "a ternary between two classes",
      ],
      [
        "component",
        "export const Inline = () => <div className={isOpen && styles.open} />;",
        "an inline className",
      ],
    ],
    includes: APP_SOURCE,
    language: "js",
    message:
      "Combine classes with the object form of classNames: classNames(styles.a, { [styles.b]: isOpen }). See docs/handbook/react.md#components.",
    name: "js-no-conditional-class-shortcut",
    pattern: (message) => `or {
  \`$condition && styles.$class\`,
  \`$condition ? styles.$class : $other\`,
  \`$condition ? $other : styles.$class\`
} as $expression where {
  ${diagnostic("$expression", message)}
}`,
  },
  {
    allows: () => [
      [
        "plainTs",
        "export const temperature = 1;",
        "a name that starts with one",
      ],
      ["plainTs", 'export const rawBaseUrl = "";', "a longer name"],
      ["plainTs", "export const encodedValue = 1;", "a semantic name"],
      ["outsideSrc", "export const tmp = 1;", "outside src/"],
    ],
    flags: () => [
      ["plainTs", "export const tmp = 1;", "const"],
      ["plainTs", "export let val = 1;", "let"],
      [
        "plainTs",
        "export const twice = (foo: number) => foo * 2;",
        "a parameter",
      ],
      [
        "plainTs",
        "export const unpack = (input: Input) => {\n  const { raw } = input;\n\n  return raw;\n};",
        "a destructured binding",
      ],
    ],
    includes: APP_SOURCE,
    language: "js",
    message:
      "Name what the value is, not a placeholder like tmp or val. See docs/handbook/conventions.md#typescript.",
    name: "js-no-placeholder-names",
    pattern: (message) => `JsIdentifierBinding() as $binding where {
  $binding <: r"(?:raw|tmp|temp|val|thing|foo|bar|stuff)",
  ${diagnostic("$binding", message)}
}`,
  },
  {
    allows: () => [
      [
        "factory",
        "export class ProbeFactory extends BaseFactory<Probe> {}",
        "src/tests/factories/",
      ],
      ["component", "class Other extends Base<Probe> {}", "another base class"],
    ],
    flags: () => [
      [
        "component",
        "class ProbeFactory extends BaseFactory<Probe> {}",
        "next to a component",
      ],
      [
        "plainTs",
        "export class RowFactory extends BaseFactory {}",
        "an exported factory in src/utils/",
      ],
    ],
    includes: [...APP_SOURCE, "!src/tests/factories/**"],
    language: "js",
    message:
      "Factories live in src/tests/factories/. See docs/handbook/factories.md#file-naming.",
    name: "js-factory-location",
    pattern: (message) => `or {
  \`class $name extends BaseFactory<$args> { $body }\`,
  \`class $name extends BaseFactory { $body }\`
} where {
  ${diagnostic("$name", message)}
}`,
  },
  {
    allows: (a) => {
      const mock = getTestRunner(a).mock;

      return [
        ["spec", `${mock}.mock("src/api/urls");`, "the API module"],
        ["spec", `${mock}.mocked(fetch);`, "mocked() on something else"],
        [
          "component",
          `${mock}.mock("src/hooks/queries/useProbeQuery");`,
          "a file that isn't a test",
        ],
      ];
    },
    flags: (a) => {
      const mock = getTestRunner(a).mock;

      return [
        [
          "spec",
          `${mock}.mock("src/hooks/queries/useProbeQuery");`,
          "a query hook",
        ],
        [
          "spec",
          `${mock}.mock("src/hooks/mutations/useSaveProbeMutation");`,
          "a mutation hook",
        ],
        [
          "spec",
          `${mock}.mock('src/hooks/queries/useProbeQuery', () => ({ useProbeQuery: ${mock}.fn() }));`,
          "single quotes and a factory",
        ],
        ["spec", `${mock}.mocked(useProbeQuery);`, "mocked() on a query hook"],
        [
          "spec",
          `${mock}.mocked(useSaveProbeMutation);`,
          "mocked() on a mutation hook",
        ],
        [
          "pageObject",
          `${mock}.mock("src/hooks/queries/useProbeQuery");`,
          "a page object",
        ],
      ];
    },
    language: "js",
    message:
      "Mock src/api/urls and let the real query or mutation hook run, never the hook itself. See docs/handbook/react.md#do-not-test-react-query.",
    name: "js-test-no-mocked-query-hooks",
    pattern: (message, a) => `or {
  \`${getTestRunner(a).mock}.mock($target, $...)\` where {
    $target <: r"[\\"'\`]src/hooks/(?:queries|mutations)/.*"
  },
  \`${getTestRunner(a).mock}.mocked($hook)\` where {
    $hook <: r"use[A-Z]\\w*(?:Query|Mutation)"
  }
} as $call where {
  ${TEST_FILE},
  ${diagnostic("$call", message)}
}`,
  },
  {
    allows: () => [
      ["spec", 'describe("Probe", () => {});', "a component spec"],
    ],
    flags: () => [
      ["hookSpec", 'describe("useProbeQuery", () => {});', "a query hook spec"],
      [
        "mutationSpec",
        'describe("useSaveProbeMutation", () => {});',
        "a mutation hook spec",
      ],
    ],
    includes: ["src/hooks/queries/**", "src/hooks/mutations/**"],
    language: "js",
    message:
      "Don't write specs for query or mutation hooks. Test the component or feature hook that calls them, with src/api/urls mocked. See docs/handbook/react.md#do-not-test-react-query.",
    name: "js-test-no-hook-layer-specs",
    pattern: (message) => `\`describe($...)\` as $describe where {
  ${TEST_FILE},
  ${diagnostic("$describe", message)}
}`,
  },
  {
    allows: () => [
      [
        "pageObject",
        "export const showDom = () => screen.debug();",
        "screen.debug",
      ],
      ["spec", 'screen.getByRole("heading");', "a query in a spec"],
    ],
    flags: () => [
      [
        "pageObject",
        'export const heading = () => screen.getByRole("heading");',
        "getBy",
      ],
      [
        "pageObject",
        'export const rows = () => screen.findAllByText("row");',
        "findAllBy",
      ],
      [
        "pageObject",
        'export const missing = () => screen.queryByTestId("rhProbe");',
        "queryBy",
      ],
      [
        "pageObject",
        "export const inside = (element: HTMLElement) => within(element);",
        "within",
      ],
    ],
    language: "js",
    message:
      "Page objects don't query the DOM. Put screen and within queries in the spec. See docs/handbook/testing.md#page-object-pattern.",
    name: "js-test-page-object-no-screen-queries",
    pattern: (message) => `or {
  \`screen.$method($...)\` where {
    $method <: r"(?:get|query|find)(?:All)?By\\w*"
  },
  \`within($...)\`
} as $query where {
  $filename <: r".*\\.po\\.tsx?",
  ${diagnostic("$query", message)}
}`,
  },
  {
    allows: () => [
      [
        "spec",
        "const user = userEvent.setup();\nawait user.click(button);",
        "user.click",
      ],
      ["spec", "fireEvent.scroll(window);", "scroll, which userEvent can't do"],
      ["spec", "fireEvent.load(image);", "load"],
      ["spec", "fireEvent.drop(zone);", "drag and drop"],
    ],
    flags: () => [
      ["spec", "fireEvent.click(button);", "a click"],
      [
        "spec",
        'fireEvent.change(input, { target: { value: "a" } });',
        "a change",
      ],
      ["spec", "fireEvent.keyDown(input);", "a key"],
    ],
    language: "js",
    message:
      "Use const user = userEvent.setup() and await user.click(...), not fireEvent. fireEvent is only for events userEvent can't send: drag and drop, scroll, load, and error. See docs/handbook/testing.md#interacting.",
    name: "js-test-no-fire-event",
    pattern: (message) => `\`fireEvent.$method($...)\` as $call where {
  $filename <: r".*\\.(?:spec|test)\\.tsx?",
  not $method <: r"(?:drop|dragOver|dragEnter|dragLeave|dragStart|dragEnd|scroll|load|error)",
  ${diagnostic("$call", message)}
}`,
  },
  {
    allows: () => [
      ["spec", "const user = userEvent.setup();", "userEvent.setup"],
      ["spec", 'await user.type(input, "hello");', "a call on the user"],
    ],
    flags: () => [
      ["spec", "await userEvent.click(button);", "userEvent.click"],
      ["spec", 'await userEvent.type(input, "hello");', "userEvent.type"],
    ],
    language: "js",
    message:
      "Create const user = userEvent.setup() in the test and call user.click(...), not userEvent.click(...). See docs/handbook/testing.md#interacting.",
    name: "js-test-no-direct-user-event",
    pattern: (message) => `\`userEvent.$method($...)\` as $call where {
  $filename <: r".*\\.(?:spec|test)\\.tsx?",
  not $method <: \`setup\`,
  ${diagnostic("$call", message)}
}`,
  },
  {
    allows: () => [
      [
        "queryHook",
        "export const useProbeQuery = () =>\n  useQuery({ queryFn: getProbe, queryKey: probeKeys.all });",
        "a query hook file",
      ],
      [
        "component",
        "export const Probe = () => {\n  const { data } = useProbeQuery();\n\n  return data;\n};",
        "a component calling the named hook",
      ],
      [
        "component",
        "export const Refresh = () => {\n  const queryClient = useQueryClient();\n\n  return queryClient;\n};",
        "useQueryClient",
      ],
    ],
    flags: () => [
      [
        "component",
        'export const Inline = () => {\n  const { data } = useQuery({ queryFn: getProbe, queryKey: ["probe"] });\n\n  return data;\n};',
        "useQuery in a component",
      ],
      [
        "component",
        "export const Save = () => {\n  const save = useMutation({ mutationFn: saveProbe });\n\n  return save;\n};",
        "useMutation in a component",
      ],
      [
        "component",
        'export const Typed = () => useSuspenseQuery<number>({ queryFn: getProbe, queryKey: ["probe"] });',
        "useSuspenseQuery with a type argument",
      ],
      [
        "plainTs",
        "export const probes = () => useQueries({ queries: [] });",
        "useQueries in a util",
      ],
    ],
    includes: [...APP_SOURCE, "!src/hooks/**"],
    language: "js",
    message:
      "Call useQuery and useMutation only in a hook under src/hooks/queries/ or src/hooks/mutations/, and call that hook from the component. See docs/handbook/react.md#react-query.",
    name: "js-no-query-hooks-outside-hook-files",
    pattern: (message) => `JsCallExpression() as $call where {
  not ${TEST_FILE},
  $call <: r"(?s)use(?:Suspense)?(?:Infinite)?(?:Query|Queries|Mutation)\\s*(?:<.*?>)?\\s*\\(.*",
  ${diagnostic("$call", message)}
}`,
  },
  {
    allows: () => [
      ["css", ".zero {\n  margin-top: 0;\n}", "margin-top: 0"],
      ["css", ".zeroPx {\n  margin-top: 0px;\n}", "margin-top: 0px"],
      [
        "css",
        ".scroll {\n  scroll-margin-top: var(--sizing-4);\n}",
        "scroll-margin-top",
      ],
      [
        "css",
        ".stack {\n  display: flex;\n  flex-direction: column;\n  gap: var(--sizing-2);\n}",
        "gap",
      ],
    ],
    flags: () => [
      ["css", ".pixels {\n  margin-top: 4px;\n}", "a length"],
      ["css", ".token {\n  margin-top: var(--sizing-2);\n}", "a token"],
      ["css", ".auto {\n  margin-top: auto;\n}", "auto"],
    ],
    language: "css",
    message:
      "Don't use margin-top. Put siblings in a flex column and space them with gap. See docs/handbook/css.md#style-rules.",
    name: "css-no-margin-top",
    pattern: (message) => `\`margin-top: $value\` as $declaration where {
  not $value <: r"0[a-z%]*",
  ${diagnostic("$declaration", message)}
}`,
  },
  {
    allows: () => [
      [
        "css",
        ".nested {\n  color: red;\n\n  @media (width >= 800px) {\n    color: blue;\n  }\n}",
        "a query nested in its rule",
      ],
    ],
    flags: () => [
      [
        "css",
        "@media (width >= 1120px) {\n  .wide {\n    color: blue;\n  }\n}",
        "a top-level query",
      ],
    ],
    language: "css",
    message:
      "Nest @media inside the rule it changes, mobile first. See docs/handbook/css.md#mobile-first.",
    name: "css-no-toplevel-media",
    pattern: (message) => `CssMediaAtRule() as $media where {
  not $media <: within CssQualifiedRule(),
  ${diagnostic("$media", message)}
}`,
  },
  {
    allows: () => [
      [
        "css",
        ".range {\n  @media (width >= 800px) {\n    color: blue;\n  }\n}",
        "a range query",
      ],
    ],
    flags: () => [
      ["css", "@custom-media --wide (width >= 800px);", "@custom-media"],
      [
        "css",
        ".custom {\n  @media (--wide) {\n    color: blue;\n  }\n}",
        "a custom media reference",
      ],
    ],
    language: "css",
    message:
      "Use range media queries like @media (width >= 800px), not @custom-media. See docs/handbook/css.md#mobile-first.",
    name: "css-no-custom-media",
    pattern: (message) => `or {
  CssCustomMediaAtRule(),
  CssMediaAtRule() as $media where { $media <: r"(?s)\\s*@?media\\s*\\(\\s*--.*" }
} as $rule where {
  ${diagnostic("$rule", message)}
}`,
  },
];

export const BIOME_PLUGIN_DIR = "tools/biome/plugins";
export const BIOME_PLUGIN_TEST = `${BIOME_PLUGIN_DIR}/plugin-cases.mjs`;

const pluginPath = (plugin: BiomePlugin) =>
  `./${BIOME_PLUGIN_DIR}/${plugin.name}.grit`;

/** The plugin files a generated project gets, by path. */
export const getBiomePluginFiles = (
  a: ProjectAnswers,
): { path: string; content: string }[] =>
  BIOME_PLUGINS.map((plugin) => ({
    content: `language ${plugin.language}\n\n${plugin.pattern(plugin.message, a)}\n`,
    path: `${BIOME_PLUGIN_DIR}/${plugin.name}.grit`,
  }));

/**
 * Handbook rules Biome already ships, which the edit hook reports alongside
 * the plugins. They run on src/ except a CMS's generated files.
 */
export const HANDBOOK_BUILTIN_RULES = [
  "lint/style/noRestrictedImports",
  "lint/performance/noBarrelFile",
  "lint/performance/noReExportAll",
] as const;

type BiomeOverride = {
  includes: string[];
  plugins?: string[];
  linter?: { rules: Record<string, Record<string, unknown>> };
};

const getBuiltinRuleOverrides = (a: ProjectAnswers): BiomeOverride[] => {
  const generated = (getCms(a)?.generatedPaths ?? [])
    .filter((path) => path.startsWith("src/"))
    .map((path) => `!${path.endsWith("/") ? `${path}**` : path}`);

  return [
    {
      includes: [...APP_SOURCE, ...generated],
      linter: {
        rules: {
          performance: { noBarrelFile: "error", noReExportAll: "error" },
          style: {
            noRestrictedImports: {
              level: "error",
              options: {
                patterns: [
                  {
                    group: ["../*", "../**"],
                    message:
                      "Import with an absolute src/ path, never ../. See docs/handbook/conventions.md#typescript.",
                  },
                ],
              },
            },
          },
        },
      },
    },
    {
      // Testing Library's custom render re-exports the library, by design.
      includes: ["src/tests/test-utils.tsx"],
      linter: {
        rules: { performance: { noBarrelFile: "off", noReExportAll: "off" } },
      },
    },
  ];
};

/**
 * The `plugins` and `overrides` keys of biome.json: unscoped plugins at the top
 * level, scoped plugins grouped by their `includes`, then the built-in rules.
 */
export const getBiomePluginConfig = (
  a: ProjectAnswers,
): {
  plugins: string[];
  overrides: BiomeOverride[];
} => {
  const scoped = new Map<string, { includes: string[]; plugins: string[] }>();

  for (const plugin of BIOME_PLUGINS) {
    if (plugin.includes) {
      const key = plugin.includes.join("\n");
      const group = scoped.get(key) ?? {
        includes: plugin.includes,
        plugins: [],
      };
      group.plugins.push(pluginPath(plugin));
      scoped.set(key, group);
    }
  }

  return {
    overrides: [...scoped.values(), ...getBuiltinRuleOverrides(a)],
    plugins: BIOME_PLUGINS.filter((plugin) => !plugin.includes).map(pluginPath),
  };
};

/** Every plugin message, for checks that its handbook link resolves. */
export const getBiomePluginMessages = (): string[] =>
  BIOME_PLUGINS.map((plugin) => plugin.message);

/**
 * `tools/biome/plugins/plugin-cases.mjs`: lints a temp copy of the project's
 * Biome setup with each plugin's cases and checks only that plugin fires.
 */
export const getBiomePluginTest = (a: ProjectAnswers): string => {
  const cases = BIOME_PLUGINS.flatMap((plugin) => [
    ...plugin.flags(a).map(([file, code, scenario]) => ({
      code,
      file,
      flagged: true,
      plugin: plugin.name,
      scenario,
    })),
    ...plugin.allows(a).map(([file, code, scenario]) => ({
      code,
      file,
      flagged: false,
      plugin: plugin.name,
      scenario,
    })),
  ]);

  return `import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// Each handbook plugin in this folder has code it must flag and code it must
// leave alone. Add both kinds of case when you add or change a plugin. The
// cases run against a temp copy of biome.json and the plugins, so nothing is
// written to the project.
const pluginsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = join(pluginsDir, "../../..");
const biomeBin = join(projectDir, "node_modules/.bin/biome");
const config = JSON.parse(readFileSync(join(projectDir, "biome.json"), "utf8"));

const PROBE_FILES = ${JSON.stringify(PROBE_FILES, null, 2)};

const CASES = ${JSON.stringify(cases, null, 2)};

const pluginName = (path) => path.replace(/^.*\\//, "").replace(/\\.grit$/, "");

const registeredPlugins = () =>
  [
    ...(config.plugins ?? []),
    ...(config.overrides ?? []).flatMap((override) => override.plugins ?? []),
  ].map(pluginName);

const pluginMessage = (plugin) => {
  const source = readFileSync(join(pluginsDir, \`\${plugin}.grit\`), "utf8");
  const match = source.match(/message="(.+?)"\\s*[,)]/);

  assert.ok(match, \`\${plugin}.grit has no message\`);

  return match[1];
};

const writeProbe = (probeDir) => {
  const { $schema, ...probeConfig } = config;

  writeFileSync(join(probeDir, "biome.json"), JSON.stringify(probeConfig));
  cpSync(pluginsDir, join(probeDir, "tools/biome/plugins"), {
    filter: (source) => !source.endsWith(".mjs"),
    recursive: true,
  });

  const lines = Object.fromEntries(
    Object.keys(PROBE_FILES).map((file) => [file, []]),
  );
  const ranges = CASES.map((testCase) => {
    const fileLines = lines[testCase.file];
    const start = fileLines.length + 1;

    fileLines.push(...testCase.code.split("\\n"), "");

    return { end: fileLines.length - 1, start };
  });

  const written = Object.entries(lines)
    .filter(([, fileLines]) => fileLines.length > 0)
    .map(([file, fileLines]) => {
      const path = join(probeDir, PROBE_FILES[file]);

      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, \`\${fileLines.join("\\n")}\\n\`);

      return path;
    });

  return { ranges, written };
};

const lint = (probeDir, paths) => {
  try {
    return execFileSync(
      biomeBin,
      [
        "lint",
        "--reporter=github",
        "--max-diagnostics=none",
        "--vcs-enabled=false",
        ...paths,
      ],
      { cwd: probeDir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch (error) {
    return error.stdout ?? "";
  }
};

const pluginDiagnostics = (output) =>
  output
    .split("\\n")
    .map((line) =>
      line.match(
        /^::(?:error|warning) title=plugin,file=([^,]+),line=(\\d+),.*?::(.*)$/,
      ),
    )
    .filter(Boolean)
    .map(([, file, line, message]) => ({ file, line: Number(line), message }));

describe("Biome handbook plugins", () => {
  const messages = new Map();
  let probeDir = "";
  let diagnostics = [];
  let ranges = [];

  before(() => {
    probeDir = realpathSync(mkdtempSync(join(tmpdir(), "biome-plugins-")));

    for (const plugin of registeredPlugins()) {
      messages.set(plugin, pluginMessage(plugin));
    }

    const probe = writeProbe(probeDir);

    ranges = probe.ranges;
    diagnostics = pluginDiagnostics(lint(probeDir, probe.written));
  });

  after(() => rmSync(probeDir, { force: true, recursive: true }));

  it("has a case to flag and a case to allow for every registered plugin", () => {
    for (const plugin of registeredPlugins()) {
      const pluginCases = CASES.filter((testCase) => testCase.plugin === plugin);

      assert.ok(
        pluginCases.some((testCase) => testCase.flagged),
        \`\${plugin} has no case it should flag\`,
      );
      assert.ok(
        pluginCases.some((testCase) => !testCase.flagged),
        \`\${plugin} has no case it should allow\`,
      );
    }
  });

  for (const [index, testCase] of CASES.entries()) {
    const verb = testCase.flagged ? "flags" : "allows";

    it(\`\${testCase.plugin} \${verb} \${testCase.scenario}\`, () => {
      const { start, end } = ranges[index];
      const probePath = join(probeDir, PROBE_FILES[testCase.file]);
      const pluginsHit = [...messages.entries()]
        .filter(([, message]) =>
          diagnostics.some(
            (diagnostic) =>
              diagnostic.file === probePath &&
              diagnostic.line >= start &&
              diagnostic.line <= end &&
              diagnostic.message === message,
          ),
        )
        .map(([plugin]) => plugin);

      assert.deepEqual(
        pluginsHit,
        testCase.flagged ? [testCase.plugin] : [],
        \`\${PROBE_FILES[testCase.file]}:\${start}\\n\${testCase.code}\`,
      );
    });
  }
});
`;
};
