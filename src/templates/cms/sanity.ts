import type { ProjectAnswers } from "../../types.js";
import { getDisableDraftRoute, getDraftRoute } from "../app.js";
import type { CmsAdapter } from "./types.js";

// ---------------------------------------------------------------------------
// sanity.config.ts  (the Studio; `pnpm studio` runs it, `sanity deploy` hosts it)
// ---------------------------------------------------------------------------

export const getSanityStudioConfig = (a: ProjectAnswers): string => {
  return `import { defineConfig } from "sanity";
import { defineLocations, presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";
import { page } from "./src/sanity/schemaTypes/page";

// Every document and object type editors can use. The Studio is bundled on its
// own, so schema files import only from "sanity" and are listed here relatively.
const schemaTypes = [page];

// Where each document appears on the site, so the Presentation tool can open it.
const locations = {
  page: defineLocations({
    resolve: (doc) => ({
      locations: doc?.slug
        ? [{ href: \`/\${doc.slug}\`, title: doc.title ?? doc.slug }]
        : [],
    }),
    select: { slug: "slug.current", title: "title" },
  }),
};

export default defineConfig({
  dataset: process.env.SANITY_STUDIO_DATASET ?? "production",
  name: "default",
  plugins: [
    structureTool(),
    presentationTool({
      previewUrl: {
        initial:
          process.env.SANITY_STUDIO_PREVIEW_URL ?? "http://localhost:${a.devPort}",
        previewMode: { enable: "/api/draft-mode/enable" },
      },
      resolve: { locations },
    }),
  ],
  projectId: process.env.SANITY_STUDIO_PROJECT_ID ?? "",
  schema: { types: schemaTypes },
  title: "Studio",
});
`;
};

// ---------------------------------------------------------------------------
// sanity.cli.ts  (the Sanity CLI: dev, deploy, schema extract, typegen)
// ---------------------------------------------------------------------------

export const getSanityCliConfig = (): string => {
  return `import { defineCliConfig } from "sanity/cli";

export default defineCliConfig({
  api: {
    dataset: process.env.SANITY_STUDIO_DATASET ?? "production",
    projectId: process.env.SANITY_STUDIO_PROJECT_ID ?? "",
  },
  typegen: {
    generates: "src/sanity/types.ts",
    path: "./src/**/*.{ts,tsx}",
    schema: "src/sanity/schema.json",
  },
});
`;
};

// ---------------------------------------------------------------------------
// src/sanity/env.ts
// ---------------------------------------------------------------------------

export const getSanityEnv = (): string => {
  return `/** The Sanity project and dataset; the Studio reads the same variables. */
export const projectId = process.env.SANITY_STUDIO_PROJECT_ID ?? "";

export const dataset = process.env.SANITY_STUDIO_DATASET ?? "production";

/** The API version queries run against. Bump it on purpose, never to "now". */
export const apiVersion = "2026-11-01";
`;
};

// ---------------------------------------------------------------------------
// src/sanity/client.ts
// ---------------------------------------------------------------------------

export const getSanityClient = (): string => {
  return `import { createClient, type QueryParams } from "next-sanity";
import { apiVersion, dataset, projectId } from "src/sanity/env";

export const client = createClient({
  apiVersion,
  dataset,
  perspective: "published",
  projectId,
  useCdn: true,
});

/**
 * Runs a GROQ query. Published content is cached under the "sanity" tag until
 * the webhook revalidates it. A preview reads drafts with the read token, skips
 * the cache, and encodes where each string came from (stega), so the Presentation
 * tool can draw click-to-edit overlays.
 */
export const sanityFetch = async <Result>({
  params = {},
  preview,
  query,
}: {
  params?: QueryParams;
  preview: boolean;
  query: string;
}): Promise<Result> => {
  if (preview) {
    return client
      .withConfig({
        perspective: "drafts",
        stega: {
          studioUrl: process.env.SANITY_STUDIO_URL ?? "http://localhost:3333",
        },
        token: process.env.SANITY_API_READ_TOKEN,
        useCdn: false,
      })
      .fetch<Result>(query, params, { cache: "no-store" });
  }

  return client.fetch<Result>(query, params, {
    cache: process.env.NODE_ENV === "production" ? "force-cache" : "no-store",
    next: { tags: ["sanity"] },
  });
};
`;
};

