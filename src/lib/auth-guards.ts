import { NextRequest, NextResponse } from "next/server";
import { Trip, TripMember } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ensureDefaultTripInitialized } from "@/lib/bootstrap";
import { hashToken } from "@/lib/crypto";
import { readSessionCookies } from "@/lib/session";

export class AuthorizationError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
  }
}

export interface AccessContext {
  trip: Trip;
  isSuperAdmin: boolean;
  member: TripMember | null;
  actorName: string;
  effectiveRole: "SUPER_ADMIN" | "MEMBER";
}

export async function resolveActiveTrip(requestedTripId?: string | null) {
  if (requestedTripId) {
    const trip = await prisma.trip.findUnique({
      where: { id: requestedTripId },
    });
    if (!trip) {
      throw new AuthorizationError("Trip not found", 404);
    }
    return trip;
  }

  const defaultTrip = await prisma.trip.findFirst({
    where: { isDefault: true },
    orderBy: { createdAt: "asc" },
  });

  if (defaultTrip) return defaultTrip;

  const firstTrip = await prisma.trip.findFirst({
    orderBy: { createdAt: "asc" },
  });

  if (!firstTrip) {
    return ensureDefaultTripInitialized(prisma);
  }

  return firstTrip;
}

async function resolveMemberFromRawToken(
  rawToken: string
): Promise<TripMember | null> {
  const trimmed = rawToken.trim();
  if (trimmed.length < 16) return null;
  const tokenHash = hashToken(trimmed);
  const candidate = await prisma.tripMember.findUnique({
    where: { accessTokenHash: tokenHash },
  });

  if (
    !candidate ||
    candidate.status !== "ACTIVE" ||
    candidate.tokenRevokedAt !== null ||
    candidate.tokenIssuedAt === null
  ) {
    return null;
  }

  return candidate;
}

/**
 * Resolves the verified server-side caller from HTTP-only signed cookies or an
 * explicit private access token (Bearer header / SSE token parameter) and
 * re-validates member status & token version against PostgreSQL.
 */
export async function getOptionalAccessContext(
  requestedTripId?: string | null,
  rawAccessToken?: string | null
): Promise<AccessContext | null> {
  let verifiedMember: TripMember | null = null;
  let adminSessionValid = false;

  if (rawAccessToken) {
    verifiedMember = await resolveMemberFromRawToken(rawAccessToken);
    if (!verifiedMember) {
      return null;
    }
  } else {
    const { memberSession, adminSession } = await readSessionCookies();
    adminSessionValid = Boolean(adminSession);

    if (!memberSession && !adminSessionValid) {
      return null;
    }

    if (memberSession) {
      const candidate = await prisma.tripMember.findUnique({
        where: { id: memberSession.memberId },
      });

      const tokenMatches =
        candidate &&
        candidate.tripId === memberSession.tripId &&
        candidate.status === "ACTIVE" &&
        candidate.accessTokenHash !== null &&
        candidate.tokenRevokedAt === null &&
        candidate.tokenIssuedAt !== null &&
        candidate.tokenIssuedAt.getTime() === memberSession.tokenIssuedAtMs;

      if (tokenMatches) {
        verifiedMember = candidate;
      }
    }
  }

  const isSuperAdmin =
    adminSessionValid || verifiedMember?.role === "SUPER_ADMIN";

  if (!isSuperAdmin && !verifiedMember) {
    return null;
  }

  const targetTripId =
    requestedTripId ?? verifiedMember?.tripId ?? undefined;
  const trip = await resolveActiveTrip(targetTripId);

  // Enforce strict cross-trip isolation for member tokens/sessions
  const scopedMember =
    verifiedMember && verifiedMember.tripId === trip.id
      ? verifiedMember
      : null;

  if (!isSuperAdmin && !scopedMember) {
    return null;
  }

  if (requestedTripId && verifiedMember && verifiedMember.tripId !== requestedTripId && !adminSessionValid) {
    return null;
  }

  const actorName = scopedMember ? scopedMember.displayName : "Super Admin";

  return {
    trip,
    isSuperAdmin,
    member: scopedMember,
    actorName,
    effectiveRole: isSuperAdmin ? "SUPER_ADMIN" : "MEMBER",
  };
}

export function extractAccessTokenFromRequest(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim() || null;
  }
  const queryToken = request.nextUrl.searchParams.get("token");
  return queryToken?.trim() || null;
}

export async function requireTripAccess(
  requestedTripId?: string | null,
  request?: NextRequest
): Promise<AccessContext> {
  const rawToken = request ? extractAccessTokenFromRequest(request) : null;
  const ctx = await getOptionalAccessContext(requestedTripId, rawToken);
  if (!ctx) {
    throw new AuthorizationError(
      "Access required: open your private trip link or sign in as Super Admin",
      401
    );
  }
  return ctx;
}

export async function requireSuperAdmin(
  requestedTripId?: string | null,
  request?: NextRequest
): Promise<AccessContext> {
  const ctx = await requireTripAccess(requestedTripId, request);
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError("Super Admin permission required", 403);
  }
  return ctx;
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthorizationError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "An unexpected server error occurred" },
    { status: 500 }
  );
}
