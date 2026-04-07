import { createAnalysisSession } from "@/lib/api";
import { StreamEventSchema, type StreamEvent } from "@/lib/schemas";
import { openMockStream } from "@/lib/mock-stream";

type StreamHandlers = {
  onEvent: (event: StreamEvent) => void;
  onError: (error: Error) => void;
};

const OPEN_TIMEOUT_MS = 15000;
const IDLE_TIMEOUT_MS = 180000;

export async function openAnalysisStream(text: string, handlers: StreamHandlers) {
  if (process.env.NEXT_PUBLIC_MOCK_MODE === "true") {
    return openMockStream(text, handlers);
  }

  const session = await createAnalysisSession(text);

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
        fail(new Error("The live inference stream timed out waiting for TRIBE output."));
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
            ? "The live cortical stream encountered a network error."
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
          ? "The connection was interrupted before TRIBE returned a result."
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
