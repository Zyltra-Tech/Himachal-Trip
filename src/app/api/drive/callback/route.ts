import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth-guards";
import { timingSafeSecretCompare, verifySignedPayload } from "@/lib/crypto";
import {
  exchangeCodeForDriveTokens,
  getDriveEncryptionSecret,
  getGoogleOAuthConfig,
  resolveAppBaseUrl,
  saveGoogleDriveConnection,
} from "@/lib/services/google-drive";
import { publishTripEvent } from "@/lib/realtime";
import { DRIVE_OAUTH_STATE_COOKIE } from "@/app/api/drive/connect/route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const baseUrl = resolveAppBaseUrl(request);
  const errorRedirect = (msg: string) => {
    const res = NextResponse.redirect(
      `${baseUrl}/admin?driveError=${encodeURIComponent(msg)}`
    );
    res.cookies.delete(DRIVE_OAUTH_STATE_COOKIE);
    return res;
  };

  try {
    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      return errorRedirect(`Google OAuth cancelled or denied (${oauthError})`);
    }

    const code = request.nextUrl.searchParams.get("code");
    const stateToken = request.nextUrl.searchParams.get("state");
    const cookieNonce = request.cookies.get(DRIVE_OAUTH_STATE_COOKIE)?.value;

    if (!code || !stateToken || !cookieNonce) {
      return errorRedirect("Missing OAuth state or authorization code");
    }

    const verifiedState = verifySignedPayload<{
      tripId: string;
      nonce: string;
      exp: number;
    }>(stateToken, getDriveEncryptionSecret());

    if (
      !verifiedState ||
      !timingSafeSecretCompare(verifiedState.nonce, cookieNonce)
    ) {
      return errorRedirect("Invalid or expired Google OAuth session state");
    }

    const ctx = await requireSuperAdmin(verifiedState.tripId, request);
    const oauth = getGoogleOAuthConfig();
    if (!oauth) {
      return errorRedirect("Google OAuth environment keys are missing");
    }

    const redirectUri = `${baseUrl}/api/drive/callback`;
    const tokens = await exchangeCodeForDriveTokens({
      code,
      clientId: oauth.clientId,
      clientSecret: oauth.clientSecret,
      redirectUri,
    });

    const rootFolder = await saveGoogleDriveConnection({
      ctx,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSeconds: tokens.expiresInSeconds,
      connectedEmail: tokens.email,
    });

    publishTripEvent({
      type: "drive_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { connected: true, rootFolderName: rootFolder.name },
    });

    const res = NextResponse.redirect(`${baseUrl}/admin?driveConnected=1`);
    res.cookies.delete(DRIVE_OAUTH_STATE_COOKIE);
    return res;
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to connect Google Drive";
    return errorRedirect(msg);
  }
}