// ---------------------------------------------------------------------------
// src/sanity/queries.ts
// ---------------------------------------------------------------------------

export const getSanityQueries = (): string => {
  return `import { defineQuery } from "next-sanity";

// \`pnpm types:sanity\` generates a result type for every defineQuery here.

export const PAGES_QUERY =
  defineQuery(\`*[_type == "page" && defined(slug.current)]{
  _updatedAt,
  body,
  description,
  noIndex,
  "slug": slug.current,
  title
}\`);

export const PAGE_QUERY =
  defineQuery(\`*[_type == "page" && slug.current == $slug][0]{
  _updatedAt,
  body,
  description,
  noIndex,
  "slug": slug.current,
  title
}\`);
`;
};

// ---------------------------------------------------------------------------
// src/sanity/getPages.ts
// ---------------------------------------------------------------------------

export const getSanityGetPages = (): string => {
  return `import type { PortableTextBlock } from "@portabletext/react";
import { stegaClean } from "next-sanity";
import { sanityFetch } from "src/sanity/client";
import { PAGE_QUERY, PAGES_QUERY } from "src/sanity/queries";

/**
 * What PAGES_QUERY and PAGE_QUERY return for one page. Swap in the generated
 * \\\`PAGES_QUERY_RESULT\\\` from src/sanity/types.ts once \\\`pnpm types:sanity\\\` has run.
 */
type PageResult = {
  _updatedAt: string;
  body: PortableTextBlock[] | null;
  description: string | null;
  noIndex: boolean | null;
  slug: string | null;
  title: string | null;
};

export type ParsedPage = {
  body: PortableTextBlock[];
  enableIndexing: boolean;
  pageDescription: string;
  pageSlug: string;
  pageTitle: string;
  publishDate?: string;
  updatedAt: string;
};

// In a preview, strings carry invisible stega markers for click-to-edit. Clean
// the ones that end up in URLs, <title>, and meta tags; keep them in the body.
const parsePage = (page: PageResult): ParsedPage => ({
  body: page.body ?? [],
  enableIndexing: !page.noIndex,
  pageDescription: stegaClean(page.description) ?? "",
  pageSlug: stegaClean(page.slug) ?? "",
  pageTitle: stegaClean(page.title ?? page.slug) ?? "",
  updatedAt: page._updatedAt,
});

/** Every "page" document with a slug. */
export const fetchPages = async ({
  preview,
}: {
  preview: boolean;
}): Promise<ParsedPage[]> => {
  const pages = await sanityFetch<PageResult[]>({
    preview,
    query: PAGES_QUERY,
  });

  return pages.map(parsePage);
};

export const fetchPage = async ({
  preview,
  slug,
}: {
  preview: boolean;
  slug: string;
}): Promise<ParsedPage | null> => {
  const page = await sanityFetch<PageResult | null>({
    params: { slug },
    preview,
    query: PAGE_QUERY,
  });

  return page ? parsePage(page) : null;
};
`;
};

// ---------------------------------------------------------------------------
// src/sanity/visualEditing.tsx
// ---------------------------------------------------------------------------

export const getSanityVisualEditing = (): string => {
  return `import { draftMode } from "next/headers";
import { VisualEditing } from "next-sanity/visual-editing";

/** Click-to-edit overlays for the Presentation tool, rendered only in draft mode. */
export const SanityVisualEditing = async () => {
  const { isEnabled } = await draftMode();

  if (!isEnabled) {
    return null;
  }

  return <VisualEditing />;
};
`;
};

// ---------------------------------------------------------------------------
// src/app/api/draft-mode/enable/route.ts
// ---------------------------------------------------------------------------

