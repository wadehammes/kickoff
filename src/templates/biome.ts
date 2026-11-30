import type { ProjectAnswers } from "../types.js";
import { getTestRunner } from "./testRunner.js";

/**
 * Handbook rules a linter can check, written as Biome GritQL plugins so they
 * run in the editor, in `pnpm lint`, in CI, and after every agent edit. Each
 * message ends with the handbook section that states the rule; the generation
 * matrix fails if that section doesn't exist.
 *
 * Regexes stay capture-free (`(?:…)`): a capture group crashes the plugin.
 */
type BiomePlugin = {
  name: string;
  language: "css" | "js";
  /** GritQL pattern; `register_diagnostic` uses `message`. */
  pattern: (message: string, a: ProjectAnswers) => string;
  message: string;
};

const APP_SOURCE = '$filename <: r".*/src/.*"';
const TEST_FILE = '$filename <: r".*\\.(?:spec|test|po)\\.tsx?"';

const diagnostic = (span: string, message: string) =>
  `register_diagnostic(span=${span}, message="${message}")`;

const BIOME_PLUGINS: BiomePlugin[] = [
  {
    language: "js",
    message:
      "Use an arrow function, not a function declaration: const name = () => {}. See docs/handbook/conventions.md#typescript.",
    name: "js-no-function-declarations",
    pattern: (message) => `or {
  JsFunctionDeclaration(),
  JsFunctionExportDefaultDeclaration()
} as $fn where {
  ${APP_SOURCE},
  not $fn <: r"(?s)(?:async\\s+)?function\\s*\\*.*",
  ${diagnostic("$fn", message)}
}`,
  },
  {
    language: "js",
    message:
      "Type props explicitly instead of using React.FC. See docs/handbook/react.md#components.",
    name: "js-no-react-fc",
    pattern: (message) => `\`const $name: $type = $value\` where {
  ${APP_SOURCE},
  $type <: r"(?s)(?:React\\.)?(?:FC|FunctionComponent|VFC)(?:<.*>)?",
  ${diagnostic("$type", message)}
}`,
  },
  {
    language: "js",
    message:
      "Combine classes with the object form of classNames: classNames(styles.a, { [styles.b]: isOpen }). See docs/handbook/react.md#components.",
    name: "js-no-conditional-class-shortcut",
    pattern: (message) => `or {
  \`$condition && styles.$class\`,
  \`$condition ? styles.$class : $other\`,
  \`$condition ? $other : styles.$class\`
} as $expression where {
  ${APP_SOURCE},
  ${diagnostic("$expression", message)}
}`,
  },
  {
    language: "js",
    message:
      "Name what the value is, not a placeholder like tmp or val. See docs/handbook/conventions.md#typescript.",
    name: "js-no-placeholder-names",
    pattern: (message) => `JsIdentifierBinding() as $binding where {
  ${APP_SOURCE},
  $binding <: r"(?:raw|tmp|temp|val|thing|foo|bar|stuff)",
  ${diagnostic("$binding", message)}
}`,
  },
  {
    language: "js",
    message:
      "Import with an absolute src/ path, never ../. See docs/handbook/conventions.md#typescript.",
    name: "js-no-parent-imports",
    pattern: (message) => `or {
  JsImport(),
  JsExportFromClause(),
  JsExportNamedFromClause()
} as $import where {
  ${APP_SOURCE},
  $import <: r"(?s).*[\\"']\\.\\./.*",
  ${diagnostic("$import", message)}
}`,
  },
  {
    language: "js",
    message:
      "Don't re-export from an index file. Import from the module that defines it. See docs/handbook/conventions.md#typescript.",
    name: "js-no-barrel-files",
    pattern: (message) => `or {
  JsExportFromClause(),
  JsExportNamedFromClause()
} as $export where {
  $filename <: r".*/src/(?:.*/)?index\\.tsx?",
  ${diagnostic("$export", message)}
}`,
  },
  {
    language: "js",
    message:
      "Factories live in src/tests/factories/. See docs/handbook/factories.md#file-naming.",
    name: "js-factory-location",
    pattern: (message) => `or {
  \`class $name extends BaseFactory<$args> { $body }\`,
  \`class $name extends BaseFactory { $body }\`
} where {
  ${APP_SOURCE},
  not $filename <: r".*/src/tests/factories/.*",
  ${diagnostic("$name", message)}
}`,
  },
  {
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
    language: "js",
    message:
      "Don't write specs for query or mutation hooks. Test the component or feature hook that calls them, with src/api/urls mocked. See docs/handbook/react.md#do-not-test-react-query.",
    name: "js-test-no-hook-layer-specs",
    pattern: (message) => `\`describe($...)\` as $describe where {
  $filename <: r".*/src/hooks/(?:queries|mutations)/.*\\.(?:spec|test)\\.tsx?",
  ${diagnostic("$describe", message)}
}`,
  },
  {
    language: "js",
    message:
      "Page objects don't query the DOM. Put screen and within queries in the spec. See docs/handbook/testing.md#page-object-pattern.",
    name: "js-test-page-object-no-screen-queries",
    pattern: (message) => `or {
  \`screen.$method($...)\`,
  \`within($...)\`
} as $query where {
  $filename <: r".*\\.po\\.tsx?",
  ${diagnostic("$query", message)}
}`,
  },
  {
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

/** The plugin files a generated project gets, by path. */
export const getBiomePluginFiles = (
  a: ProjectAnswers,
): { path: string; content: string }[] =>
  BIOME_PLUGINS.map((plugin) => ({
    content: `language ${plugin.language}\n\n${plugin.pattern(plugin.message, a)}\n`,
    path: `${BIOME_PLUGIN_DIR}/${plugin.name}.grit`,
  }));

/** Every plugin message, for checks that its handbook link resolves. */
export const getBiomePluginMessages = (): string[] =>
  BIOME_PLUGINS.map((plugin) => plugin.message);
