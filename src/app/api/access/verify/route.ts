import { NextRequest, NextResponse } from "next/server";
import { verifyAccessTokenSchema } from "@/lib/validators";
import { verifyAndTouchMemberAccessToken } from "@/lib/services/members";
import {
  createMemberSessionValue,
  getMemberCookieOptions,
} from "@/lib/session";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/auth-guards";

export async function POST(request: NextRequest) {
  try {
    const clientIp = getClientIdentifier(request.headers);
    const rate = checkRateLimit(`access-verify:${clientIp}`, 30, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many access attempts. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let rawToken = "";
    let isFormSubmit = false;

    if (contentType.includes("application/json")) {
      const body = await request.json();
      rawToken = typeof body?.token === "string" ? body.token : "";
    } else {
      const formData = await request.formData();
      rawToken = String(formData.get("token") ?? "");
      isFormSubmit = true;
    }

    const parsed = verifyAccessTokenSchema.safeParse({ token: rawToken });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid private access link" },
        { status: 400 }
      );
    }

    const member = await verifyAndTouchMemberAccessToken(parsed.data.token);
    const cookieValue = createMemberSessionValue({
      memberId: member.id,
      tripId: member.tripId,
      tokenIssuedAtMs: member.tokenIssuedAt!.getTime(),
    });
    const opts = getMemberCookieOptions();

    if (isFormSubmit) {
      const redirectUrl = new URL("/checklist", request.url);
      const response = NextResponse.redirect(redirectUrl, 303);
      response.cookies.set(opts.name, cookieValue, opts);
      return response;
    }

    const response = NextResponse.json({
      verified: true,
      member: {
        id: member.id,
        displayName: member.displayName,
        role: member.role,
        tripId: member.tripId,
        tripName: member.trip.name,
      },
    });
    response.cookies.set(opts.name, cookieValue, opts);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