export const getSanityEnableDraftModeRoute = (): string => {
  return `import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { client } from "src/sanity/client";

/**
 * The Presentation tool opens pages through this route. It checks the secret
 * the Studio creates (read with the Viewer token), then enables draft mode.
 */
export const { GET } = defineEnableDraftMode({
  client: client.withConfig({ token: process.env.SANITY_API_READ_TOKEN }),
});
`;
};

// ---------------------------------------------------------------------------
// src/sanity/richText.tsx
// ---------------------------------------------------------------------------

export const getSanityRichText = (): string => {
  return `import { PortableText, type PortableTextBlock } from "@portabletext/react";

type RichTextProps = {
  value: PortableTextBlock[] | null;
};

export const RichText = (props: RichTextProps) => {
  const { value } = props;

  if (!value || value.length === 0) {
    return null;
  }

  return <PortableText value={value} />;
};
`;
};

// ---------------------------------------------------------------------------
// src/sanity/schemaTypes/page.ts
// ---------------------------------------------------------------------------

export const getSanityPageSchema = (): string => {
  return `import { defineArrayMember, defineField, defineType } from "sanity";

export const page = defineType({
  fields: [
    defineField({
      name: "title",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      options: { source: "title" },
      type: "slug",
      validation: (rule) => rule.required(),
    }),
    defineField({
      description: "Shown in search results and link previews.",
      name: "description",
      type: "text",
    }),
    defineField({
      description: "Keep this page out of search engines.",
      initialValue: false,
      name: "noIndex",
      type: "boolean",
    }),
    defineField({
      name: "body",
      of: [defineArrayMember({ type: "block" })],
      type: "array",
    }),
  ],
  name: "page",
  title: "Page",
  type: "document",
});
`;
};

// ---------------------------------------------------------------------------
// src/app/api/revalidate/route.ts
// ---------------------------------------------------------------------------

export const getSanityRevalidateRoute = (): string => {
  return `import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { parseBody } from "next-sanity/webhook";

/**
 * Sanity's webhook calls this when content is published or unpublished. Give
 * the webhook the same secret as SANITY_REVALIDATE_SECRET.
 */
export const POST = async (request: NextRequest) => {
  const secret = process.env.SANITY_REVALIDATE_SECRET;

  if (!secret) {
    return NextResponse.json({ message: "Missing secret" }, { status: 500 });
  }

  const { isValidSignature } = await parseBody(request, secret, true);

  if (!isValidSignature) {
    return NextResponse.json({ message: "Invalid signature" }, { status: 401 });
  }

  revalidateTag("sanity", "max");

  return NextResponse.json({ revalidated: true });
};
`;
};

// ---------------------------------------------------------------------------
// src/tests/factories/RichTextDocument.factory.ts
// ---------------------------------------------------------------------------

export const getSanityRichTextDocumentFactory = (): string => {
  return `import { faker } from "@faker-js/faker";
import type { PortableTextBlock } from "@portabletext/react";
import { BaseFactory } from "src/tests/factories/BaseFactory";
import type { KeysMatch } from "src/types/KeysMatch";

/** A Sanity Portable Text value, wrapped so the factory can build and override it. */
export type RichTextDocument = {
  value: PortableTextBlock[];
};

type RichTextDocumentFactoryOptions = Record<string, never>;

const paragraphWithText = (text: string): PortableTextBlock => ({
  _key: faker.string.alphanumeric(12),
  _type: "block",
  children: [
    { _key: faker.string.alphanumeric(12), _type: "span", marks: [], text },
  ],
  markDefs: [],
  style: "normal",
});

class RichTextDocumentFactory extends BaseFactory<
  RichTextDocument,
  RichTextDocumentFactoryOptions
> {
  build(
    attributes?: Partial<RichTextDocument>,
    _options?: RichTextDocumentFactoryOptions,
  ) {
    const instance = {
      value: [
        paragraphWithText(faker.lorem.sentence()),
        paragraphWithText(faker.lorem.sentence()),
      ],
    } satisfies RichTextDocument;

    const factoryBuilt: RichTextDocument = {
      ...instance,
      ...(attributes ?? {}),
    };

    const _allKeysMustBeInTheInstance: KeysMatch<
      RichTextDocument,
      typeof instance
    > = undefined;

    return factoryBuilt;
  }
}

export const richTextDocumentFactory = new RichTextDocumentFactory();
`;
};

