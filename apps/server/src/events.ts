import { EventEmitter } from "node:events";
import type { SessionEvent } from "@amadeus/contracts";

const emitter = new EventEmitter();
emitter.setMaxListeners(100);

export function publishSessionEvent(event: SessionEvent): void {
  emitter.emit(`session:${event.sessionId}`, event);
}

export function subscribeToSession(
  sessionId: string,
  listener: (event: SessionEvent) => void,
): () => void {
  const channel = `session:${sessionId}`;
  emitter.on(channel, listener);
  return () => emitter.off(channel, listener);
}
