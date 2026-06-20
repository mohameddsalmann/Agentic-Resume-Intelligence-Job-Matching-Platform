import crypto from "crypto";
import type { AuditEvent } from "@/lib/schemas/analysis";

export function hashEvent(
  eventId: string,
  timestamp: string,
  action: string,
  changedFields: string[],
  previousHash: string
): string {
  return crypto
    .createHash("sha256")
    .update(
      eventId +
        "|" +
        timestamp +
        "|" +
        action +
        "|" +
        JSON.stringify(changedFields) +
        "|" +
        previousHash
    )
    .digest("hex");
}

export function createAuditEvent(
  action: string,
  changedFields: string[],
  previousHash?: string
): AuditEvent {
  const eventId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const prevHash = previousHash || "0".repeat(64);
  const eventHash = hashEvent(eventId, timestamp, action, changedFields, prevHash);

  return {
    event_id: eventId,
    timestamp,
    action,
    changed_fields: changedFields,
    previous_hash: prevHash,
    event_hash: eventHash,
  };
}

export function verifyChain(events: AuditEvent[]): {
  valid: boolean;
  brokenAtIndex: number | null;
  expectedHash: string | null;
  actualHash: string | null;
} {
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const expectedPreviousHash = i === 0 ? "0".repeat(64) : events[i - 1].event_hash;
    if (event.previous_hash !== expectedPreviousHash) {
      return {
        valid: false,
        brokenAtIndex: i,
        expectedHash: expectedPreviousHash,
        actualHash: event.previous_hash,
      };
    }
    const expectedHash = hashEvent(
      event.event_id,
      event.timestamp,
      event.action,
      event.changed_fields,
      event.previous_hash
    );
    if (event.event_hash !== expectedHash) {
      return {
        valid: false,
        brokenAtIndex: i,
        expectedHash,
        actualHash: event.event_hash,
      };
    }
  }
  return { valid: true, brokenAtIndex: null, expectedHash: null, actualHash: null };
}