// ---------------------------------------------------------------------------
// docs/handbook/sanity.md
// ---------------------------------------------------------------------------

export const getHandbookSanity = (): string => {
  return `# Sanity integration

Pages come from Sanity. This page covers the schema, the Studio, generated types, queries and getters, previews, and publishing.

## Schema and the Studio

The schema lives in code, so it changes in a PR like everything else.

- **Types**: one file per document or object type in \`src/sanity/schemaTypes/\`, built with \`defineType\` and \`defineField\`, and listed in \`schemaTypes\` in \`sanity.config.ts\`. Schema files import only from \`sanity\`, because the Studio is bundled separately from the site.
- **Studio**: \`sanity.config.ts\` at the root. \`pnpm studio\` runs it on http://localhost:3333; \`pnpm studio:deploy\` hosts it at \`<name>.sanity.studio\`. Redeploy after a schema change so editors see it.
- **Removing or renaming a field** leaves old values in the dataset. Write a migration (\`npx sanity migration create\`) instead of deleting a field editors have used.

## Generated types

\`pnpm types:sanity\` extracts the schema to \`src/sanity/schema.json\` and generates \`src/sanity/types.ts\`: a type for every schema type, and a \`<NAME>_RESULT\` type for every \`defineQuery\`. Both files are **generated** and **must never be edited by hand**. Run it after every schema or query change.

## Queries and getters

- **Queries**: GROQ in \`src/sanity/queries.ts\`, each wrapped in \`defineQuery\` so typegen can type its result. Project only the fields a component needs, and order in the query (\`| order(...)\`), never in the app.
- **Client**: \`sanityFetch\` in \`src/sanity/client.ts\` is the only way to query. It caches published content under the \`sanity\` tag and reads drafts during a preview.
- **Getters**: \`src/sanity/get*.ts\` call \`sanityFetch\` and return parsed shapes. \`getPages.ts\` implements \`fetchPages\` and \`fetchPage\`, which the \`[slug]\` route and the sitemap use. Components never see raw query results.
- **Images**: when the first type gets an image field, add \`@sanity/image-url\` and a \`urlForImage\` helper in \`src/sanity/image.ts\` (\`createImageUrlBuilder({ dataset, projectId })\` from \`src/sanity/env\`), so every \`cdn.sanity.io\` URL honors the editor's crop and hotspot.
- **Rich text**: render Portable Text with \`RichText\` from \`src/sanity/richText.tsx\`. In specs, build values with \`richTextDocumentFactory\` ([factories.md](factories.md)).

## Previews and visual editing

- **Presentation tool**: the Studio's **Presentation** tab shows the site next to the document. It opens pages through \`/api/draft-mode/enable\`, which checks a secret the Studio creates and enables draft mode. \`locations\` in \`sanity.config.ts\` maps each document type to the URLs it appears on; add an entry for every type that has its own page.
- **Click-to-edit**: in draft mode, \`sanityFetch\` encodes where each string came from (stega), and \`<SanityVisualEditing />\` in the root layout draws overlays that open the field in the Studio. Run \`stegaClean\` on any string used for logic, URLs, \`<title>\`, or meta tags, as \`parsePage\` does; leave it on text a visitor reads.
- **Framing**: the CSP's \`frame-ancestors\` allows only \`SANITY_STUDIO_URL\` (http://localhost:3333 when unset) to frame the site. Set it to the deployed Studio's URL in production.
- **Without the Studio**: \`/api/draft?previewSecret=<SANITY_PREVIEW_SECRET>&redirect=/<slug>\` starts draft mode, and \`pnpm dev:preview\` opens it for you. \`/api/disable-draft\` ends either kind.
- During a preview, getters pass \`preview: true\` and \`sanityFetch\` reads drafts with \`SANITY_API_READ_TOKEN\` (a Viewer token). The token stays on the server.

## Publishing

Published content is cached under the \`sanity\` tag. A Sanity webhook (**API → Webhooks**, on create, update, and delete) calls \`/api/revalidate\` with a secret that matches \`SANITY_REVALIDATE_SECRET\`, and the route checks its signature before refreshing.
`;
};

