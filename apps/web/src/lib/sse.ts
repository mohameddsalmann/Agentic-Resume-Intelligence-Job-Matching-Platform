"use client";

import { buildAuthHeaders, getApiBase } from "@/lib/api";

export interface SSEEventPayload {
  event: string;
  data: Record<string, unknown>;
}

/** Authenticated fetch-based SSE reader (supports Bearer JWT header unlike EventSource). */
export function subscribeSessionEvents(
  sessionId: string,
  onEvent: (evt: SSEEventPayload) => void,
  onError?: (err: Error) => void
): () => void {
  const controller = new AbortController();

  (async () => {
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch(`${getApiBase()}/api/v1/sessions/${sessionId}/stream`, {
        headers: { ...headers, Accept: "text/event-stream" },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`Stream connection failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const raw = line.slice(5).trim();
            try {
              const parsed = JSON.parse(raw) as Record<string, unknown>;
              onEvent({ event: currentEvent, data: parsed });
            } catch {
              onEvent({ event: currentEvent, data: { raw } });
            }
            currentEvent = "message";
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    }
  })();

  return () => controller.abort();
}
