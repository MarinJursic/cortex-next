/**
 * Mock data for running Cortex without the GPU backend.
 *
 * Contains pre-built summaries for the 3 UI-suggested prompts plus a
 * fallback generator that produces plausible output for any arbitrary text.
 *
 * Frame activity arrays are generated synthetically using the same
 * sinusoidal-ramp + region-intensity heuristic as the Python
 * MockAnalysisProvider.
 */

import type { AnalysisSummary, FrameEvent } from "@/lib/schemas";

const REGION_COUNTS = [342, 342, 341, 341, 341, 341];
const TOTAL_FRAMES = 36;

const REGION_IDS = [
  "anterior",
  "posterior",
  "dorsal",
  "ventral",
  "lateral",
  "medial",
] as const;

type RegionTargets = Record<(typeof REGION_IDS)[number], number>;

// ── Pseudo-random number generator (seeded, deterministic) ───────────
function mulberry32(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (Math.imul(31, hash) + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

// ── Activity array generation ────────────────────────────────────────

function gaussianProfile(count: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = (2 * i) / (count - 1) - 1; // -1 to 1
    result.push(Math.exp(-(x * x) * 2.2));
  }
  return result;
}

function buildHemisphereActivity(
  targets: RegionTargets,
  ramp: number,
  hemiBias: number,
  rng: () => number,
): number[] {
  const values: number[] = [];
  const base = 0.12 + 0.08 * ramp;

  for (let r = 0; r < REGION_IDS.length; r++) {
    const regionId = REGION_IDS[r];
    const count = REGION_COUNTS[r];
    const center = Math.min(1, Math.max(0, base + targets[regionId] * hemiBias * 0.72));
    const profile = gaussianProfile(count);

    for (let i = 0; i < count; i++) {
      const jitter = (rng() - 0.5) * 0.07;
      values.push(Math.min(1, Math.max(0, center * profile[i] + 0.15 + jitter)));
    }
  }

  return values.map((v) => Math.round(v * 10000) / 10000);
}

export function generateMockFrames(targets: RegionTargets, seed: number): FrameEvent[] {
  const rng = mulberry32(seed);
  const frames: FrameEvent[] = [];

  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const progress = i / Math.max(TOTAL_FRAMES - 1, 1);
    const ramp = Math.sin(progress * Math.PI);
    frames.push({
      type: "analysis.frame",
      session_id: "mock-session",
      frame_index: i,
      total_frames: TOTAL_FRAMES,
      progress: Math.round(progress * 1000) / 1000,
      activity_lh: buildHemisphereActivity(targets, ramp, 1.06, rng),
      activity_rh: buildHemisphereActivity(targets, ramp, 0.97, rng),
      emphasis: "Mock surface stream",
    });
  }

  return frames;
}

// ── Keyword-based target derivation (mirrors Python backend) ─────────

