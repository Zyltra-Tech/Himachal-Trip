import { EventEmitter } from "node:events";
import crypto from "node:crypto";

export interface TripRealtimeEvent {
  eventId: string;
  type:
    | "checklist_toggled"
    | "item_created"
    | "item_updated"
    | "item_deleted"
    | "category_created"
    | "category_updated"
    | "category_deleted"
    | "member_joined"
    | "member_updated"
    | "trip_updated"
    | "expense_created"
    | "expense_deleted"
    | "expense_settled"
    | "expense_reset"
    | "package_updated"
    | "photo_uploaded"
    | "photo_deleted"
    | "drive_updated"
    | "wallet_updated"
    | "wallet_reset";
  tripId: string;
  actorName: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}

export interface MemberRevocationEvent {
  tripId: string;
  memberId: string;
  reason: "revoked" | "regenerated" | "removed";
  timestamp: string;
}

const globalForRealtime = globalThis as unknown as {
  tripEventBus?: EventEmitter;
};

const bus =
  globalForRealtime.tripEventBus ??
  (() => {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    return emitter;
  })();

if (process.env.NODE_ENV !== "production") {
  globalForRealtime.tripEventBus = bus;
}

/**
 * Publishes an authorized trip event AFTER the PostgreSQL transaction has committed.
 * Never include raw access tokens or secrets in event payloads.
 */
export function publishTripEvent(
  event: Omit<TripRealtimeEvent, "eventId"> & { eventId?: string }
): TripRealtimeEvent {
  const fullEvent: TripRealtimeEvent = {
    eventId: event.eventId ?? crypto.randomUUID(),
    ...event,
  };
  bus.emit(`trip:${event.tripId}`, fullEvent);
  return fullEvent;
}

export function subscribeToTripEvents(
  tripId: string,
  handler: (event: TripRealtimeEvent) => void
): () => void {
  const channel = `trip:${tripId}`;
  bus.on(channel, handler);
  return () => {
    bus.off(channel, handler);
  };
}

/**
 * Notifies any open SSE stream belonging to a member whose token was revoked/regenerated
 * so the server can disconnect the revoked session immediately.
 */
export function publishMemberSessionRevoked(event: MemberRevocationEvent): void {
  bus.emit(`member-revoke:${event.memberId}`, event);
}

export function subscribeToMemberRevocation(
  memberId: string,
  handler: (event: MemberRevocationEvent) => void
): () => void {
  const channel = `member-revoke:${memberId}`;
  bus.on(channel, handler);
  return () => {
    bus.off(channel, handler);
  };
}
