import { createAnalysisSession } from "@/lib/api";
import { StreamEventSchema, type StreamEvent } from "@/lib/schemas";

type StreamHandlers = {
  onEvent: (event: StreamEvent) => void;
  onError: (error: Error) => void;
};

export async function openAnalysisStream(text: string, handlers: StreamHandlers) {
  const session = await createAnalysisSession(text);

  return new Promise<() => void>((resolve, reject) => {
    const socket = new WebSocket(session.ws_url);
    let settled = false;

    socket.onopen = () => {
      settled = true;
      resolve(() => {
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(1000, "Client reset the scene.");
        }
      });
    };

    socket.onmessage = (message) => {
      try {
        const raw = typeof message.data === "string" ? JSON.parse(message.data) : message.data;
        handlers.onEvent(StreamEventSchema.parse(raw));
      } catch (error) {
        handlers.onError(error instanceof Error ? error : new Error("Invalid stream payload."));
      }
    };

    socket.onerror = () => {
      const error = new Error("The analysis WebSocket failed to open.");
      if (!settled) {
        reject(error);
      }
      handlers.onError(error);
    };

    socket.onclose = (event) => {
      if (!settled) {
        reject(new Error(event.reason || "The analysis stream closed before it opened."));
      }
    };
  });
}
