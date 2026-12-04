"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import {
  Ban,
  Copy,
  KeyRound,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface MemberItem {
  id: string;
  name: string;
  contactNote?: string | null;
  role: "SUPER_ADMIN" | "MEMBER";
  status: "ACTIVE" | "DEACTIVATED" | "REMOVED";
  hasActiveToken?: boolean;
  tokenIssuedAt?: string | null;
  tokenRevokedAt?: string | null;
  lastAccessedAt?: string | null;
  joinedAt: string;
  removedAt: string | null;
  percentage: number;
  packedItems: number;
  totalItems: number;
}

function buildWhatsAppShareUrl(memberName: string, accessUrl: string, tripName: string) {
  const message = `Hi ${memberName}! 🏔️ You're invited to "${tripName}" (Manali • Sissu • Jispa • Sethan • Kasol).\n\nOpen your private packing checklist link (no password or signup needed):\n${accessUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function MembersManager({
  tripId,
  tripName,
  currentMemberId,
  isSuperAdmin,
  initialMembers,
}: {
  tripId: string;
  tripName: string;
  currentMemberId: string | null;
  isSuperAdmin: boolean;
  initialMembers: MemberItem[];
}) {
  const [members, setMembers] = useState<MemberItem[]>(initialMembers);

  // Add Member Form
  const [displayName, setDisplayName] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [role, setRole] = useState<"MEMBER" | "SUPER_ADMIN">("MEMBER");
  const [creating, setCreating] = useState(false);

  // Latest generated private link banner (shown immediately after create / regenerate)
  const [generatedLink, setGeneratedLink] = useState<{
    memberName: string;
    accessUrl: string;
  } | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<{
    member: MemberItem;
    action: "REMOVE" | "DEACTIVATE" | "REVOKE_LINK";
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reloadMembers = async () => {
    const [mRes, cRes] = await Promise.all([
      fetch(`/api/members?tripId=${encodeURIComponent(tripId)}`),
      fetch(`/api/checklist?tripId=${encodeURIComponent(tripId)}`),
    ]);
    if (mRes.ok && cRes.ok) {
      const mData = await mRes.json();
      const cData = await cRes.json();
      const progressById = new Map<
        string,
        { percentage: number; packedItems: number; totalItems: number }
      >(
        cData.progress.members.map(
          (pm: {
            memberId: string;
            percentage: number;
            packedItems: number;
            totalItems: number;
          }) => [pm.memberId, pm]
        )
      );

      setMembers(
        mData.members.map(
          (
            m: Omit<MemberItem, "percentage" | "packedItems" | "totalItems">
          ) => {
            const stats = progressById.get(m.id);
            return {
              ...m,
              percentage: stats?.percentage ?? 0,
              packedItems: stats?.packedItems ?? 0,
              totalItems: stats?.totalItems ?? cData.progress.totalItems,
            };
          }
        )
      );
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId,
          displayName,
          contactNote,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add member");
      }

      setGeneratedLink({
        memberName: data.member.name,
        accessUrl: data.accessUrl,
      });
      setDisplayName("");
      setContactNote("");
      setRole("MEMBER");
      toast.success(
        `${data.member.name} added! Share their private WhatsApp link below.`
      );
      await reloadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add member");
    } finally {
      setCreating(false);
    }
  };

  const handleRegenerateLink = async (member: MemberItem) => {
    setBusyId(member.id);
    try {
      const res = await fetch(
        `/api/members/${member.id}/regenerate-link?tripId=${encodeURIComponent(
          tripId
        )}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not regenerate link");
      }
      setGeneratedLink({
        memberName: member.name,
        accessUrl: data.accessUrl,
      });
      toast.success(
        `New private link generated for ${member.name}. Previous links are now invalid.`
      );
      await reloadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Regenerate failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeLink = async (member: MemberItem) => {
    setBusyId(member.id);
    try {
      const res = await fetch(
        `/api/members/${member.id}/revoke-link?tripId=${encodeURIComponent(
          tripId
        )}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not revoke link");
      }
      if (generatedLink?.memberName === member.name) {
        setGeneratedLink(null);
      }
      toast.success(`Access link revoked for ${member.name}`);
      await reloadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Revoke failed");
    } finally {
      setBusyId(null);
      setConfirmTarget(null);
    }
  };

  const updateMember = async (
    memberId: string,
    payload: {
      role?: "SUPER_ADMIN" | "MEMBER";
      status?: "ACTIVE" | "DEACTIVATED" | "REMOVED";
    }
  ) => {
    setBusyId(memberId);
    try {
      const res = await fetch(`/api/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tripId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update member");
      }
      toast.success("Member updated");
      await reloadMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
      setConfirmTarget(null);
    }
  };

  const copyLink = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast.success("Private access link copied to clipboard");
  };

  const activeMembers = members.filter((m) => m.status === "ACTIVE");
  const inactiveMembers = members.filter((m) => m.status !== "ACTIVE");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
          <Users className="h-7 w-7 text-sky-600 dark:text-sky-400" />
          {isSuperAdmin ? "Members & Private Access Links" : "Trip Members"}
        </h1>
        <p className="text-sm text-[var(--muted-foreground)] mt-1">
          {isSuperAdmin
            ? "Create trip members, generate unique private links, share via WhatsApp, and revoke or regenerate access anytime."
            : `${activeMembers.length} active travelers preparing for Himachal.`}
        </p>
      </div>

      {/* Super Admin: Add Member & Generate Link */}
      {isSuperAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Add Trip Member &amp; Generate Private Link
            </CardTitle>
            <CardDescription>
              No registration or password required. Only the SHA-256 hash of
              their token is stored in PostgreSQL; copy or share the generated
              link right away.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleCreateMember}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4 space-y-1.5">
                <Label htmlFor="member-name">Traveler Name</Label>
                <Input
                  id="member-name"
                  required
                  placeholder="e.g., Rahul"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-4 space-y-1.5">
                <Label htmlFor="member-note">Phone / Note (optional)</Label>
                <Input
                  id="member-note"
                  placeholder="WhatsApp contact or note"
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="member-role">Role</Label>
                <select
                  id="member-role"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "MEMBER" | "SUPER_ADMIN")
                  }
                  className="flex h-10 w-full rounded-xl border border-[var(--input)] bg-white/80 dark:bg-slate-900/70 px-3 text-sm"
                >
                  <option value="MEMBER">Member</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="w-full" disabled={creating}>
                  <KeyRound className="h-4 w-4" />
                  {creating ? "Creating..." : "Generate"}
                </Button>
              </div>
            </form>

            {generatedLink && (
              <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      Private Access Link for {generatedLink.memberName}
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Only this link authorizes{" "}
                      <strong>{generatedLink.memberName}</strong>&apos;s
                      checklist column. Save or share now — raw tokens are never
                      stored.
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 dark:bg-slate-900/80 border border-[var(--border)] px-3 py-2 text-xs font-mono break-all">
                  {generatedLink.accessUrl}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => copyLink(generatedLink.accessUrl)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Private Link
                  </Button>
                  <Button asChild size="sm">
                    <a
                      href={buildWhatsAppShareUrl(
                        generatedLink.memberName,
                        generatedLink.accessUrl,
                        tripName
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Share via WhatsApp
                    </a>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Active Members */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activeMembers.map((member) => {
          const isMe = member.id === currentMemberId;
          return (
            <Card key={member.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      {member.name}
                      {isMe && <Badge variant="secondary">You</Badge>}
                    </CardTitle>
                    {member.contactNote && (
                      <CardDescription className="text-xs mt-0.5">
                        {member.contactNote}
                      </CardDescription>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isSuperAdmin && (
                      <Badge
                        variant={
                          member.hasActiveToken ? "success" : "destructive"
                        }
                      >
                        {member.hasActiveToken ? "Link Active" : "Link Revoked"}
                      </Badge>
                    )}
                    <Badge
                      variant={
                        member.role === "SUPER_ADMIN" ? "default" : "outline"
                      }
                    >
                      {member.role === "SUPER_ADMIN" ? (
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3" /> Super Admin
                        </span>
                      ) : (
                        "Member"
                      )}
                    </Badge>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                    <span>Packing Progress</span>
                    <span>
                      {member.packedItems}/{member.totalItems} (
                      {member.percentage}%)
                    </span>
                  </div>
                  <Progress value={member.percentage} />
                </div>

                {isSuperAdmin && (
                  <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                    {member.lastAccessedAt && (
                      <p className="text-[11px] text-[var(--muted-foreground)]">
                        Last opened:{" "}
                        {new Date(member.lastAccessedAt).toLocaleString()}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === member.id}
                        onClick={() => handleRegenerateLink(member)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate Link
                      </Button>

                      {member.hasActiveToken && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === member.id}
                          onClick={() =>
                            setConfirmTarget({
                              member,
                              action: "REVOKE_LINK",
                            })
                          }
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Revoke Link
                        </Button>
                      )}

                      {!isMe && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busyId === member.id}
                            onClick={() =>
                              updateMember(member.id, {
                                role:
                                  member.role === "SUPER_ADMIN"
                                    ? "MEMBER"
                                    : "SUPER_ADMIN",
                              })
                            }
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            {member.role === "SUPER_ADMIN"
                              ? "Demote"
                              : "Promote"}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={busyId === member.id}
                            onClick={() =>
                              setConfirmTarget({ member, action: "REMOVE" })
                            }
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Remove
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Removed / Deactivated Members */}
      {isSuperAdmin && inactiveMembers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Deactivated &amp; Removed Members
            </CardTitle>
            <CardDescription>
              Historical checklist records remain safely stored without
              affecting active trip progress.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border)]">
            {inactiveMembers.map((member) => (
              <div
                key={member.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{member.name}</span>
                  <Badge variant="outline">{member.status}</Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === member.id}
                  onClick={() => handleRegenerateLink(member)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reactivate &amp; Issue New Link
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmTarget?.action === "REVOKE_LINK"
                ? "Revoke Private Access Link"
                : "Remove Member"}
            </DialogTitle>
            <DialogDescription>
              {confirmTarget?.action === "REVOKE_LINK"
                ? `Revoking ${confirmTarget?.member.name}'s access link immediately invalidates their current link and active browser session.`
                : `${confirmTarget?.member.name} will be removed from active trip columns and their private link will be revoked immediately.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!confirmTarget || busyId === confirmTarget.member.id}
              onClick={() => {
                if (!confirmTarget) return;
                if (confirmTarget.action === "REVOKE_LINK") {
                  handleRevokeLink(confirmTarget.member);
                } else {
                  updateMember(confirmTarget.member.id, { status: "REMOVED" });
                }
              }}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