export const sanity: CmsAdapter = {
  componentSkill: {
    inventory:
      "`schemaTypes` in `sanity.config.ts`: every type editors can add, and the GROQ projections in `src/sanity/queries.ts` that fetch them",
    steps: [
      "Add an object type in `src/sanity/schemaTypes/<name>.ts` with `defineType` and `defineField`, list it in `schemaTypes` in `sanity.config.ts`, and add it to the field editors place it in (on the first block, add a `sections` array to `page`).",
      "Project its fields in `src/sanity/queries.ts`, run `pnpm types:sanity`, and parse the generated result type into the component's props in a getter. Never edit `src/sanity/types.ts` or `src/sanity/schema.json`.",
      "Render it from the component that maps each block's `_type` to a component, with rich text through `RichText` from `src/sanity/richText.tsx`, and images through `urlForImage` from `src/sanity/image.ts` (create it the first time, as `docs/handbook/sanity.md` describes).",
    ],
  },
  csp: {
    childSrc: [],
    frameAncestors: {
      env: "SANITY_STUDIO_URL",
      fallback: "http://localhost:3333",
    },
    imgSrc: ["cdn.sanity.io"],
    scriptSrc: [],
  },
  dependencies: [
    "@portabletext/react",
    "next-sanity",
    "sanity",
    "styled-components",
  ],
  devDependencies: [],
  dir: "src/sanity",
  docs: {
    apiRoutesPreview: `| \`GET /api/draft-mode/enable\` | Enable draft mode for the Studio's Presentation tool (checks the Studio's secret) |
| \`GET /api/draft\` | Enable draft mode (preview secret query param) |
| \`GET /api/disable-draft\` | Exit draft mode |
| \`POST /api/revalidate\` | Refresh cached content (Sanity webhook, checks the signature against \`SANITY_REVALIDATE_SECRET\`) |
`,
    architectureDir: `### \`src/sanity/\`

- **Schema**: \`schemaTypes/\` — the document and object types, listed in the Studio's \`sanity.config.ts\`.
- **Queries**: \`queries.ts\` — GROQ wrapped in \`defineQuery\`.
- **Client**: \`client.ts\` — \`sanityFetch\`, cached for published content and uncached drafts during previews.
- **Getters**: \`get*.ts\` files — run queries and return parsed shapes.
- **Rich text**: \`richText.tsx\` renders Portable Text.
- **Visual editing**: \`visualEditing.tsx\` — click-to-edit overlays the root layout renders in draft mode.
- **Types**: \`types.ts\` and \`schema.json\` — generated; run \`pnpm types:sanity\`.

`,
    conventions:
      "- **Sanity types**: `src/sanity/types.ts` and `src/sanity/schema.json` are generated (`pnpm types:sanity`). Change the schema in `src/sanity/schemaTypes/` and regenerate; never edit those files.\n- **Sanity ordering**: Do not sort Sanity results in the app. Order in the GROQ query.\n",
    driftReminder:
      "This session touched src/sanity/. If the schema or a query changed, run pnpm types:sanity and check the getters still match the generated types (see docs/handbook/sanity.md → Generated types).",
    envPreview: `- **Presentation tool**: \`src/app/api/draft-mode/enable/route.ts\` checks the Studio's secret and enables draft mode. **\`SANITY_STUDIO_URL\`** is the only origin the CSP lets frame the site, and **\`SANITY_STUDIO_PREVIEW_URL\`** is the site the Studio previews.
- **Enable draft**: \`src/app/api/draft/route.ts\` checks \`previewSecret\` against **\`SANITY_PREVIEW_SECRET\`**, enables draft mode, then redirects.
- **Disable draft**: \`src/app/api/disable-draft/route.ts\`.
- **Preview content**: Getters pass \`preview: true\`, and \`sanityFetch\` reads drafts with \`SANITY_API_READ_TOKEN\`.`,
    envSummary: `- **Sanity** — project id and dataset (shared with the Studio), a Viewer token for drafts, the preview secret, and the webhook secret.
`,
    platformScriptRows: `| \`pnpm types:sanity\` | Extract the schema and regenerate \`src/sanity/types.ts\`. |
| \`pnpm studio\` | Run the Sanity Studio on http://localhost:3333. |
| \`pnpm studio:deploy\` | Deploy the Studio to \`<name>.sanity.studio\`. |
`,
    readmeGettingStarted: `
# Generate Sanity TypeScript types from the schema
pnpm types:sanity

# Run the Studio on http://localhost:3333
pnpm studio
`,
    readmePreview: `Open the **Presentation** tab in the Studio to edit a page next to a live preview; click any text to jump to its field.

Without the Studio, visit \`/api/draft?previewSecret=YOUR_SECRET&redirect=/\` to enable draft mode.
Visit \`/api/disable-draft\` to exit.

Or use \`pnpm dev:preview\` which auto-opens draft mode after the server starts.`,
    readmePrerequisite:
      "**Sanity project** — Create a project at sanity.io/manage (or with `npx sanity projects create`) and note its id and dataset for the **Sanity** variables in **`.env.local.example`** (then see **[Sanity setup](#sanity-setup)**).",
    readmeScriptsRow:
      "| `pnpm types:sanity` | Extract the Sanity schema and regenerate `src/sanity/types.ts` |\n| `pnpm studio` | Run the Sanity Studio locally |\n",
    readmeSetup: `## Sanity setup

1. Fill in \`SANITY_STUDIO_PROJECT_ID\` and \`SANITY_STUDIO_DATASET\` in \`.env.local\`
2. Run \`pnpm studio\`, sign in, and add \`http://localhost:3333\` as a CORS origin with credentials if Sanity asks
3. Create a Viewer token under **API → Tokens** for \`SANITY_API_READ_TOKEN\`, and pick secrets for \`SANITY_PREVIEW_SECRET\` and \`SANITY_REVALIDATE_SECRET\`
4. Set \`SANITY_STUDIO_URL\` (the Studio's URL) on the site and \`SANITY_STUDIO_PREVIEW_URL\` (the site's URL) where the Studio is built, so the Presentation tool can frame the site
5. Add a webhook under **API → Webhooks** that posts to \`https://<your-site>/api/revalidate\` with the revalidate secret
6. Run \`pnpm types:sanity\`, and \`pnpm studio:deploy\` when editors need the Studio

See \`docs/handbook/sanity.md\` for full guidance.

`,
    sourceLayoutRows: "",
  },
  envExample: [
    "# ── Sanity ──────────────────────────────────────────────────────────────────",
    "# Project and dataset, read by the site and the Studio (sanity.io/manage)",
    "SANITY_STUDIO_PROJECT_ID=",
    "SANITY_STUDIO_DATASET=production",
    "",
    "# Viewer token, used on the server to read drafts during a preview",
    "SANITY_API_READ_TOKEN=",
    "",
    "# Secret used to authenticate draft mode requests",
    "SANITY_PREVIEW_SECRET=",
    "",
    "# Where the Studio runs; the only origin allowed to frame the site, and the",
    "# target of click-to-edit links (http://localhost:3333 when unset)",
    "SANITY_STUDIO_URL=",
    "",
    "# The site the Studio's Presentation tool previews (localhost when unset)",
    "SANITY_STUDIO_PREVIEW_URL=",
    "",
    "# Secret Sanity's webhook signs requests to /api/revalidate with",
    "SANITY_REVALIDATE_SECRET=",
    "",
  ],
  files: (a) => [
    ["sanity.cli.ts", getSanityCliConfig()],
    ["sanity.config.ts", getSanityStudioConfig(a)],
    ["src/sanity/client.ts", getSanityClient()],
    ["src/sanity/env.ts", getSanityEnv()],
    ["src/sanity/getPages.ts", getSanityGetPages()],
    ["src/sanity/queries.ts", getSanityQueries()],
    ["src/sanity/richText.tsx", getSanityRichText()],
    ["src/sanity/schemaTypes/page.ts", getSanityPageSchema()],
    ["src/sanity/visualEditing.tsx", getSanityVisualEditing()],
  ],
  generatedPaths: ["src/sanity/types.ts", "src/sanity/schema.json"],
  handbook: { content: getHandbookSanity, file: "sanity.md" },
  id: "sanity",
  imageHosts: ["cdn.sanity.io"],
  indexComponentDirs: [],
  name: "Sanity",
  nextConfigEnv: [],
  optimizePackageImports: [],
  pageBody: {
    imports: ['import { RichText } from "src/sanity/richText";'],
    jsx: "<RichText value={page.body} />",
  },
  preconnectOrigins: ["https://cdn.sanity.io"],
  preview: {
    exitPath: "/api/disable-draft",
    layout: {
      element: "<SanityVisualEditing />",
      imports: [
        'import { SanityVisualEditing } from "src/sanity/visualEditing";',
      ],
    },
    routes: () => [
      ["src/app/api/draft/route.ts", getDraftRoute("SANITY_PREVIEW_SECRET")],
      [
        "src/app/api/draft-mode/enable/route.ts",
        getSanityEnableDraftModeRoute(),
      ],
      ["src/app/api/disable-draft/route.ts", getDisableDraftRoute()],
      ["src/app/api/revalidate/route.ts", getSanityRevalidateRoute()],
    ],
    secretEnv: "SANITY_PREVIEW_SECRET",
  },
  reviewer: {
    checks: [
      "**Generated files stay generated**: `src/sanity/types.ts` and `src/sanity/schema.json` are not edited by hand. The schema changes in `src/sanity/schemaTypes/`, then `pnpm types:sanity`.",
      "**Schema**: each type is its own file in `src/sanity/schemaTypes/`, built with `defineType` and `defineField`, listed in `schemaTypes` in `sanity.config.ts`, and import only from `sanity`. A removed or renamed field that editors used comes with a migration.",
      "**Queries**: GROQ lives in `src/sanity/queries.ts`, wrapped in `defineQuery`, projects only the fields components need, and orders in the query.",
      "**Only getters query**: `sanityFetch` from `src/sanity/client.ts` is called in `src/sanity/get*.ts` and nothing else, and `getPages.ts` still exports `fetchPages` and `fetchPage`.",
      "**Parsers between results and components**: components take parsed props, never raw query results.",
      "**Previews**: getters pass `preview` through, and `SANITY_API_READ_TOKEN` is only read on the server.",
      "**Stega**: strings used for logic, URLs, `<title>`, or meta tags go through `stegaClean`, and a new document type with its own page gets an entry in `locations` in `sanity.config.ts`.",
      "**Images and rich text** go through `urlForImage` (`src/sanity/image.ts`) and `RichText` (`src/sanity/richText.tsx`).",
      "**Specs** build Portable Text with factories (`richTextDocumentFactory`), not hand-written objects.",
    ],
    description:
      "Read-only reviewer for Sanity code. Checks changes under src/sanity/ against docs/handbook/sanity.md: no edits to generated types, schema types built with defineType, GROQ wrapped in defineQuery, only getters query, parsers between results and components, and stega cleaned where strings drive logic or metadata. Use after changing the schema, queries, getters, or Sanity-driven pages, and from /handbook-review.",
  },
  richTextDocumentFactory: getSanityRichTextDocumentFactory,
  scripts: {
    studio: "sanity dev --port 3333",
    "studio:deploy": "sanity deploy",
  },
  tsconfigPaths: {},
  typesScript: {
    command:
      "sanity schemas extract --path src/sanity/schema.json --enforce-required-fields && sanity typegen generate && biome format --write src/sanity/types.ts",
    name: "types:sanity",
  },
};
