import { MemberStatus, TripRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AccessContext, AuthorizationError } from "@/lib/auth-guards";
import { generateSecureToken, hashToken } from "@/lib/crypto";
import { ensureMemberCompletionsTx } from "@/lib/services/checklist";

export function buildMemberAccessUrl(rawToken: string, origin?: string): string {
  const baseUrl = (
    origin ||
    process.env.APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return `${baseUrl}/access/${rawToken}`;
}

export async function listTripMembers(tripId: string) {
  return prisma.tripMember.findMany({
    where: { tripId },
    orderBy: [{ status: "asc" }, { role: "asc" }, { joinedAt: "asc" }],
  });
}

export async function createMemberWithAccessLink(
  ctx: AccessContext,
  input: {
    displayName: string;
    contactNote?: string;
    role?: TripRole;
  },
  origin?: string
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can create trip members",
      403
    );
  }

  const trimmedName = input.displayName.trim();
  const duplicate = await prisma.tripMember.findFirst({
    where: {
      tripId: ctx.trip.id,
      displayName: { equals: trimmedName, mode: "insensitive" },
    },
  });

  if (duplicate) {
    throw new AuthorizationError(
      `A member named "${trimmedName}" already exists in this trip`,
      409
    );
  }

  const rawToken = generateSecureToken(32);
  const accessTokenHash = hashToken(rawToken);
  const tokenIssuedAt = new Date();

  const member = await prisma.$transaction(async (tx) => {
    const created = await tx.tripMember.create({
      data: {
        tripId: ctx.trip.id,
        displayName: trimmedName,
        contactNote: input.contactNote?.trim() || null,
        role: input.role ?? "MEMBER",
        status: "ACTIVE",
        accessTokenHash,
        tokenIssuedAt,
      },
    });

    await ensureMemberCompletionsTx(tx, ctx.trip.id, created.id);

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "MEMBER_CREATED",
        description: `${ctx.actorName} added ${created.displayName} to ${ctx.trip.name}`,
      },
    });

    return created;
  });

  return {
    member,
    accessUrl: buildMemberAccessUrl(rawToken, origin),
  };
}

export async function regenerateMemberAccessLink(
  ctx: AccessContext,
  memberId: string,
  origin?: string
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can regenerate member access links",
      403
    );
  }

  const existing = await prisma.tripMember.findUnique({
    where: { id: memberId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Member not found in this trip", 404);
  }

  const rawToken = generateSecureToken(32);
  const accessTokenHash = hashToken(rawToken);
  const tokenIssuedAt = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const member = await tx.tripMember.update({
      where: { id: memberId },
      data: {
        status: "ACTIVE",
        removedAt: null,
        accessTokenHash,
        tokenIssuedAt,
        tokenRevokedAt: null,
      },
    });

    if (existing.status !== "ACTIVE") {
      await ensureMemberCompletionsTx(tx, ctx.trip.id, member.id);
    }

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "ACCESS_LINK_REGENERATED",
        description: `${ctx.actorName} regenerated the private access link for ${member.displayName}`,
      },
    });

    return member;
  });

  return {
    member: updated,
    accessUrl: buildMemberAccessUrl(rawToken, origin),
  };
}

