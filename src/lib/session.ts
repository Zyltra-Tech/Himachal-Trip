import { cookies } from "next/headers";
import { signPayload, verifySignedPayload } from "@/lib/crypto";

export const MEMBER_SESSION_COOKIE = "himachal_member_session";
export const ADMIN_SESSION_COOKIE = "himachal_admin_session";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ADMIN_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface MemberCookiePayload {
  kind: "member";
  memberId: string;
  tripId: string;
  tokenIssuedAtMs: number;
  exp: number;
}

export interface AdminCookiePayload {
  kind: "admin";
  exp: number;
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be configured");
    }
    return "dev-only-fallback-signing-secret-do-not-use-in-prod";
  }
  return secret;
}

function isSecureCookie(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.APP_URL?.startsWith("https://"))
  );
}

export function createMemberSessionValue(input: {
  memberId: string;
  tripId: string;
  tokenIssuedAtMs: number;
}): string {
  const payload: MemberCookiePayload = {
    kind: "member",
    memberId: input.memberId,
    tripId: input.tripId,
    tokenIssuedAtMs: input.tokenIssuedAtMs,
    exp: Date.now() + SESSION_TTL_MS,
  };
  return signPayload(payload, getSigningSecret());
}

export function createAdminSessionValue(): string {
  const payload: AdminCookiePayload = {
    kind: "admin",
    exp: Date.now() + ADMIN_SESSION_TTL_MS,
  };
  return signPayload(payload, getSigningSecret());
}

export function parseMemberSessionValue(
  raw: string | undefined
): MemberCookiePayload | null {
  if (!raw) return null;
  const parsed = verifySignedPayload<MemberCookiePayload>(
    raw,
    getSigningSecret()
  );
  if (!parsed || parsed.kind !== "member" || !parsed.memberId || !parsed.tripId) {
    return null;
  }
  return parsed;
}

export function parseAdminSessionValue(
  raw: string | undefined
): AdminCookiePayload | null {
  if (!raw) return null;
  const parsed = verifySignedPayload<AdminCookiePayload>(
    raw,
    getSigningSecret()
  );
  if (!parsed || parsed.kind !== "admin") {
    return null;
  }
  return parsed;
}

export async function readSessionCookies() {
  const store = await cookies();
  const memberRaw = store.get(MEMBER_SESSION_COOKIE)?.value;
  const adminRaw = store.get(ADMIN_SESSION_COOKIE)?.value;

  return {
    memberSession: parseMemberSessionValue(memberRaw),
    adminSession: parseAdminSessionValue(adminRaw),
  };
}

export function getMemberCookieOptions() {
  return {
    name: MEMBER_SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureCookie(),
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export function getAdminCookieOptions() {
  return {
    name: ADMIN_SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureCookie(),
    path: "/",
    maxAge: Math.floor(ADMIN_SESSION_TTL_MS / 1000),
  };
}