function deriveTextTargets(text: string): RegionTargets {
  const lowered = text.toLowerCase();
  const tokens = lowered.match(/[a-z']+/g) ?? [];
  const tokenSet = new Set(tokens);

  const curiosityWords = new Set(["discover", "unlock", "explore", "future", "potential", "imagine"]);
  const rewardWords = new Set(["win", "gain", "reward", "growth", "better", "advantage", "power"]);
  const tensionWords = new Set(["now", "urgent", "before", "late", "limited", "risk", "fear"]);
  const clarityWords = new Set(["clear", "simple", "calm", "plain", "direct", "trust", "step", "plan"]);
  const loadWords = new Set(["transform", "strategy", "architect", "platform", "system", "optimize"]);

  const score = (words: Set<string>, base: number, bonus: number) => {
    let hits = 0;
    for (const t of tokenSet) {
      if (words.has(t)) hits++;
    }
    return Math.min(0.95, Math.max(0.15, base + hits * bonus));
  };

  const curiosity = score(curiosityWords, 0.42, 0.09);
  const rewardProxy = score(rewardWords, 0.38, 0.1);
  const tension = score(tensionWords, 0.24 + (text.includes("!") ? 0.08 : 0), 0.12);
  const clarity = score(clarityWords, 0.5, 0.08) - Math.min(text.length / 700, 0.12);
  const cognitiveLoad = score(loadWords, 0.3 + Math.min(tokens.length / 30, 0.18), 0.08);

  return {
    anterior: Math.min(1, Math.max(0, curiosity + clarity * 0.2)),
    posterior: Math.min(1, Math.max(0, rewardProxy * 0.4 + curiosity * 0.3)),
    dorsal: Math.min(1, Math.max(0, cognitiveLoad + clarity * 0.1)),
    ventral: Math.min(1, Math.max(0, rewardProxy + tension * 0.2)),
    lateral: Math.min(1, Math.max(0, tension + rewardProxy * 0.1)),
    medial: Math.min(1, Math.max(0, clarity + cognitiveLoad * 0.15)),
  };
}

// ── Pre-built mock summaries ─────────────────────────────────────────

type MockCase = {
  targets: RegionTargets;
  summary: AnalysisSummary;
};

const PREBUILT: Record<string, MockCase> = {
  // ── UI Suggestion 1 ──
  "Unlock your potential.": {
    targets: { anterior: 0.62, posterior: 0.38, dorsal: 0.35, ventral: 0.52, lateral: 0.30, medial: 0.55 },
    summary: {
      headline: "This feels emotionally active and easy to absorb.",
      narrative:
        "The phrase 'Unlock your potential' sparks moderate emotional energy that feels alive but not overwhelming. It's easy to process quickly, though it reads more as direct information than an immersive story. There's some inviting pull that makes you lean in, but it doesn't feel overwhelmingly compelling yet.",
      provider: "mock",
      insights_title: "Neural scorecard",
      insights: [
        { id: "impact", label: "Neural impact", verdict: "Solid overall impact", fraction: 0.48, detail: "A composite cortical proxy that blends pull, intensity, narrative engagement, and ease of processing." },
        { id: "reward", label: "Reward pull", verdict: "Some pull", fraction: 0.51, detail: "There is some approach energy here, but it is not overwhelmingly inviting yet." },
        { id: "emotion", label: "Emotional intensity", verdict: "Moderate intensity", fraction: 0.58, detail: "There is enough cortical energy here to feel alive, but not extreme." },
        { id: "load", label: "Cognitive load", verdict: "Easy to process", fraction: 0.30, detail: "The text is light and quick to absorb without demanding much working memory." },
        { id: "narrative", label: "Narrative engagement", verdict: "Moderate engagement", fraction: 0.42, detail: "The text draws some attention but reads more as information than story." },
      ],
      recommendations_title: "Cortical recommendations",
      recommendations: [
        "To increase pull, try leading with an emotion-anchored word like 'Imagine' or 'Feel' before the directive.",
        "Adding a specific, concrete image (e.g., 'Unlock your potential to build something lasting') could increase Hippocampal engagement and scene-based imagery.",
        "Consider extending the phrase slightly to create a rhythmic cadence that lingers in auditory processing areas.",
      ],
      scores_title: "Technical scores",
      scores: [
        { id: "impact_raw", label: "Neural impact", display_value: "48%", numeric_value: 48, fraction: 0.48 },
        { id: "reward_raw", label: "Reward pull", display_value: "51%", numeric_value: 51, fraction: 0.51 },
        { id: "emotion_raw", label: "Emotional intensity", display_value: "58%", numeric_value: 58, fraction: 0.58 },
        { id: "load_raw", label: "Cognitive load", display_value: "30%", numeric_value: 30, fraction: 0.30 },
        { id: "narrative_raw", label: "Narrative engagement", display_value: "42%", numeric_value: 42, fraction: 0.42 },
      ],
      top_regions_title: "Most active regions",
      top_regions: [
        { id: "r1", label: "anterior temporal semantic cortex", intensity: 0.93, display_value: "93%", fraction: 0.93, hemisphere: "LH", parcel_canonical: "TGd", system_label: "Language areas", role_label: "Meaning", role_description: "helps connect phrases to implied meaning, nuance, and sentence-level interpretation with extra emphasis on literal wording and sentence structure." },
        { id: "r2", label: "inferior frontal cortex", intensity: 0.88, display_value: "88%", fraction: 0.88, hemisphere: "LH", parcel_canonical: "45", system_label: "Language areas", role_label: "Wording", role_description: "helps unpack phrase meaning and deliberate word choice with extra emphasis on literal wording and sentence structure." },
        { id: "r3", label: "superior temporal sulcus", intensity: 0.76, display_value: "76%", fraction: 0.76, hemisphere: "RH", parcel_canonical: "STSdp", system_label: "Language areas", role_label: "Meaning", role_description: "helps connect phrases to implied meaning, nuance, and sentence-level interpretation with extra emphasis on broader gist, tone, or nuance." },
      ],
    },
  },

  // ── UI Suggestion 2 ──
  "The future starts here.": {
    targets: { anterior: 0.58, posterior: 0.42, dorsal: 0.38, ventral: 0.48, lateral: 0.32, medial: 0.50 },
    summary: {
      headline: "A forward-leaning hook with moderate cortical resonance.",
      narrative:
        "The phrase triggers mild anticipation and a sense of invitation. The temporal framing ('future', 'starts') activates planning-related regions. However, the overall pull remains moderate—it reads as a declaration rather than an experience the brain can step into.",
      provider: "mock",
      insights_title: "Neural scorecard",
      insights: [
        { id: "impact", label: "Neural impact", verdict: "Moderate impact", fraction: 0.45, detail: "Activates anticipation circuits but doesn't push deep enough to be memorable on its own." },
        { id: "reward", label: "Reward pull", verdict: "Mild pull", fraction: 0.44, detail: "Some forward-looking dopaminergic activity, but the phrase stays abstract." },
        { id: "emotion", label: "Emotional intensity", verdict: "Moderate intensity", fraction: 0.52, detail: "Enough energy to hold attention, but not enough to create a lasting emotional impression." },
        { id: "load", label: "Cognitive load", verdict: "Very easy to process", fraction: 0.22, detail: "Short, familiar words make it effortless to decode." },
        { id: "narrative", label: "Narrative engagement", verdict: "Low engagement", fraction: 0.35, detail: "The phrase doesn't generate a scene or character the brain can attach to." },
      ],
      recommendations_title: "Cortical recommendations",
      recommendations: [
        "Replace 'here' with a concrete referent (e.g., 'The future starts with your next decision') to engage the Precuneus for scene-building.",
        "Adding a sensory detail could push Emotional Intensity above the 60% threshold where phrases become more memorable.",
      ],
      scores_title: "Technical scores",
      scores: [
        { id: "impact_raw", label: "Neural impact", display_value: "45%", numeric_value: 45, fraction: 0.45 },
        { id: "reward_raw", label: "Reward pull", display_value: "44%", numeric_value: 44, fraction: 0.44 },
        { id: "emotion_raw", label: "Emotional intensity", display_value: "52%", numeric_value: 52, fraction: 0.52 },
        { id: "load_raw", label: "Cognitive load", display_value: "22%", numeric_value: 22, fraction: 0.22 },
        { id: "narrative_raw", label: "Narrative engagement", display_value: "35%", numeric_value: 35, fraction: 0.35 },
      ],
      top_regions_title: "Most active regions",
      top_regions: [
        { id: "r1", label: "dorsolateral prefrontal cortex", intensity: 0.82, display_value: "82%", fraction: 0.82, hemisphere: "LH", parcel_canonical: "9-46d", system_label: "Attention areas", role_label: "Focus", role_description: "helps hold attention and mental control when a line asks the brain to work harder." },
        { id: "r2", label: "inferior frontal cortex", intensity: 0.78, display_value: "78%", fraction: 0.78, hemisphere: "LH", parcel_canonical: "44", system_label: "Language areas", role_label: "Wording", role_description: "helps shape wording, syntax, and how a phrase is put together with extra emphasis on literal wording and sentence structure." },
        { id: "r3", label: "anterior temporal cortex", intensity: 0.72, display_value: "72%", fraction: 0.72, hemisphere: "RH", parcel_canonical: "TGd", system_label: "Language areas", role_label: "Meaning", role_description: "helps connect phrases to implied meaning, nuance, and sentence-level interpretation with extra emphasis on broader gist, tone, or nuance." },
      ],
    },
  },

  // ── UI Suggestion 3 ──
  "Act now before it is too late.": {
    targets: { anterior: 0.50, posterior: 0.35, dorsal: 0.42, ventral: 0.65, lateral: 0.72, medial: 0.45 },
    summary: {
      headline: "High urgency, sharp cortisol edge, strong call to action.",
      narrative:
        "The phrase 'Act now before it is too late' fires up threat-detection and urgency circuits. The Amygdala and Anterior Insula light up significantly, creating a visceral 'do something' impulse. This is effective for short-term action but may cause fatigue or distrust if overused.",
      provider: "mock",
      insights_title: "Neural scorecard",
      insights: [
        { id: "impact", label: "Neural impact", verdict: "Strong impact", fraction: 0.74, detail: "High arousal and urgency drives significant cortical activation." },
        { id: "reward", label: "Reward pull", verdict: "Tension-driven pull", fraction: 0.62, detail: "The pull comes from wanting to avoid loss rather than approach reward—a fundamentally different motivational vector." },
        { id: "emotion", label: "Emotional intensity", verdict: "High intensity", fraction: 0.81, detail: "Strong visceral response. The brain treats this as mildly threatening." },
        { id: "load", label: "Cognitive load", verdict: "Easy to process", fraction: 0.28, detail: "Simple, direct language keeps cognitive overhead low despite the emotional punch." },
        { id: "narrative", label: "Narrative engagement", verdict: "Moderate engagement", fraction: 0.48, detail: "The implied 'before it is too late' creates a micro-narrative of impending loss." },
      ],
      recommendations_title: "Cortical recommendations",
      recommendations: [
        "This is effective for triggering immediate action, but the cortisol edge may cause the audience to distrust the message over time.",
        "Pair with a specific, positive outcome to balance the threat response with reward pull (e.g., 'Act now before it is too late—your future self will thank you').",
        "For audiences already under stress, consider softening to 'The window is closing' which maintains urgency with lower Amygdala activation.",
      ],
      scores_title: "Technical scores",
      scores: [
        { id: "impact_raw", label: "Neural impact", display_value: "74%", numeric_value: 74, fraction: 0.74 },
        { id: "reward_raw", label: "Reward pull", display_value: "62%", numeric_value: 62, fraction: 0.62 },
        { id: "emotion_raw", label: "Emotional intensity", display_value: "81%", numeric_value: 81, fraction: 0.81 },
        { id: "load_raw", label: "Cognitive load", display_value: "28%", numeric_value: 28, fraction: 0.28 },
        { id: "narrative_raw", label: "Narrative engagement", display_value: "48%", numeric_value: 48, fraction: 0.48 },
      ],
      top_regions_title: "Most active regions",
      top_regions: [
        { id: "r1", label: "anterior insula", intensity: 0.91, display_value: "91%", fraction: 0.91, hemisphere: "RH", parcel_canonical: "AAIC", system_label: "Sound and speech areas", role_label: "Speech rhythm", role_description: "helps decode cadence, rhythm, and the spoken feel of the line in a way that leans more on rhythm, cadence, or vocal color." },
        { id: "r2", label: "inferior frontal cortex", intensity: 0.86, display_value: "86%", fraction: 0.86, hemisphere: "LH", parcel_canonical: "44", system_label: "Language areas", role_label: "Wording", role_description: "helps shape wording, syntax, and how a phrase is put together with extra emphasis on literal wording and sentence structure." },
        { id: "r3", label: "superior temporal sulcus", intensity: 0.79, display_value: "79%", fraction: 0.79, hemisphere: "LH", parcel_canonical: "STSdp", system_label: "Language areas", role_label: "Meaning", role_description: "helps connect phrases to implied meaning, nuance, and sentence-level interpretation with extra emphasis on literal wording and sentence structure." },
      ],
    },
  },
};

// ── Fallback generator for arbitrary prompts ─────────────────────────

function generateFallbackSummary(text: string, targets: RegionTargets): AnalysisSummary {
  const impact = Math.round(
    (targets.anterior * 0.25 + targets.ventral * 0.3 + targets.lateral * 0.2 + targets.posterior * 0.15 + targets.medial * 0.1) * 100,
  );
  const reward = Math.round(targets.ventral * 100);
  const emotion = Math.round(((targets.lateral + targets.ventral) / 2) * 100);
  const load = Math.round(targets.dorsal * 100);
  const narrative = Math.round(((targets.posterior + targets.medial) / 2) * 100);

  const impactVerdict =
    impact >= 72 ? "Strong impact" : impact >= 46 ? "Moderate impact" : "Mild impact";
  const rewardVerdict =
    reward >= 72 ? "Strong pull" : reward >= 46 ? "Some pull" : "Mild pull";
  const emotionVerdict =
    emotion >= 72 ? "High intensity" : emotion >= 46 ? "Moderate intensity" : "Low intensity";
  const loadVerdict =
    load >= 72 ? "Heavy cognitive load" : load >= 46 ? "Moderate load" : "Easy to process";
  const narrativeVerdict =
    narrative >= 72 ? "High engagement" : narrative >= 46 ? "Moderate engagement" : "Low engagement";

  const headline =
    impact >= 65
      ? "A strong cortical response with notable emotional activation."
      : impact >= 45
        ? "A measured cortical response with moderate resonance."
        : "A quiet cortical pattern—easy to process but light on impact.";

  const snippet = text.length > 60 ? text.slice(0, 57) + "..." : text;

  return {
    headline,
    narrative: `The phrase '${snippet}' produces a ${impactVerdict.toLowerCase()} across the cortical surface. Emotional intensity sits at ${emotion}%, ${emotion >= 60 ? "suggesting the language carries genuine weight" : "indicating the tone stays fairly neutral"}. Cognitive load is ${load >= 50 ? "elevated, meaning the brain works harder to decode the message" : "low, making the text quick to absorb"}.`,
    provider: "mock",
    insights_title: "Neural scorecard",
    insights: [
      { id: "impact", label: "Neural impact", verdict: impactVerdict, fraction: impact / 100, detail: "A composite cortical proxy that blends pull, intensity, narrative engagement, and ease of processing." },
      { id: "reward", label: "Reward pull", verdict: rewardVerdict, fraction: reward / 100, detail: reward >= 50 ? "Noticeable approach energy—the brain leans toward the message." : "Limited approach energy. The brain doesn't feel strongly pulled in." },
      { id: "emotion", label: "Emotional intensity", verdict: emotionVerdict, fraction: emotion / 100, detail: emotion >= 60 ? "Significant cortical energy that will likely be felt and remembered." : "The emotional tone stays within a moderate band." },
      { id: "load", label: "Cognitive load", verdict: loadVerdict, fraction: load / 100, detail: load >= 50 ? "The language demands noticeable working memory and parsing effort." : "The text is light and quick to absorb." },
      { id: "narrative", label: "Narrative engagement", verdict: narrativeVerdict, fraction: narrative / 100, detail: narrative >= 50 ? "The text generates a sense of story or scene." : "The text reads more as information than narrative." },
    ],
    recommendations_title: "Cortical recommendations",
    recommendations: [
      reward < 50
        ? "To increase reward pull, try adding language that invites the reader toward a desirable outcome."
        : "Reward pull is solid. Consider pairing it with a concrete image to deepen engagement.",
      load >= 65
        ? "Cognitive load is elevated. Try breaking complex clauses into shorter, punchier sentences."
        : "Cognitive load is manageable. You have room to add more descriptive detail if desired.",
      emotion < 50
        ? "Emotional intensity is low. Adding a sensory or personal element could bring the line to life."
        : "The emotional energy is present. Make sure it aligns with the intended tone—high intensity can either attract or repel.",
    ],
    scores_title: "Technical scores",
    scores: [
      { id: "impact_raw", label: "Neural impact", display_value: `${impact}%`, numeric_value: impact, fraction: impact / 100 },
      { id: "reward_raw", label: "Reward pull", display_value: `${reward}%`, numeric_value: reward, fraction: reward / 100 },
      { id: "emotion_raw", label: "Emotional intensity", display_value: `${emotion}%`, numeric_value: emotion, fraction: emotion / 100 },
      { id: "load_raw", label: "Cognitive load", display_value: `${load}%`, numeric_value: load, fraction: load / 100 },
      { id: "narrative_raw", label: "Narrative engagement", display_value: `${narrative}%`, numeric_value: narrative, fraction: narrative / 100 },
    ],
    top_regions_title: "Most active regions",
    top_regions: [
      { id: "r1", label: "inferior frontal cortex", intensity: 0.85, display_value: "85%", fraction: 0.85, hemisphere: "LH", parcel_canonical: "44", system_label: "Language areas", role_label: "Wording", role_description: "helps shape wording, syntax, and how a phrase is put together with extra emphasis on literal wording and sentence structure." },
      { id: "r2", label: "anterior temporal cortex", intensity: 0.78, display_value: "78%", fraction: 0.78, hemisphere: "LH", parcel_canonical: "TGd", system_label: "Language areas", role_label: "Meaning", role_description: "helps connect phrases to implied meaning, nuance, and sentence-level interpretation with extra emphasis on literal wording and sentence structure." },
      { id: "r3", label: "superior temporal sulcus", intensity: 0.71, display_value: "71%", fraction: 0.71, hemisphere: "RH", parcel_canonical: "STSdp", system_label: "Language areas", role_label: "Meaning", role_description: "helps connect phrases to implied meaning, nuance, and sentence-level interpretation with extra emphasis on broader gist, tone, or nuance." },
    ],
  };
}

// ── Public API ────────────────────────────────────────────────────────

export type MockResult = {
  frames: FrameEvent[];
  summary: AnalysisSummary;
};

export function getMockResult(text: string): MockResult {
  const trimmed = text.trim();
  const prebuilt = PREBUILT[trimmed];

  if (prebuilt) {
    return {
      frames: generateMockFrames(prebuilt.targets, hashString(trimmed)),
      summary: prebuilt.summary,
    };
  }

  // Fallback: generate from text heuristics
  const targets = deriveTextTargets(trimmed);
  return {
    frames: generateMockFrames(targets, hashString(trimmed)),
    summary: generateFallbackSummary(trimmed, targets),
  };
}
