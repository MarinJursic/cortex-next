import type { BrainGuide, TopRegion } from "@/lib/schemas";

export type BrainHoverInfo = {
  hemisphere: "LH" | "RH";
  parcelName: string;
  systemLabel: string;
  roleLabel: string;
  roleDescription: string;
  activationFraction: number;
  activationLabel: string;
  clientX: number;
  clientY: number;
};

export type BrainRegionCallout = {
  key: string;
  hemisphere: "LH" | "RH";
  parcelName: string;
  systemLabel: string;
  roleLabel: string;
  roleDescription: string;
  activationFraction: number;
  activationLabel: string;
  anchorX: number;
  anchorY: number;
  cardX: number;
  cardY: number;
  cardWidth: number;
  cardHeight: number;
  connectorY: number;
  align: "left" | "right";
};

export function describeActivationLevel(fraction: number) {
  if (fraction >= 0.72) {
    return "High activity";
  }
  if (fraction >= 0.38) {
    return "Moderate activity";
  }
  if (fraction >= 0.14) {
    return "Light activity";
  }
  return "Low activity";
}

export function findParcelIdForTopRegion(region: TopRegion, guide: BrainGuide) {
  const canonical = region.parcel_canonical?.trim().toLowerCase();
  if (!canonical) {
    return null;
  }
  return guide.parcels.find((parcel) => parcel.canonical.toLowerCase() === canonical)?.id ?? null;
}

export function getParcelCopy(
  guide: BrainGuide,
  parcelId: number,
  hemisphere: "LH" | "RH",
) {
  const parcel = guide.parcels[parcelId] ?? guide.parcels[0];
  const canonical = parcel?.canonical ?? "unknown";
  const displayName = parcel?.displayName ?? "unmapped cortex";
  const isUnknown = !canonical || canonical === "unknown" || canonical === "???";
  const role = describeParcelRole({
    canonical: isUnknown ? "unknown" : canonical,
    hemisphere,
    systemId: parcel?.systemId ?? "other",
  });

  return {
    parcelName: isUnknown ? "unmapped cortex" : displayName,
    systemLabel: isUnknown ? "Other cortical areas" : parcel?.systemLabel ?? "Other cortical areas",
    roleLabel: parcel?.roleLabel ?? role.roleLabel,
    roleDescription: parcel?.roleDescription ?? role.roleDescription,
  };
}

function describeParcelRole({
  canonical,
  hemisphere,
  systemId,
}: {
  canonical: string;
  hemisphere: "LH" | "RH";
  systemId: string;
}) {
  const normalized = canonical.toUpperCase();

  const applyHemisphereNuance = (base: string) => {
    if (systemId === "language_semantics") {
      return hemisphere === "LH"
        ? `${base} On the left side, this usually leans more on literal wording and sentence structure.`
        : `${base} On the right side, this usually leans more on tone, gist, and nuance.`;
    }
    if (systemId === "auditory_speech") {
      return hemisphere === "LH"
        ? `${base} On the left side, this tends to track verbal detail more closely.`
        : `${base} On the right side, this tends to track rhythm, cadence, and vocal feel more closely.`;
    }
    return base;
  };

  const exact = new Map<string, { roleLabel: string; roleDescription: string }>([
    [
      "44",
      {
        roleLabel: "Wording",
        roleDescription: applyHemisphereNuance(
          "This area helps shape wording, syntax, and how a phrase is put together.",
        ),
      },
    ],
    [
      "45",
      {
        roleLabel: "Wording",
        roleDescription: applyHemisphereNuance(
          "This area helps unpack phrase meaning and deliberate word choice.",
        ),
      },
    ],
    [
      "A1",
      {
        roleLabel: "Speech rhythm",
        roleDescription: applyHemisphereNuance(
          "This area helps decode speech-like sound and the basic rhythm of how a line would be heard.",
        ),
      },
    ],
    [
      "A4",
      {
        roleLabel: "Speech rhythm",
        roleDescription: applyHemisphereNuance(
          "This area helps decode more detailed speech rhythm and auditory texture.",
        ),
      },
    ],
    [
      "A5",
      {
        roleLabel: "Speech rhythm",
        roleDescription: applyHemisphereNuance(
          "This area helps with richer sound patterning, cadence, and how spoken the line feels.",
        ),
      },
    ],
    [
      "FFC",
      {
        roleLabel: "Mental imagery",
        roleDescription:
          "This area helps create vivid internal pictures, especially when a phrase suggests a concrete scene or visual identity.",
      },
    ],
    [
      "PH",
      {
        roleLabel: "Scene building",
        roleDescription:
          "This area helps place the message into a fuller scene, memory, or context you can mentally step into.",
      },
    ],
    [
      "9-46D",
      {
        roleLabel: "Focus",
        roleDescription:
          "This area helps hold attention and mental control when a line asks the brain to work harder.",
      },
    ],
    [
      "8BM",
      {
        roleLabel: "Focus",
        roleDescription:
          "This area helps maintain directed attention and mental effort while evaluating a message.",
      },
    ],
    [
      "PGP",
      {
        roleLabel: "Personal meaning",
        roleDescription:
          "This area helps connect the line to bigger meaning, implication, and what it may say about the viewer.",
      },
    ],
    [
      "PGI",
      {
        roleLabel: "Personal meaning",
        roleDescription:
          "This area helps connect what the line says to broader context, memory, and interpretation.",
      },
    ],
  ]);

  const fromExact = exact.get(normalized);
  if (fromExact) {
    return fromExact;
  }

  const startsWith = (
    prefixes: string[],
    roleLabel: string,
    roleDescription: string,
  ) => {
    if (prefixes.some((prefix) => normalized.startsWith(prefix))) {
      return {
        roleLabel,
        roleDescription:
          systemId === "language_semantics" || systemId === "auditory_speech"
            ? applyHemisphereNuance(roleDescription)
            : roleDescription,
      };
    }
    return null;
  };

  return (
    startsWith(
      ["STS", "TG", "TPOJ", "TE1", "IFS", "IFJ", "47"],
      "Meaning",
      "This area helps connect a phrase to nuance, implied meaning, and sentence-level interpretation.",
    ) ||
    startsWith(
      ["A", "LBELT", "MBELT", "PBELT", "TA", "STV", "AVI", "AAIC"],
      "Speech rhythm",
      "This area helps decode cadence, rhythm, and the spoken feel of the line.",
    ) ||
    startsWith(
      ["10", "23", "31", "32", "PG", "POS", "RSC"],
      "Personal meaning",
      "This area helps link a message to memory, self-relevance, and wider context.",
    ) ||
    startsWith(
      ["V", "VMV", "VO", "LO", "FFC", "PH", "PIT", "MT", "MST", "FST"],
      "Mental imagery",
      "This area helps form internal pictures, scene detail, and visual motion in the mind.",
    ) ||
    startsWith(
      ["1", "2", "3", "4", "5", "6", "24D", "SMA"],
      "Action readiness",
      "This area helps create a sense of movement, doing, or readiness to act.",
    ) ||
    startsWith(
      ["8", "9-46", "46", "FEF", "SCEF", "AIP", "LIP", "VIP", "IP", "7A", "7P", "MIP", "PF"],
      "Focus",
      "This area helps focus attention and manage how mentally demanding the line feels.",
    ) || {
      roleLabel: "Cortical response",
      roleDescription:
        "This area is part of the broader cortical response pattern rather than one highly specific reading cue.",
    }
  );
}
