// ---------------------------------------------------------------------------
// src/tests/factories/RichTextDocument.factory.ts
// ---------------------------------------------------------------------------

import type { ProjectAnswers } from "../types.js";
import { getCms } from "./cms/index.js";
import { usesVercel } from "./config.js";

export const getRichTextDocumentFactory = (a: ProjectAnswers): string => {
  const cms = getCms(a);

  if (cms) {
    return cms.richTextDocumentFactory();
  }

  return `import { BaseFactory } from "src/tests/factories/BaseFactory";
import type { KeysMatch } from "src/types/KeysMatch";

/** Minimal rich-text document stub for tests when no CMS is scaffolded. */
export type RichTextDocumentStub = {
  content: unknown[];
  data: Record<string, never>;
  nodeType: string;
};

type RichTextDocumentFactoryOptions = Record<string, never>;

class RichTextDocumentFactory extends BaseFactory<
  RichTextDocumentStub,
  RichTextDocumentFactoryOptions
> {
  build(
    attributes?: Partial<RichTextDocumentStub>,
    _options?: RichTextDocumentFactoryOptions,
  ) {
    const instance = {
      content: [],
      data: {},
      nodeType: "document",
    } satisfies RichTextDocumentStub;

    const factoryBuilt: RichTextDocumentStub = {
      ...instance,
      ...(attributes ?? {}),
    };

    const _allKeysMustBeInTheInstance: KeysMatch<
      RichTextDocumentStub,
      typeof instance
    > = undefined;

    return factoryBuilt;
  }
}

export const richTextDocumentFactory = new RichTextDocumentFactory();
`;
};

// ---------------------------------------------------------------------------
// src/tests/basePageObject.po.ts
// ---------------------------------------------------------------------------

export const getBasePageObject = (): string => {
  return `// eslint-disable testing-library/no-node-access

export interface BasePageObjectProps {
  debug?: boolean;
  raiseOnFind?: boolean;
}

export class BasePageObject {
  debug: boolean;
  raiseOnFind: boolean;

  constructor(
    { debug, raiseOnFind }: BasePageObjectProps = {
      debug: false,
      raiseOnFind: false,
    },
  ) {
    this.debug = Boolean(debug);
    this.raiseOnFind = Boolean(raiseOnFind);
  }
}
`;
};

// ---------------------------------------------------------------------------
// src/tests/factories/BaseFactory.ts
// ---------------------------------------------------------------------------

export const getBaseFactory = (): string => {
  return `import { faker } from "@faker-js/faker";

export abstract class BaseFactory<
  FactoryType,
  Options extends object = Record<string, never>,
> {
  protected generateId() {
    return faker.string.uuid();
  }

  public abstract build(
    attributes?: Partial<FactoryType>,
    options?: Options,
  ): FactoryType;

  public buildList(
    quantity: number,
    attributes?: Partial<FactoryType>,
    options?: Options,
  ) {
    return Array.from({ length: quantity }).map(() =>
      this.build(attributes ?? {}, options),
    );
  }
}
`;
};

// ---------------------------------------------------------------------------
// .jest/setEnvVars.ts
// ---------------------------------------------------------------------------

export const getSetEnvVars = (): string => {
  return `process.env.ENVIRONMENT = "staging";
`;
};

// ---------------------------------------------------------------------------
// .jest/setupTests.ts
// ---------------------------------------------------------------------------

export const getSetupTests = (): string => {
  return `import "@testing-library/jest-dom/jest-globals";
import { setupIntersectionObserverMock } from "src/tests/mocks/mockIntersectionObserver";
import { setupMockMatchMedia } from "src/tests/mocks/mockMatchMedia";

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
  })),
  usePathname: jest.fn(() => "/"),
  useSearchParams: jest.fn(() => new URLSearchParams()),
  useParams: jest.fn(() => ({})),
  redirect: jest.fn(),
  notFound: jest.fn(),
}));

global.fetch = jest.fn() as jest.MockedFunction<typeof fetch>;

global.beforeAll(() => {
  setupIntersectionObserverMock();
  setupMockMatchMedia();
});

global.beforeEach(() => {
  jest.clearAllTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

global.afterAll(() => {
  jest.resetAllMocks();
});
`;
};

// ---------------------------------------------------------------------------
// .vitest/setupTests.ts
// ---------------------------------------------------------------------------

export const getVitestSetupTests = (): string => {
  return `import "@testing-library/jest-dom/vitest";
import { setupIntersectionObserverMock } from "src/tests/mocks/mockIntersectionObserver";
import { setupMockMatchMedia } from "src/tests/mocks/mockMatchMedia";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
  })),
  usePathname: vi.fn(() => "/"),
  useSearchParams: vi.fn(() => new URLSearchParams()),
  useParams: vi.fn(() => ({})),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

globalThis.fetch = vi.fn<typeof fetch>();

// Testing Library's waitFor steps fake timers forward only when this global exists.
Object.assign(globalThis, { jest: vi });

beforeAll(() => {
  setupIntersectionObserverMock();
  setupMockMatchMedia();
});

beforeEach(() => {
  vi.clearAllTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

afterAll(() => {
  vi.resetAllMocks();
});
`;
};

// ---------------------------------------------------------------------------
// src/tests/mocks/mockIntersectionObserver.ts
// ---------------------------------------------------------------------------

