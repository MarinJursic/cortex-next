import libraryData from "@/data/expanded-example-library.json";
import type { FixtureItem } from "@/lib/schemas";
import { normalizePreviewUrl } from "@/lib/preview-media";

type Modality = "text" | "audio" | "video";

type CuratedExampleSeed = {
  id: string;
  label: string;
  modality: Modality;
  useCaseGroup: string;
  clientUseCase: string;
  whatItRepresents: string;
  whySelected: string;
  expectedOutput: string;
  emotions: string[];
  text: string | null;
  sourceLabel: string | null;
  sourceUrl: string | null;
  previewUrl: string | null;
  durationSeconds: number | null;
};

export type ExampleLibraryEntry = CuratedExampleSeed & {
  capturedFixture: FixtureItem;
};

const CURATED_EXAMPLES = libraryData as CuratedExampleSeed[];

function normalizeWhitespace(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeAssetIdentity(value: string) {
  const fallback = value.trim().toLowerCase();
  try {
    const pathname = new URL(value).pathname;
    const filename = decodeURIComponent(pathname.split("/").filter(Boolean).at(-1) ?? "");
    if (!filename) {
      return fallback;
    }
    return filename.replace(/^File:/i, "").replace(/[\s_]+/g, "_").toLowerCase();
  } catch {
    return fallback;
  }
}

function buildSeedIdentity(seed: CuratedExampleSeed) {
  if (seed.modality === "text") {
    return `text:${normalizeWhitespace(seed.text ?? "")}`;
  }

  const identitySource = seed.previewUrl ?? seed.sourceUrl;
  if (!identitySource) {
    return null;
  }
  return `media:${normalizeAssetIdentity(identitySource)}`;
}

function buildFixtureIdentity(fixture: FixtureItem) {
  if (fixture.modality === "text" || !fixture.source_url) {
    return null;
  }
  return `media:${normalizeAssetIdentity(fixture.source_url)}`;
}

function assertUniqueExamples(seeds: CuratedExampleSeed[]) {
  const seen = new Map<string, string>();

  for (const seed of seeds) {
    const identity = buildSeedIdentity(seed);
    if (!identity) {
      continue;
    }
    const duplicateId = seen.get(identity);
    if (duplicateId) {
      throw new Error(`Duplicate example identity detected for '${duplicateId}' and '${seed.id}'.`);
    }
    seen.set(identity, seed.id);
  }
}

assertUniqueExamples(CURATED_EXAMPLES);

export function buildExampleLibrary(capturedFixtures: FixtureItem[]): ExampleLibraryEntry[] {
  const capturedById = new Map(capturedFixtures.map((fixture) => [fixture.id, fixture]));
  const capturedByIdentity = new Map<string, FixtureItem>();

  for (const fixture of capturedFixtures) {
    const identity = buildFixtureIdentity(fixture);
    if (identity && !capturedByIdentity.has(identity)) {
      capturedByIdentity.set(identity, fixture);
    }
  }

  const matchedCapturedIds = new Set<string>();
  const curatedEntries: ExampleLibraryEntry[] = CURATED_EXAMPLES.flatMap((seed) => {
    const seedIdentity = buildSeedIdentity(seed);
    const capturedFixture =
      capturedById.get(seed.id) ?? (seedIdentity ? capturedByIdentity.get(seedIdentity) ?? null : null);

    if (!capturedFixture) {
      return [];
    }

    matchedCapturedIds.add(capturedFixture.id);
    return [
      {
        ...seed,
        id: capturedFixture.id,
        label: capturedFixture.label || seed.label,
        modality: capturedFixture.modality,
        useCaseGroup: capturedFixture.use_case || seed.useCaseGroup,
        clientUseCase: capturedFixture.client_use_case ?? seed.clientUseCase,
        whatItRepresents: capturedFixture.what_it_represents ?? seed.whatItRepresents,
        whySelected: capturedFixture.why_selected ?? seed.whySelected,
        expectedOutput: capturedFixture.expected_output ?? seed.expectedOutput,
        text: capturedFixture.text ?? seed.text,
        sourceLabel: capturedFixture.source_provider,
        sourceUrl: capturedFixture.source_url ?? seed.sourceUrl,
        previewUrl: normalizePreviewUrl(
          capturedFixture.preview_url ?? capturedFixture.source_url ?? seed.previewUrl ?? seed.sourceUrl,
          capturedFixture.modality,
        ),
        capturedFixture,
      },
    ];
  });

  const knownIds = new Set(curatedEntries.map((entry) => entry.id));
  const unmatchedCapturedEntries = capturedFixtures
    .filter((fixture) => !knownIds.has(fixture.id) && !matchedCapturedIds.has(fixture.id))
    .map((fixture) => ({
      id: fixture.id,
      label: fixture.label,
      modality: fixture.modality,
      useCaseGroup: fixture.use_case,
      clientUseCase: fixture.client_use_case ?? fixture.label,
      whatItRepresents:
        fixture.what_it_represents ?? fixture.description ?? "Example stimulus available in the library.",
      whySelected:
        fixture.why_selected ?? "This example is available for analysis in the current environment.",
      expectedOutput:
        fixture.expected_output ?? "Use the analysis to inspect the cortical response pattern.",
      emotions: ["captured"],
      text: fixture.text ?? null,
      sourceLabel: fixture.source_provider,
      sourceUrl: fixture.source_url ?? null,
      previewUrl: normalizePreviewUrl(fixture.preview_url ?? fixture.source_url ?? null, fixture.modality),
      durationSeconds: null,
      capturedFixture: fixture,
    }));

  return [...curatedEntries, ...unmatchedCapturedEntries];
}

export const EXAMPLE_LIBRARY_GROUPS = Array.from(
  new Set(CURATED_EXAMPLES.map((entry) => entry.useCaseGroup)),
).sort();
