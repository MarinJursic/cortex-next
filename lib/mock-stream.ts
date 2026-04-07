/**
 * Simulates the WebSocket event stream for mock mode.
 *
 * Produces the exact same sequence of StreamEvent objects as the real
 * backend, delivered with realistic timing, so the Zustand store and
 * all UI animations behave identically.
 */

import type { StreamEvent } from "@/lib/schemas";
import { getMockResult } from "@/lib/mock-data";

type StreamHandlers = {
  onEvent: (event: StreamEvent) => void;
  onError: (error: Error) => void;
};

const FRAME_INTERVAL_MS = 45;

export function openMockStream(
  text: string,
  handlers: StreamHandlers,
): Promise<() => void> {
  let cancelled = false;
  const timers: ReturnType<typeof setTimeout>[] = [];

  const schedule = (fn: () => void, delay: number) => {
    const id = setTimeout(() => {
      if (!cancelled) fn();
    }, delay);
    timers.push(id);
  };

  const cleanup = () => {
    cancelled = true;
    for (const id of timers) clearTimeout(id);
    timers.length = 0;
  };

  // Generate mock result synchronously
  let result;
  try {
    result = getMockResult(text);
  } catch (error) {
    handlers.onError(
      error instanceof Error ? error : new Error("Mock data generation failed."),
    );
    return Promise.resolve(cleanup);
  }

  const sessionId = `mock-${Date.now()}`;
  let cursor = 0;

  // 1. session.accepted (50ms)
  schedule(() => {
    handlers.onEvent({
      type: "session.accepted",
      session_id: sessionId,
      provider: "mock",
    });
  }, (cursor += 50));

  // 2. analysis.preparing_events (800ms after accepted)
  schedule(() => {
    handlers.onEvent({
      type: "analysis.preparing_events",
      session_id: sessionId,
      message: "Preparing timed stimulus events from the submitted phrase.",
    });
  }, (cursor += 800));

  // 3. analysis.started (1200ms after preparing)
  schedule(() => {
    handlers.onEvent({
      type: "analysis.started",
      session_id: sessionId,
      total_frames: result.frames.length,
      message: "Streaming cortical activity frames.",
    });
  }, (cursor += 1200));

  // 4. analysis.frame × N (45ms intervals)
  for (const frame of result.frames) {
    const delay = (cursor += FRAME_INTERVAL_MS);
    schedule(() => {
      handlers.onEvent({
        ...frame,
        session_id: sessionId,
      });
    }, delay);
  }

  // 5. analysis.summary (200ms after last frame)
  schedule(() => {
    handlers.onEvent({
      type: "analysis.summary",
      session_id: sessionId,
      ...result.summary,
    });
  }, (cursor += 200));

  // 6. analysis.done (100ms after summary)
  schedule(() => {
    handlers.onEvent({
      type: "analysis.done",
      session_id: sessionId,
    });
  }, (cursor += 100));

  return Promise.resolve(cleanup);
}
