import Link from "next/link";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function AccessGuidePage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative z-10">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">Private Link Access</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
            Welcome to Himachal Trip does not use passwords or member accounts.
            Open the unique private invitation link sent to you by the Trip
            Super Admin (for example via WhatsApp) to unlock your personal
            checklist column.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Button asChild>
              <Link href="/admin-login">
                <ShieldCheck className="h-4 w-4" />
                Super Admin Access
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/">Back Home</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
