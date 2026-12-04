import Link from "next/link";
import { MailCheck, MountainSnow } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function NoMembershipState({ userName }: { userName: string }) {
  return (
    <div className="max-w-xl mx-auto py-12">
      <Card className="text-center">
        <CardHeader className="space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300">
            <MailCheck className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl">
            Welcome, {userName}! 🏔️
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
            Your account is active, and you&apos;re ready to join{" "}
            <strong>Welcome to Himachal Trip</strong>. Ask the Trip Super Admin
            to send an invitation link to your email, then open the link to
            unlock your personal packing checklist.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button asChild variant="outline">
              <Link href="/profile">View My Profile</Link>
            </Button>
            <Button asChild>
              <Link href="/">
                <MountainSnow className="h-4 w-4" />
                Explore Himachal Route
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