export async function revokeMemberAccessLink(
  ctx: AccessContext,
  memberId: string
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can revoke member access links",
      403
    );
  }

  const existing = await prisma.tripMember.findUnique({
    where: { id: memberId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Member not found in this trip", 404);
  }

  return prisma.$transaction(async (tx) => {
    const member = await tx.tripMember.update({
      where: { id: memberId },
      data: {
        accessTokenHash: null,
        tokenRevokedAt: new Date(),
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "ACCESS_LINK_REVOKED",
        description: `${ctx.actorName} revoked the private access link for ${member.displayName}`,
      },
    });

    return member;
  });
}

export async function updateTripMember(
  ctx: AccessContext,
  targetMemberId: string,
  input: {
    displayName?: string;
    contactNote?: string;
    role?: TripRole;
    status?: MemberStatus;
  }
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError("Only Super Admins can manage members", 403);
  }

  const target = await prisma.tripMember.findUnique({
    where: { id: targetMemberId },
  });

  if (!target || target.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Member not found in this trip", 404);
  }

  if (
    ctx.member?.id === target.id &&
    (input.status === "REMOVED" || input.status === "DEACTIVATED")
  ) {
    throw new AuthorizationError(
      "You cannot remove or deactivate your own active session",
      400
    );
  }

  const nextName = input.displayName?.trim() || target.displayName;
  if (nextName.toLowerCase() !== target.displayName.toLowerCase()) {
    const dup = await prisma.tripMember.findFirst({
      where: {
        tripId: ctx.trip.id,
        displayName: { equals: nextName, mode: "insensitive" },
        NOT: { id: targetMemberId },
      },
    });
    if (dup) {
      throw new AuthorizationError(
        `A member named "${nextName}" already exists`,
        409
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const nextStatus = input.status ?? target.status;
    const nextRole = input.role ?? target.role;
    const shouldRevoke =
      nextStatus === "REMOVED" || nextStatus === "DEACTIVATED";

    const updated = await tx.tripMember.update({
      where: { id: targetMemberId },
      data: {
        displayName: nextName,
        contactNote:
          input.contactNote !== undefined
            ? input.contactNote.trim() || null
            : target.contactNote,
        role: nextRole,
        status: nextStatus,
        removedAt: shouldRevoke ? new Date() : null,
        ...(shouldRevoke
          ? { accessTokenHash: null, tokenRevokedAt: new Date() }
          : {}),
      },
    });

    if (nextStatus === "ACTIVE" && target.status !== "ACTIVE") {
      await ensureMemberCompletionsTx(tx, ctx.trip.id, updated.id);
    }

    let action = "MEMBER_UPDATED";
    let description = `${ctx.actorName} updated ${updated.displayName}`;

    if (nextStatus === "REMOVED") {
      action = "MEMBER_REMOVED";
      description = `${ctx.actorName} removed ${updated.displayName} from the trip`;
    } else if (nextStatus === "DEACTIVATED") {
      action = "MEMBER_DEACTIVATED";
      description = `${ctx.actorName} deactivated ${updated.displayName}`;
    } else if (nextStatus === "ACTIVE" && target.status !== "ACTIVE") {
      action = "MEMBER_REACTIVATED";
      description = `${ctx.actorName} reactivated ${updated.displayName}`;
    }

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action,
        description,
      },
    });

    return updated;
  });
}

export async function inspectMemberAccessToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const member = await prisma.tripMember.findUnique({
    where: { accessTokenHash: tokenHash },
    include: {
      trip: { select: { id: true, name: true, subtitle: true } },
    },
  });

  if (!member || member.tokenRevokedAt !== null || member.status !== "ACTIVE") {
    return { valid: false as const };
  }

  return {
    valid: true as const,
    member: {
      id: member.id,
      displayName: member.displayName,
      role: member.role,
      tripId: member.trip.id,
      tripName: member.trip.name,
      tripSubtitle: member.trip.subtitle,
      tokenIssuedAt: member.tokenIssuedAt ?? new Date(),
    },
  };
}

export async function verifyAndTouchMemberAccessToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const member = await prisma.tripMember.findUnique({
    where: { accessTokenHash: tokenHash },
    include: {
      trip: { select: { id: true, name: true } },
    },
  });

  if (
    !member ||
    member.tokenRevokedAt !== null ||
    member.status !== "ACTIVE" ||
    !member.tokenIssuedAt
  ) {
    throw new AuthorizationError(
      "This private access link is invalid or has been revoked",
      401
    );
  }

  await prisma.tripMember.update({
    where: { id: member.id },
    data: { lastAccessedAt: new Date() },
  });

  return member;
}
