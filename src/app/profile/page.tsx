import Link from "next/link";
import { KeyRound, ShieldCheck } from "lucide-react";
import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripChecklistBoard } from "@/lib/services/checklist";
import { AppShell } from "@/components/layout/app-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ProfileSessionPage() {
  const ctx = await getAuthenticatedPageContext();
  const board = await getTripChecklistBoard(ctx.trip.id);
  const mine = ctx.member
    ? board.progress.members.find((m) => m.memberId === ctx.member!.id)
    : null;

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <div className="max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                {ctx.isSuperAdmin ? (
                  <ShieldCheck className="h-5 w-5 text-sky-600" />
                ) : (
                  <KeyRound className="h-5 w-5 text-sky-600" />
                )}
                {ctx.actorName}
              </CardTitle>
              <Badge variant={ctx.isSuperAdmin ? "default" : "secondary"}>
                {ctx.isSuperAdmin ? "Super Admin" : "Member"}
              </Badge>
            </div>
            <CardDescription>
              Passwordless token-authenticated session for {ctx.trip.name}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mine && (
              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span>Your Packing Readiness</span>
                  <span>
                    {mine.packedItems}/{mine.totalItems} ({mine.percentage}%)
                  </span>
                </div>
                <Progress value={mine.percentage} />
              </div>
            )}
            <Button asChild>
              <Link href="/checklist">Go to Trip Checklist</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
