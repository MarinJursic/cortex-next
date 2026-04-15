import {
  BrainGuideSchema,
  EmotionAnalysisSchema,
  FixtureListResponseSchema,
  RecordedRuntimeManifestSchema,
  SessionCreateResponseSchema,
} from "@/lib/schemas";

const REQUEST_TIMEOUT_MS = 15000;
const GUIDE_REQUEST_TIMEOUT_MS = 120000;

const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
const configuredRecordedManifestUrl = process.env.NEXT_PUBLIC_RECORDED_MANIFEST_URL?.trim();
const API_BASE_URL =
  configuredApiBaseUrl && configuredApiBaseUrl.length > 0
    ? configuredApiBaseUrl.replace(/\/$/, "")
    : process.env.NODE_ENV === "development"
      ? "http://127.0.0.1:8000"
      : "";
const RECORDED_MANIFEST_URL =
  configuredRecordedManifestUrl && configuredRecordedManifestUrl.length > 0
    ? configuredRecordedManifestUrl
    : "";

export type AnalysisSessionRequest =
  {
    mode: "replay";
    fixture_id: string;
    events_url?: string | null;
    frame_interval_ms?: number | null;
    modality?: "text" | "audio" | "video" | null;
    duration_seconds?: number | null;
    metadata?: Record<string, string | number | boolean | null>;
  };

export async function createAnalysisSession(request: AnalysisSessionRequest) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is not configured for this environment.");
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const body = {
    mode: "replay",
    fixture_id: request.fixture_id,
    metadata: request.metadata ?? {},
  };

  const response = await fetch(`${API_BASE_URL}/api/v1/sessions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal: controller.signal,
    body: JSON.stringify(body),
  }).finally(() => {
    window.clearTimeout(timeoutId);
  });

  if (!response.ok) {
    let message = "Failed to create analysis session.";
    try {
      const payload = (await response.json()) as { detail?: string };
      message = payload.detail ?? message;
    } catch {
      // Keep the default message when the backend does not return JSON.
    }
    throw new Error(message);
  }

  return SessionCreateResponseSchema.parse(await response.json());
}

export async function fetchBrainGuide() {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is not configured for this environment.");
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), GUIDE_REQUEST_TIMEOUT_MS);

  const response = await fetch(`${API_BASE_URL}/api/v1/brain/guide`, {
    method: "GET",
    cache: "force-cache",
    signal: controller.signal,
  }).finally(() => {
    window.clearTimeout(timeoutId);
  });

  if (!response.ok) {
    let message = "Failed to load the brain guide.";
    try {
      const payload = (await response.json()) as { detail?: string };
      message = payload.detail ?? message;
    } catch {
      // Keep the default message when the backend does not return JSON.
    }
    throw new Error(message);
  }

  return BrainGuideSchema.parse(await response.json());
}

export async function fetchFixtures() {
  if (RECORDED_MANIFEST_URL) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const response = await fetch(RECORDED_MANIFEST_URL, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    }).finally(() => {
      window.clearTimeout(timeoutId);
    });

    if (!response.ok) {
      throw new Error("Failed to load the example library.");
    }

    const manifest = RecordedRuntimeManifestSchema.parse(await response.json());
    return FixtureListResponseSchema.parse({ fixtures: manifest.fixtures });
  }

  if (!API_BASE_URL) {
    throw new Error(
      "Set NEXT_PUBLIC_RECORDED_MANIFEST_URL for static mode or NEXT_PUBLIC_API_BASE_URL for backend mode.",
    );
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const response = await fetch(`${API_BASE_URL}/api/v1/fixtures`, {
    method: "GET",
    cache: "no-store",
    signal: controller.signal,
  }).finally(() => {
    window.clearTimeout(timeoutId);
  });

  if (!response.ok) {
    let message = "Failed to load the example library.";
    try {
      const payload = (await response.json()) as { detail?: string };
      message = payload.detail ?? message;
    } catch {
      // Keep the default message when the backend does not return JSON.
    }
    throw new Error(message);
  }

  return FixtureListResponseSchema.parse(await response.json());
}

export async function fetchEmotionAnalysis(url: string) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    signal: controller.signal,
  }).finally(() => {
    window.clearTimeout(timeoutId);
  });

  if (!response.ok) {
    throw new Error("Failed to load the emotion analysis.");
  }

  return EmotionAnalysisSchema.parse(await response.json());
}

export { API_BASE_URL, RECORDED_MANIFEST_URL };
