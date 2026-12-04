import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  requireSuperAdmin,
  requireTripAccess,
} from "@/lib/auth-guards";
import { createMemberSchema } from "@/lib/validators";
import {
  createMemberWithAccessLink,
  listTripMembers,
} from "@/lib/services/members";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishTripEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId);

    const allMembers = await listTripMembers(ctx.trip.id);
    const visibleMembers = ctx.isSuperAdmin
      ? allMembers
      : allMembers.filter((m) => m.status === "ACTIVE");

    return NextResponse.json({
      members: visibleMembers.map((m) => ({
        id: m.id,
        name: m.displayName,
        contactNote: ctx.isSuperAdmin ? m.contactNote : undefined,
        role: m.role,
        status: m.status,
        hasActiveToken: ctx.isSuperAdmin
          ? Boolean(m.accessTokenHash && !m.tokenRevokedAt)
          : undefined,
        tokenIssuedAt: ctx.isSuperAdmin ? m.tokenIssuedAt : undefined,
        tokenRevokedAt: ctx.isSuperAdmin ? m.tokenRevokedAt : undefined,
        lastAccessedAt: ctx.isSuperAdmin ? m.lastAccessedAt : undefined,
        joinedAt: m.joinedAt,
        removedAt: m.removedAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member data" },
        { status: 400 }
      );
    }

    const ctx = await requireSuperAdmin(parsed.data.tripId);
    const rate = checkRateLimit(
      `create-member:${ctx.trip.id}`,
      40,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many member creation requests. Please wait." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const origin = process.env.APP_URL || request.nextUrl.origin;
    const result = await createMemberWithAccessLink(
      ctx,
      {
        displayName: parsed.data.displayName,
        contactNote: parsed.data.contactNote,
        role: parsed.data.role,
      },
      origin
    );

    publishTripEvent({
      type: "member_joined",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { memberId: result.member.id },
    });

    return NextResponse.json(
      {
        member: {
          id: result.member.id,
          name: result.member.displayName,
          contactNote: result.member.contactNote,
          role: result.member.role,
          status: result.member.status,
          hasActiveToken: true,
          tokenIssuedAt: result.member.tokenIssuedAt,
        },
        accessUrl: result.accessUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
