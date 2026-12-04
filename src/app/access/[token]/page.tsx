import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { inspectMemberAccessToken } from "@/lib/services/members";
import { AccessExchangeCard } from "@/components/access/access-exchange-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function PrivateMemberAccessPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const inspection = await inspectMemberAccessToken(token);

  if (!inspection.valid) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 relative z-10">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 mb-2">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <CardTitle>Private Link Invalid or Revoked</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-[var(--muted-foreground)]">
              This private trip link is invalid, expired, or was revoked by the
              Super Admin. Please ask your Trip Super Admin to share a newly
              generated WhatsApp link.
            </p>
            <Button asChild variant="outline">
              <Link href="/">Back Home</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative z-10">
      <AccessExchangeCard
        token={token}
        memberName={inspection.member.displayName}
        tripName={inspection.member.tripName}
        tripSubtitle={inspection.member.tripSubtitle}
      />
    </div>
  );
}
