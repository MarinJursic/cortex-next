import { createAnalysisSession, type AnalysisSessionRequest } from "@/lib/api";
import { StreamEventSchema, type StreamEvent } from "@/lib/schemas";

type StreamHandlers = {
  onEvent: (event: StreamEvent) => void;
  onError: (error: Error) => void;
};

const OPEN_TIMEOUT_MS = 15000;
const IDLE_TIMEOUT_MS = 180000;
const STATIC_PREPARING_DELAY_MS = 220;
const STATIC_STARTED_DELAY_MS = 180;
const STATIC_SUMMARY_DELAY_MS = 45;
const STATIC_DONE_DELAY_MS = 20;
const DEFAULT_STATIC_FRAME_INTERVAL_MS = 45;
const MIN_MEDIA_FRAME_INTERVAL_MS = 110;
const MAX_MEDIA_FRAME_INTERVAL_MS = 650;

function normalizeRecordedEvent(event: StreamEvent): StreamEvent {
  if (event.type === "session.accepted") {
    return {
      ...event,
      provider: "recorded",
    };
  }
  if (event.type === "analysis.summary") {
    return {
      ...event,
      provider: "recorded",
    };
  }
  return event;
}

function resolveStaticFrameIntervalMs(
  request: AnalysisSessionRequest,
  events: StreamEvent[],
) {
  const configured = request.frame_interval_ms ?? DEFAULT_STATIC_FRAME_INTERVAL_MS;
  if (request.modality === "text") {
    return configured;
  }

  const frameCount =
    events.find((event) => event.type === "analysis.started")?.total_frames ??
    events.filter((event) => event.type === "analysis.frame").length;
  const durationSeconds = request.duration_seconds;

  if (
    typeof durationSeconds !== "number" ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0 ||
    frameCount <= 1
  ) {
    return Math.max(configured, MIN_MEDIA_FRAME_INTERVAL_MS);
  }

  const mediaPacedInterval = (durationSeconds * 1000) / Math.max(frameCount - 1, 1);
  return Math.max(
    MIN_MEDIA_FRAME_INTERVAL_MS,
    Math.min(MAX_MEDIA_FRAME_INTERVAL_MS, mediaPacedInterval),
  );
}

async function openStaticRecordedReplay(
  request: AnalysisSessionRequest,
  handlers: StreamHandlers,
) {
  if (!request.events_url) {
    throw new Error("The selected example does not include timeline data.");
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), OPEN_TIMEOUT_MS);
  const response = await fetch(request.events_url, {
    method: "GET",
    cache: "no-store",
    signal: controller.signal,
  }).finally(() => {
    window.clearTimeout(timeoutId);
  });

  if (!response.ok) {
    throw new Error("Failed to load the cortical timeline.");
  }

  const rawPayload = await response.text();
  const events = rawPayload
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => normalizeRecordedEvent(StreamEventSchema.parse(JSON.parse(line))));

  const frameIntervalMs = resolveStaticFrameIntervalMs(request, events);

  return new Promise<() => void>((resolve) => {
    const timerIds = new Set<number>();
    let cancelled = false;

    const clearTimers = () => {
      for (const timerId of timerIds) {
        window.clearTimeout(timerId);
      }
      timerIds.clear();
    };

    const schedule = (delayMs: number, callback: () => void) => {
      const timerId = window.setTimeout(() => {
        timerIds.delete(timerId);
        if (!cancelled) {
          callback();
        }
      }, delayMs);
      timerIds.add(timerId);
    };

    let delayMs = 0;
    for (const event of events) {
      schedule(delayMs, () => handlers.onEvent(event));
      switch (event.type) {
        case "session.accepted":
          break;
        case "analysis.preparing_events":
          delayMs += STATIC_PREPARING_DELAY_MS;
          break;
        case "analysis.started":
          delayMs += STATIC_STARTED_DELAY_MS;
          break;
        case "analysis.frame":
          delayMs += frameIntervalMs;
          break;
        case "analysis.summary":
          delayMs += STATIC_SUMMARY_DELAY_MS;
          break;
        case "analysis.done":
        case "analysis.error":
          delayMs += STATIC_DONE_DELAY_MS;
          break;
      }
    }

    resolve(() => {
      cancelled = true;
      clearTimers();
    });
  });
}

export async function openAnalysisStream(
  request: AnalysisSessionRequest,
  handlers: StreamHandlers,
) {
  if (request.events_url) {
    return openStaticRecordedReplay(request, handlers);
  }

  const session = await createAnalysisSession(request);

  return new Promise<() => void>((resolve, reject) => {
    const socket = new WebSocket(session.ws_url);
    let settled = false;
    let closedByClient = false;
    let finished = false;
    let failureSent = false;

    const clearTimers = () => {
      window.clearTimeout(openTimeoutId);
      window.clearTimeout(idleTimeoutId);
    };

    const fail = (error: Error) => {
      if (failureSent) {
        return;
      }
      failureSent = true;
      clearTimers();

      if (!settled) {
        settled = true;
        reject(error);
        return;
      }

      if (!closedByClient && !finished) {
        handlers.onError(error);
      }
    };

    const refreshIdleTimeout = () => {
      window.clearTimeout(idleTimeoutId);
      idleTimeoutId = window.setTimeout(() => {
        fail(new Error("The live inference stream timed out waiting for output."));
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(4001, "Live inference timed out.");
        }
      }, IDLE_TIMEOUT_MS);
    };

    const openTimeoutId = window.setTimeout(() => {
      fail(new Error("The analysis stream did not open in time."));
      if (socket.readyState === WebSocket.CONNECTING) {
        socket.close(4000, "The analysis stream did not open in time.");
      }
    }, OPEN_TIMEOUT_MS);
    let idleTimeoutId = 0;

    socket.onopen = () => {
      settled = true;
      window.clearTimeout(openTimeoutId);
      refreshIdleTimeout();
      resolve(() => {
        closedByClient = true;
        clearTimers();
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(1000, "Client reset the scene.");
        }
      });
    };

    socket.onmessage = (message) => {
      try {
        const raw = typeof message.data === "string" ? JSON.parse(message.data) : message.data;
        const event = StreamEventSchema.parse(raw);
        refreshIdleTimeout();
        if (event.type === "analysis.summary" || event.type === "analysis.done") {
          finished = true;
        }
        handlers.onEvent(event);
      } catch (error) {
        fail(error instanceof Error ? error : new Error("Invalid stream payload."));
      }
    };

    socket.onerror = () => {
      fail(
        new Error(
          settled
            ? "The cortical stream encountered a network error."
            : "The analysis WebSocket failed to open.",
        ),
      );
    };

    socket.onclose = (event) => {
      clearTimers();
      if (closedByClient || finished) {
        return;
      }

      const reason =
        event.reason ||
        (event.code === 1006
          ? "The connection was interrupted before the backend returned a result."
          : "The analysis stream closed unexpectedly.");

      if (!settled) {
        settled = true;
        reject(new Error(reason));
        return;
      }

      fail(new Error(reason));
    };
  });
}
