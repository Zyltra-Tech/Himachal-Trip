import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { generateSecureToken, signPayload } from "@/lib/crypto";
import {
  buildGoogleDriveAuthUrl,
  getDriveEncryptionSecret,
  getGoogleOAuthConfig,
  resolveAppBaseUrl,
} from "@/lib/services/google-drive";

export const dynamic = "force-dynamic";

export const DRIVE_OAUTH_STATE_COOKIE = "himachal_drive_oauth_state";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireSuperAdmin(tripId, request);

    const oauth = getGoogleOAuthConfig();
    if (!oauth) {
      const baseUrl = resolveAppBaseUrl(request);
      return NextResponse.redirect(
        `${baseUrl}/admin?driveError=${encodeURIComponent(
          "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing in .env"
        )}`
      );
    }

    const baseUrl = resolveAppBaseUrl(request);
    const redirectUri = `${baseUrl}/api/drive/callback`;
    const nonce = generateSecureToken(16);
    const state = signPayload(
      {
        tripId: ctx.trip.id,
        nonce,
        exp: Date.now() + 10 * 60 * 1000,
      },
      getDriveEncryptionSecret()
    );

    const authUrl = buildGoogleDriveAuthUrl({
      clientId: oauth.clientId,
      redirectUri,
      state,
    });

    const response = NextResponse.redirect(authUrl);
    response.cookies.set(DRIVE_OAUTH_STATE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure:
        process.env.NODE_ENV === "production" ||
        baseUrl.startsWith("https://"),
      path: "/",
      maxAge: 600,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
