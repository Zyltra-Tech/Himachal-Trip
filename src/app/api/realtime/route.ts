import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requireTripAccess } from "@/lib/auth-guards";
import {
  subscribeToMemberRevocation,
  subscribeToTripEvents,
} from "@/lib/realtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  let tripId: string;
  let memberId: string | null = null;
  let tokenIssuedAtMs: number | null = null;

  try {
    const requestedTripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(requestedTripId, request);
    tripId = ctx.trip.id;
    memberId = ctx.member?.id ?? null;
    tokenIssuedAtMs = ctx.member?.tokenIssuedAt?.getTime() ?? null;
  } catch (err) {
    const status = err instanceof AuthorizationError ? err.status : 401;
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unauthorized",
      }),
      { status, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const send = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
            )
          );
        } catch {
          // Stream already closed
        }
      };

      const closeStream = () => {
        if (closed) return;
        closed = true;
        cleanup?.();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      send("connected", {
        tripId,
        memberId,
        timestamp: new Date().toISOString(),
      });

      const unsubscribeTrip = subscribeToTripEvents(tripId, (event) => {
        send("trip-update", event);
      });

      const unsubscribeRevoke = memberId
        ? subscribeToMemberRevocation(memberId, (rev) => {
            send("session-revoked", {
              reason: rev.reason,
              timestamp: rev.timestamp,
            });
            closeStream();
          })
        : () => {};

      // Keepalive every 15s for Render reverse proxy compatibility & session re-validation
      const heartbeat = setInterval(async () => {
        if (closed) {
          clearInterval(heartbeat);
          return;
        }
        if (memberId && tokenIssuedAtMs !== null) {
          try {
            const current = await prisma.tripMember.findUnique({
              where: { id: memberId },
              select: {
                status: true,
                accessTokenHash: true,
                tokenRevokedAt: true,
                tokenIssuedAt: true,
              },
            });
            const stillValid =
              current &&
              current.status === "ACTIVE" &&
              current.accessTokenHash !== null &&
              current.tokenRevokedAt === null &&
              current.tokenIssuedAt?.getTime() === tokenIssuedAtMs;

            if (!stillValid) {
              send("session-revoked", {
                reason: "revoked",
                timestamp: new Date().toISOString(),
              });
              closeStream();
              return;
            }
          } catch {
            // Transient DB check failure shouldn't crash keepalive
          }
        }

        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15_000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribeTrip();
        unsubscribeRevoke();
      };

      request.signal.addEventListener("abort", () => {
        closeStream();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