export const getMockIntersectionObserver = (): string => {
  return `/**
 * Utility function that mocks the \`IntersectionObserver\` API. Necessary for
 * components that rely on it, otherwise the tests will crash.
 * Recommended to execute inside \`beforeAll\`.
 */
export const setupIntersectionObserverMock = ({
  root = null,
  rootMargin = "",
  scrollMargin = "",
  thresholds = [],
  disconnect = () => null,
  observe = () => null,
  takeRecords = () => [],
  unobserve = () => null,
} = {}): void => {
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | null = root;
    readonly rootMargin: string = rootMargin;
    readonly scrollMargin: string = scrollMargin;
    readonly thresholds: ReadonlyArray<number> = thresholds;
    disconnect: () => void = disconnect;
    observe: (target: Element) => void = observe;
    takeRecords: () => IntersectionObserverEntry[] = takeRecords;
    unobserve: (target: Element) => void = unobserve;
  }

  Object.defineProperty(window, "IntersectionObserver", {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  });

  Object.defineProperty(global, "IntersectionObserver", {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  });
};
`;
};

// ---------------------------------------------------------------------------
// src/tests/mocks/mockMatchMedia.ts
// ---------------------------------------------------------------------------

export const getMockMatchMedia = (): string => {
  return `export const setupMockMatchMedia = () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(), // Deprecated
      removeListener: jest.fn(), // Deprecated
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
};
`;
};

// ---------------------------------------------------------------------------
// src/tests/mocks/mockNextNavigation.ts
// ---------------------------------------------------------------------------

export const getMockNextNavigation = (): string => {
  return `// Mock for next/navigation (App Router).
// jest.mock("next/navigation", ...) is already set up globally in .jest/setupTests.ts.
// Import these helpers in individual tests when you need to configure return values.

export const mockPush = jest.fn();
export const mockReplace = jest.fn();
export const mockPrefetch = jest.fn();
export const mockBack = jest.fn();
export const mockForward = jest.fn();
export const mockUsePathname = jest.fn(() => "/");
export const mockUseParams = jest.fn(() => ({}));
export const mockUseSearchParams = jest.fn(() => new URLSearchParams());

export const mockUseRouter = (
  overrides?: Partial<{
    push: jest.Mock;
    replace: jest.Mock;
    prefetch: jest.Mock;
    back: jest.Mock;
    forward: jest.Mock;
  }>,
) => {
  const { useRouter } =
    jest.requireMock<typeof import("next/navigation")>("next/navigation");
  (useRouter as jest.Mock).mockReturnValue({
    push: mockPush,
    replace: mockReplace,
    prefetch: mockPrefetch,
    back: mockBack,
    forward: mockForward,
    ...overrides,
  });
};
`;
};

// ---------------------------------------------------------------------------
// src/tests/mocks/svgMock.tsx
// ---------------------------------------------------------------------------

export const getSvgMock = (): string => {
  return `import { forwardRef, type SVGProps } from "react";

const SvgMock = forwardRef<SVGSVGElement, SVGProps<SVGSVGElement>>(
  (props, ref) => <svg ref={ref} {...props} />,
);
SvgMock.displayName = "SvgMock";

export default SvgMock;
`;
};

export const getAppToastMock = (): string => {
  return `export const appToast = {
  error: jest.fn(),
  success: jest.fn(),
  warning: jest.fn(),
};
`;
};

// ---------------------------------------------------------------------------
// playwright.config.ts (includePlaywright or includeClaudePipeline)
// ---------------------------------------------------------------------------

export const getPlaywrightConfig = (a: ProjectAnswers): string => {
  return `import { defineConfig, devices } from "@playwright/test";

const rawBaseUrl = process.env.BASE_URL ?? "http://localhost:${a.devPort}";
const baseURL = rawBaseUrl.startsWith("http")
  ? rawBaseUrl
  : \`https://\${rawBaseUrl}\`;
${usesVercel(a) ? "const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;\n" : ""}const isCI = Boolean(process.env.CI);

export default defineConfig({
  forbidOnly: isCI,
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  reporter: isCI ? "github" : "list",
  retries: isCI ? 2 : 0,
  testDir: "./e2e",
  use: {
    baseURL,
${usesVercel(a) ? '    extraHTTPHeaders: bypassSecret\n      ? {\n          "x-vercel-protection-bypass": bypassSecret,\n          "x-vercel-set-bypass-cookie": "true",\n        }\n      : {},\n' : ""}    trace: "retain-on-failure",
  },
});
`;
};

// ---------------------------------------------------------------------------
// e2e/smoke.spec.ts (includePlaywright or includeClaudePipeline)
// ---------------------------------------------------------------------------

export const getE2eSmokeSpec = (a: ProjectAnswers): string => {
  const spanishSmoke = a.includeI18n
    ? `

  test("serves the Spanish home page", async ({ page }) => {
    const response = await page.goto("/es");

    expect(response?.ok()).toBe(true);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });`
    : "";

  return `import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const BLOCKING_IMPACTS = ["critical", "serious"];

test.describe("home page @smoke", () => {
  test("responds and renders", async ({ page }) => {
    const response = await page.goto("/");

    expect(response?.ok()).toBe(true);
    await expect(page.locator("body")).toBeVisible();
  });

  test("returns 404 for unknown routes", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");

    expect(response?.status()).toBe(404);
  });${spanishSmoke}
});

test.describe("accessibility", () => {
  test("home page has no serious axe violations", async ({ page }) => {
    await page.goto("/");

    const results = await new AxeBuilder({ page }).analyze();
    const blockingViolations = results.violations.filter((violation) =>
      BLOCKING_IMPACTS.includes(violation.impact ?? ""),
    );

    expect(blockingViolations).toEqual([]);
  });
});
`;
};
