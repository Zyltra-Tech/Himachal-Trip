import { redirect } from "next/navigation";
import { getOptionalAccessContext } from "@/lib/auth-guards";

export async function getAuthenticatedPageContext() {
  const ctx = await getOptionalAccessContext();
  if (!ctx) {
    redirect("/");
  }
  return ctx;
}
