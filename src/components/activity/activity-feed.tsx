"use client";

import React, { useMemo, useState } from "react";
import { History, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface ActivityRow {
  id: string;
  actorName: string;
  action: string;
  description: string;
  categoryName: string | null;
  itemName: string | null;
  createdAt: string;
}

export function ActivityFeed({
  initialActivities,
}: {
  initialActivities: ActivityRow[];
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<"ALL" | "CHECKS" | "ITEMS" | "MEMBERS">(
    "ALL"
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialActivities.filter((row) => {
      if (group === "CHECKS") {
        if (
          !["ITEM_CHECKED", "ITEM_UNCHECKED", "CATEGORY_COMPLETED"].includes(
            row.action
          )
        ) {
          return false;
        }
      } else if (group === "ITEMS") {
        if (
          ![
            "ITEM_CREATED",
            "ITEM_UPDATED",
            "ITEM_DELETED",
            "CATEGORY_CREATED",
            "CATEGORY_UPDATED",
            "CATEGORY_DELETED",
          ].includes(row.action)
        ) {
          return false;
        }
      } else if (group === "MEMBERS") {
        if (
          ![
            "MEMBER_INVITED",
            "MEMBER_JOINED",
            "MEMBER_REMOVED",
            "MEMBER_DEACTIVATED",
            "MEMBER_REACTIVATED",
            "MEMBER_UPDATED",
            "INVITATION_RESENT",
            "INVITATION_REVOKED",
          ].includes(row.action)
        ) {
          return false;
        }
      }

      if (q) {
        return (
          row.description.toLowerCase().includes(q) ||
          row.actorName.toLowerCase().includes(q) ||
          (row.categoryName?.toLowerCase().includes(q) ?? false) ||
          (row.itemName?.toLowerCase().includes(q) ?? false)
        );
      }

      return true;
    });
  }, [group, initialActivities, query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
          <History className="h-7 w-7 text-sky-600 dark:text-sky-400" />
          Activity History
        </h1>
        <p className="text-sm text-[var(--muted-foreground)] mt-1">
          Transparent, privacy-safe log of packing progress, checklist updates,
          and group milestones.
        </p>
      </div>

      <Card className="p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)]" />
            <Input
              placeholder="Search by traveler, product, or category..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ALL", label: "All Events" },
              { id: "CHECKS", label: "Packing Checks" },
              { id: "ITEMS", label: "Categories & Items" },
              { id: "MEMBERS", label: "Members & Invites" },
            ].map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                variant={group === tab.id ? "default" : "outline"}
                onClick={() =>
                  setGroup(tab.id as "ALL" | "CHECKS" | "ITEMS" | "MEMBERS")
                }
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Timeline ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)] py-8 text-center">
              No matching activity events found.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {filtered.map((row) => (
                <div
                  key={row.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{row.description}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px]">
                        {row.actorName}
                      </Badge>
                      {row.categoryName && (
                        <Badge variant="outline" className="text-[10px]">
                          {row.categoryName}
                        </Badge>
                      )}
                      {row.itemName && (
                        <Badge variant="outline" className="text-[10px]">
                          {row.itemName}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <span className="text-xs text-[var(--muted-foreground)] shrink-0">
                    {new Date(row.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
