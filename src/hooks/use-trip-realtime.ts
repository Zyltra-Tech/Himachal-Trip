"use client";

import { useEffect, useRef, useState } from "react";
import type { TripRealtimeEvent } from "@/lib/realtime";

export type RealtimeStatus = "connected" | "reconnecting" | "offline";

export function useTripRealtime({
  tripId,
  enabled = true,
  fallbackIntervalMs = 15000,
  onSyncNeeded,
  onTripEvent,
  onSessionRevoked,
}: {
  tripId?: string;
  enabled?: boolean;
  fallbackIntervalMs?: number;
  onSyncNeeded: () => void;
  onTripEvent?: (event: TripRealtimeEvent) => void;
  onSessionRevoked?: () => void;
}) {
  const [status, setStatus] = useState<RealtimeStatus>("reconnecting");
  const syncRef = useRef(onSyncNeeded);
  const eventRef = useRef(onTripEvent);
  const revokedRef = useRef(onSessionRevoked);

  useEffect(() => {
    syncRef.current = onSyncNeeded;
  }, [onSyncNeeded]);

  useEffect(() => {
    eventRef.current = onTripEvent;
  }, [onTripEvent]);

  useEffect(() => {
    revokedRef.current = onSessionRevoked;
  }, [onSessionRevoked]);

  useEffect(() => {
    if (!enabled || !tripId) return;

    let disposed = false;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;
    let hadDisconnect = false;
    const seenEventIds = new Set<string>();

    const recordEventId = (id?: string) => {
      if (!id) return true;
      if (seenEventIds.has(id)) return false;
      seenEventIds.add(id);
      if (seenEventIds.size > 250) {
        const oldest = seenEventIds.values().next().value;
        if (oldest) seenEventIds.delete(oldest);
      }
      return true;
    };

    const startFallbackPolling = () => {
      if (fallbackPollTimer) return;
      fallbackPollTimer = setInterval(() => {
        if (!disposed && navigator.onLine && document.visibilityState === "visible") {
          syncRef.current();
        }
      }, fallbackIntervalMs);
    };

    const stopFallbackPolling = () => {
      if (fallbackPollTimer) {
        clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      if (!navigator.onLine) {
        setStatus("offline");
        startFallbackPolling();
        return;
      }

      source?.close();
      setStatus("reconnecting");

      try {
        const es = new EventSource(
          `/api/realtime?tripId=${encodeURIComponent(tripId)}`
        );
        source = es;

        es.addEventListener("connected", () => {
          if (disposed) return;
          attempt = 0;
          setStatus("connected");
          stopFallbackPolling();
          if (hadDisconnect) {
            hadDisconnect = false;
            syncRef.current();
          }
        });

        es.addEventListener("trip-update", (msg: MessageEvent) => {
          if (disposed) return;
          try {
            const parsed = JSON.parse(msg.data) as TripRealtimeEvent;
            if (!recordEventId(parsed.eventId)) {
              return; // Deduplicate identical event
            }
            if (eventRef.current) {
              eventRef.current(parsed);
            } else {
              syncRef.current();
            }
          } catch {
            syncRef.current();
          }
        });

        es.addEventListener("session-revoked", () => {
          if (disposed) return;
          disposed = true;
          es.close();
          stopFallbackPolling();
          setStatus("offline");
          revokedRef.current?.();
        });

        es.onerror = () => {
          if (disposed) return;
          es.close();
          hadDisconnect = true;

          if (!navigator.onLine) {
            setStatus("offline");
          } else {
            setStatus("reconnecting");
          }

          startFallbackPolling();

          const delay = Math.min(1000 * Math.pow(2, attempt), 15000);
          attempt += 1;
          reconnectTimer = setTimeout(() => {
            connect();
          }, delay);
        };
      } catch {
        setStatus("offline");
        startFallbackPolling();
      }
    };

    const handleOnline = () => {
      if (disposed) return;
      hadDisconnect = true;
      attempt = 0;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      connect();
    };

    const handleOffline = () => {
      if (disposed) return;
      hadDisconnect = true;
      source?.close();
      setStatus("offline");
      startFallbackPolling();
    };

    const handleVisibility = () => {
      if (disposed) return;
      if (document.visibilityState === "visible" && navigator.onLine) {
        syncRef.current();
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    connect();

    // Gentle safety sync while connected so sleeping Render instances or missed events never drift
    const safetyTimer = setInterval(() => {
      if (!disposed && navigator.onLine && document.visibilityState === "visible") {
        syncRef.current();
      }
    }, Math.max(fallbackIntervalMs * 2, 30000));

    return () => {
      disposed = true;
      source?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      stopFallbackPolling();
      clearInterval(safetyTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [tripId, enabled, fallbackIntervalMs]);

  return status;
}
