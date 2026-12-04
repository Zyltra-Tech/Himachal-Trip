import { NextRequest, NextResponse } from "next/server";
import { adminLoginSchema } from "@/lib/validators";
import { timingSafeSecretCompare } from "@/lib/crypto";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionValue,
  getAdminCookieOptions,
} from "@/lib/session";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const clientIp = getClientIdentifier(request.headers);
    const rate = checkRateLimit(`admin-login:${clientIp}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many administrative sign-in attempts. Please wait." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const configuredKey = process.env.ADMIN_ACCESS_KEY;
    if (!configuredKey || configuredKey.length < 8) {
      return NextResponse.json(
        {
          error:
            "ADMIN_ACCESS_KEY is not configured on the server. Set it in environment variables.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = adminLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Access key required" },
        { status: 400 }
      );
    }

    if (!timingSafeSecretCompare(parsed.data.accessKey, configuredKey)) {
      return NextResponse.json(
        { error: "Invalid administrative access key" },
        { status: 401 }
      );
    }

    const response = NextResponse.json({ authenticated: true, role: "SUPER_ADMIN" });
    const opts = getAdminCookieOptions();
    response.cookies.set(opts.name, createAdminSessionValue(), opts);
    return response;
  } catch (err) {
    console.error("[Admin Login Error]", err);
    return NextResponse.json(
      { error: "Unable to process Super Admin login" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ signedOut: true });
  response.cookies.delete(ADMIN_SESSION_COOKIE);
  return response;
}
