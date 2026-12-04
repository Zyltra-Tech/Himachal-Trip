import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, MEMBER_SESSION_COOKIE } from "@/lib/session";

export async function POST() {
  const response = NextResponse.json({ signedOut: true });
  response.cookies.delete(MEMBER_SESSION_COOKIE);
  response.cookies.delete(ADMIN_SESSION_COOKIE);
  return response;
}
