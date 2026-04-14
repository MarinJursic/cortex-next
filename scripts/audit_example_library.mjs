import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const libraryPath = path.resolve(process.cwd(), "data/expanded-example-library.json");
const entries = JSON.parse(fs.readFileSync(libraryPath, "utf8"));

function normalizeWhitespace(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeAssetIdentity(value) {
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

function getAssetExtension(value) {
  try {
    const pathname = new URL(value).pathname;
    return path.extname(pathname).toLowerCase();
  } catch {
    return path.extname(value).toLowerCase();
  }
}

function findDuplicates(items, identityBuilder) {
  const seen = new Map();
  const duplicates = [];

  for (const item of items) {
    const identity = identityBuilder(item);
    if (!identity) {
      continue;
    }
    const first = seen.get(identity);
    if (first) {
      duplicates.push([identity, first.id, item.id]);
      continue;
    }
    seen.set(identity, item);
  }

  return duplicates;
}

const thematicRules = {
  audio: [
    ["apollo", [/apollo/i, /eagle has landed/i, /small step/i]],
    ["mercury", [/mercury/i, /godspeed/i, /zero-g/i, /clock started/i]],
    ["shuttle", [/\bsts[- ]?/i, /shuttle/i]],
    ["clapping", [/clapp/i, /applause/i]],
    ["cat", [/\bcat\b/i, /meow/i, /kitten/i]],
    ["dog", [/dog/i, /bark/i]],
    ["doorbell", [/doorbell/i]],
    ["lullaby", [/lull/i, /nana/i]],
    ["heartbeat", [/heartbeat/i, /heart beating/i]],
    ["pouring-water", [/pouring water/i]],
  ],
  video: [
    ["fireworks", [/fireworks/i]],
    ["funeral", [/funeral/i]],
    ["pongal", [/pongal/i]],
    ["rain", [/\brain\b/i, /duck pond/i]],
    ["lightning", [/lightning/i, /lightnings/i]],
    ["train", [/\btrain\b/i, /subway/i, /commuterline/i]],
    ["waterfall", [/waterfall/i]],
    ["cat", [/\bcat\b/i, /kitten/i]],
    ["drawing", [/drawing/i]],
  ],
};

function findThematicDuplicates(items) {
  const conflicts = [];

  for (const [modality, rules] of Object.entries(thematicRules)) {
    const modalityItems = items.filter((item) => item.modality === modality);

    for (const [family, patterns] of rules) {
      const hits = modalityItems.filter((item) => {
        const haystack = [item.id, item.label, item.sourceLabel ?? ""].join(" ");
        return patterns.some((pattern) => pattern.test(haystack));
      });

      if (hits.length > 1) {
        conflicts.push({
          modality,
          family,
          ids: hits.map((item) => item.id),
        });
      }
    }
  }

  return conflicts;
}

const countsByModality = entries.reduce(
  (accumulator, entry) => {
    accumulator[entry.modality] += 1;
    return accumulator;
  },
  { text: 0, audio: 0, video: 0 },
);

const countsByGroup = [...entries.reduce((accumulator, entry) => {
  accumulator.set(entry.useCaseGroup, (accumulator.get(entry.useCaseGroup) ?? 0) + 1);
  return accumulator;
}, new Map()).entries()].sort((left, right) => left[0].localeCompare(right[0]));

const duplicateTexts = findDuplicates(entries, (entry) =>
  entry.modality === "text" && entry.text ? `text:${normalizeWhitespace(entry.text)}` : null,
);
const duplicateMedia = findDuplicates(entries, (entry) =>
  entry.modality !== "text" && entry.previewUrl ? `media:${normalizeAssetIdentity(entry.previewUrl)}` : null,
);
const thematicDuplicates = findThematicDuplicates(entries);
const modalityMismatches = entries
  .filter((entry) => entry.modality !== "text" && entry.previewUrl)
  .filter((entry) => {
    const extension = getAssetExtension(entry.previewUrl);
    if (entry.modality === "audio") {
      return [".ogv", ".webm", ".mp4", ".mov", ".m4v"].includes(extension);
    }
    return false;
  })
  .map((entry) => [entry.id, entry.previewUrl]);
const durationViolations = entries
  .filter((entry) => entry.modality !== "text")
  .filter((entry) => typeof entry.durationSeconds !== "number" || entry.durationSeconds > 30)
  .map((entry) => [entry.id, entry.durationSeconds]);

console.log(
  JSON.stringify(
    {
      total: entries.length,
      countsByModality,
      countsByGroup,
      duplicateTexts,
      duplicateMedia,
      thematicDuplicates,
      modalityMismatches,
      durationViolations,
    },
    null,
    2,
  ),
);

if (
  duplicateTexts.length ||
  duplicateMedia.length ||
  thematicDuplicates.length ||
  modalityMismatches.length ||
  durationViolations.length
) {
  process.exitCode = 1;
}
