"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Filter,
  FolderPlus,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useTripRealtime,
  type RealtimeStatus,
} from "@/hooks/use-trip-realtime";
import {
  computeTripProgress,
  type TripProgressSummary,
} from "@/lib/progress";
import type { TripRealtimeEvent } from "@/lib/realtime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface BoardMember {
  id: string;
  name: string;
  role: "SUPER_ADMIN" | "MEMBER";
  status: string;
}

export interface BoardItem {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  quantity: string | null;
  isEssential: boolean;
  sortOrder: number;
}

export interface BoardCategory {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  sortOrder: number;
  items: BoardItem[];
}

export interface ChecklistBoardPayload {
  trip: {
    id: string;
    name: string;
    subtitle: string | null;
    allowMemberCategoryCreate: boolean;
    allowMemberItemCreate: boolean;
    allowMemberItemEdit: boolean;
    allowMemberItemDelete: boolean;
  };
  isSuperAdmin: boolean;
  currentMember: {
    id: string;
    name: string;
    role: "SUPER_ADMIN" | "MEMBER";
  } | null;
  members: BoardMember[];
  categories: BoardCategory[];
  completionMatrix: Record<string, boolean>;
  progress: TripProgressSummary;
}

function recomputeBoardProgress(
  members: BoardMember[],
  categories: BoardCategory[],
  completionMatrix: Record<string, boolean>
): TripProgressSummary {
  const completions = Object.entries(completionMatrix).map(([key, isCompleted]) => {
    const [itemId, memberId] = key.split(":");
    return { itemId, memberId, isCompleted };
  });

  return computeTripProgress(
    members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      status: (m.status as "ACTIVE" | "DEACTIVATED" | "REMOVED") || "ACTIVE",
    })),
    categories.map((c) => ({
      id: c.id,
      name: c.name,
      items: c.items.map((i) => ({
        id: i.id,
        categoryId: i.categoryId,
        name: i.name,
      })),
    })),
    completions
  );
}

const STATUS_META: Record<
  RealtimeStatus,
  { label: string; variant: "success" | "warning" | "destructive" }
> = {
  connected: { label: "Connected", variant: "success" },
  reconnecting: { label: "Reconnecting...", variant: "warning" },
  offline: { label: "Offline", variant: "destructive" },
};

export function ChecklistWorkspace({
  initialBoard,
  initialCategoryFilter = "all",
}: {
  initialBoard: ChecklistBoardPayload;
  initialCategoryFilter?: string;
}) {
  const router = useRouter();
  const [board, setBoard] = useState<ChecklistBoardPayload>(initialBoard);
  const [latestUpdateNote, setLatestUpdateNote] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryFilter
  );
  const [onlyMyUnpacked, setOnlyMyUnpacked] = useState(false);
  const [onlyEssentials, setOnlyEssentials] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<
    Record<string, boolean>
  >({});
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const [syncing, setSyncing] = useState(false);

  const [categoryDialog, setCategoryDialog] = useState<{
    open: boolean;
    mode: "create" | "edit";
    category?: BoardCategory;
  }>({ open: false, mode: "create" });
  const [catName, setCatName] = useState("");
  const [catDescription, setCatDescription] = useState("");

  const [itemDialog, setItemDialog] = useState<{
    open: boolean;
    mode: "create" | "edit";
    categoryId: string;
    item?: BoardItem;
  }>({ open: false, mode: "create", categoryId: "" });
  const [itemName, setItemName] = useState("");
  const [itemQuantity, setItemQuantity] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemEssential, setItemEssential] = useState(false);
  const [itemCategoryId, setItemCategoryId] = useState("");

  const [deleteConfirm, setDeleteConfirm] = useState<{
    open: boolean;
    kind: "category" | "item";
    id: string;
    label: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSuperAdmin = board.isSuperAdmin;
  const currentMemberId = board.currentMember?.id ?? null;

  const canCreateCategory =
    isSuperAdmin || board.trip.allowMemberCategoryCreate;
  const canEditCategory = isSuperAdmin;
  const canDeleteCategory = isSuperAdmin;
  const canCreateItem = isSuperAdmin || board.trip.allowMemberItemCreate;
  const canEditItem = isSuperAdmin || board.trip.allowMemberItemEdit;
  const canDeleteItem = isSuperAdmin || board.trip.allowMemberItemDelete;

  const handleSessionRevoked = useCallback(() => {
    toast.error("Your private access link was revoked or regenerated.");
    router.replace("/");
    router.refresh();
  }, [router]);

  const refreshBoard = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch(
        `/api/checklist?tripId=${encodeURIComponent(board.trip.id)}`
      );
      if (res.status === 401) {
        handleSessionRevoked();
        return;
      }
      if (res.ok) {
        const next: ChecklistBoardPayload = await res.json();
        setBoard(next);
      }
    } catch {
      // Silent fallback; next cycle retries
    } finally {
      setSyncing(false);
    }
  }, [board.trip.id, handleSessionRevoked]);

  const handleTripEvent = useCallback(
    (event: TripRealtimeEvent) => {
      if (event.type === "checklist_toggled" && event.payload) {
        const itemId = String(event.payload.itemId || "");
        const memberId = String(event.payload.memberId || "");
        const isCompleted = Boolean(event.payload.isCompleted);
        const itemNameFromEvent = String(event.payload.itemName || "an item");

        if (itemId && memberId) {
          setBoard((prev) => {
            const nextMatrix = {
              ...prev.completionMatrix,
              [`${itemId}:${memberId}`]: isCompleted,
            };
            return {
              ...prev,
              completionMatrix: nextMatrix,
              progress: recomputeBoardProgress(
                prev.members,
                prev.categories,
                nextMatrix
              ),
            };
          });

          const note = `${event.actorName} ${
            isCompleted ? "checked" : "unchecked"
          } ${itemNameFromEvent}`;
          setLatestUpdateNote(note);

          if (memberId !== currentMemberId) {
            toast.info(note);
          }
          return;
        }
      }

      if (event.actorName) {
        setLatestUpdateNote(`${event.actorName} updated the trip checklist`);
      }
      refreshBoard();
    },
    [currentMemberId, refreshBoard]
  );

  const realtimeStatus = useTripRealtime({
    tripId: board.trip.id,
    onSyncNeeded: refreshBoard,
    onTripEvent: handleTripEvent,
    onSessionRevoked: handleSessionRevoked,
  });

  const handleToggle = async (item: BoardItem, targetMemberId: string) => {
    if (!currentMemberId || targetMemberId !== currentMemberId) {
      toast.error("Your link only authorizes updates to your own column.");
      return;
    }

    const key = `${item.id}:${targetMemberId}`;
    if (pendingKeys[key]) return;

    const prevValue = Boolean(board.completionMatrix[key]);
    const nextValue = !prevValue;

    setPendingKeys((p) => ({ ...p, [key]: true }));
    setBoard((prev) => {
      const nextMatrix = {
        ...prev.completionMatrix,
        [key]: nextValue,
      };
      return {
        ...prev,
        completionMatrix: nextMatrix,
        progress: recomputeBoardProgress(
          prev.members,
          prev.categories,
          nextMatrix
        ),
      };
    });

    try {
      // Server derives memberId strictly from verified HttpOnly cookie
      const res = await fetch("/api/checklist/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: board.trip.id,
          itemId: item.id,
          isCompleted: nextValue,
        }),
      });

      if (res.status === 401) {
        handleSessionRevoked();
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update checklist item");
      }

      setLatestUpdateNote(
        `${board.currentMember?.name ?? "You"} ${
          nextValue ? "checked" : "unchecked"
        } ${item.name}`
      );
    } catch (err) {
      setBoard((prev) => {
        const rollbackMatrix = {
          ...prev.completionMatrix,
          [key]: prevValue,
        };
        return {
          ...prev,
          completionMatrix: rollbackMatrix,
          progress: recomputeBoardProgress(
            prev.members,
            prev.categories,
            rollbackMatrix
          ),
        };
      });
      toast.error(
        err instanceof Error ? err.message : "Could not save checklist change"
      );
    } finally {
      setPendingKeys((p) => {
        const copy = { ...p };
        delete copy[key];
        return copy;
      });
    }
  };

  const openCreateCategory = () => {
    setCatName("");
    setCatDescription("");
    setCategoryDialog({ open: true, mode: "create" });
  };

  const openEditCategory = (cat: BoardCategory) => {
    setCatName(cat.name);
    setCatDescription(cat.description || "");
    setCategoryDialog({ open: true, mode: "edit", category: cat });
  };

  const submitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const isEdit =
        categoryDialog.mode === "edit" && categoryDialog.category;
      const url = isEdit
        ? `/api/categories/${categoryDialog.category!.id}`
        : "/api/categories";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: board.trip.id,
          name: catName,
          description: catDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save category");
      }

      toast.success(isEdit ? "Category updated" : "Category created");
      setCategoryDialog({ open: false, mode: "create" });
      await refreshBoard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Category error");
    } finally {
      setSubmitting(false);
    }
  };

  const openCreateItem = (categoryId: string) => {
    setItemName("");
    setItemQuantity("");
    setItemDescription("");
    setItemEssential(false);
    setItemCategoryId(categoryId || board.categories[0]?.id || "");
    setItemDialog({ open: true, mode: "create", categoryId });
  };

  const openEditItem = (item: BoardItem) => {
    setItemName(item.name);
    setItemQuantity(item.quantity || "");
    setItemDescription(item.description || "");
    setItemEssential(item.isEssential);
    setItemCategoryId(item.categoryId);
    setItemDialog({
      open: true,
      mode: "edit",
      categoryId: item.categoryId,
      item,
    });
  };

  const submitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const isEdit = itemDialog.mode === "edit" && itemDialog.item;
      const url = isEdit ? `/api/items/${itemDialog.item!.id}` : "/api/items";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: board.trip.id,
          categoryId: itemCategoryId,
          name: itemName,
          quantity: itemQuantity,
          description: itemDescription,
          isEssential: itemEssential,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save product");
      }

      toast.success(
        isEdit
          ? "Product updated"
          : "Product added for all active trip members"
      );
      setItemDialog({ open: false, mode: "create", categoryId: "" });
      await refreshBoard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Product save error");
    } finally {
      setSubmitting(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteConfirm) return;
    setSubmitting(true);
    try {
      const url =
        deleteConfirm.kind === "category"
          ? `/api/categories/${deleteConfirm.id}?tripId=${encodeURIComponent(
              board.trip.id
            )}`
          : `/api/items/${deleteConfirm.id}?tripId=${encodeURIComponent(
              board.trip.id
            )}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Delete failed");
      }
      toast.success(
        deleteConfirm.kind === "category"
          ? "Category deleted"
          : "Product removed"
      );
      setDeleteConfirm(null);
      await refreshBoard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return board.categories
      .filter(
        (cat) =>
          selectedCategoryId === "all" || cat.id === selectedCategoryId
      )
      .map((cat) => {
        const items = cat.items.filter((item) => {
          if (onlyEssentials && !item.isEssential) return false;
          if (
            onlyMyUnpacked &&
            currentMemberId &&
            board.completionMatrix[`${item.id}:${currentMemberId}`]
          ) {
            return false;
          }
          if (q) {
            const matchName = item.name.toLowerCase().includes(q);
            const matchCat = cat.name.toLowerCase().includes(q);
            const matchDesc = item.description?.toLowerCase().includes(q);
            return Boolean(matchName || matchCat || matchDesc);
          }
          return true;
        });
        return { ...cat, items };
      })
      .filter((cat) =>
        q || (onlyMyUnpacked && currentMemberId) || onlyEssentials
          ? cat.items.length > 0
          : true
      );
  }, [
    board.categories,
    board.completionMatrix,
    currentMemberId,
    onlyEssentials,
    onlyMyUnpacked,
    search,
    selectedCategoryId,
  ]);

  const toggleCollapseAll = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    for (const c of board.categories) {
      next[c.id] = collapsed;
    }
    setCollapsedCategories(next);
  };

  const mySummary = currentMemberId
    ? board.progress.members.find((m) => m.memberId === currentMemberId)
    : null;

  const statusMeta = STATUS_META[realtimeStatus];

  return (
    <div className="space-y-6">
      {/* Header & Progress Overview */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge variant={statusMeta.variant} data-testid="realtime-status">
                {realtimeStatus === "offline" ? (
                  <WifiOff className="h-3 w-3" />
                ) : (
                  <Wifi
                    className={cn(
                      "h-3 w-3",
                      realtimeStatus === "reconnecting" && "animate-pulse"
                    )}
                  />
                )}
                {statusMeta.label}
              </Badge>
              <Badge variant="outline">
                {board.progress.totalActiveMembers} Active Members
              </Badge>
              {latestUpdateNote && (
                <Badge variant="secondary" className="text-[11px]">
                  Live: {latestUpdateNote}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Collaborative Packing Checklist
            </h1>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              {board.currentMember
                ? `Check off your own column (${board.currentMember.name}). Teammates' columns are read-only and update live.`
                : "Super Admin view: manage categories/products and monitor everyone's live packing progress."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshBoard}
              disabled={syncing}
            >
              <RefreshCw
                className={cn("h-4 w-4", syncing && "animate-spin")}
              />
              Sync
            </Button>
            {canCreateCategory && (
              <Button variant="outline" size="sm" onClick={openCreateCategory}>
                <FolderPlus className="h-4 w-4" />
                New Category
              </Button>
            )}
            {canCreateItem && board.categories.length > 0 && (
              <Button
                size="sm"
                onClick={() =>
                  openCreateItem(
                    selectedCategoryId !== "all"
                      ? selectedCategoryId
                      : board.categories[0].id
                  )
                }
              >
                <Plus className="h-4 w-4" />
                Add Product
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-white/75 dark:bg-slate-900/75 p-4 border border-[var(--border)]">
            <div className="flex items-center justify-between text-sm font-semibold mb-2">
              <span>Overall Trip Packing</span>
              <span className="text-sky-700 dark:text-sky-300">
                {board.progress.overallPercentage}% completed
              </span>
            </div>
            <Progress value={board.progress.overallPercentage} />
          </div>

          {board.currentMember && mySummary ? (
            <div className="rounded-xl bg-sky-50/90 dark:bg-sky-950/40 p-4 border border-sky-200/70 dark:border-sky-800/50">
              <div className="flex items-center justify-between text-sm font-semibold mb-2">
                <span>Your Packing ({board.currentMember.name})</span>
                <span className="text-sky-700 dark:text-sky-300">
                  {mySummary.packedItems}/{mySummary.totalItems} (
                  {mySummary.percentage}%)
                </span>
              </div>
              <Progress value={mySummary.percentage} />
            </div>
          ) : (
            <div className="rounded-xl bg-sky-50/90 dark:bg-sky-950/40 p-4 border border-sky-200/70 dark:border-sky-800/50">
              <p className="text-sm font-semibold">Admin Observer Mode</p>
              <p className="text-xs text-[var(--muted-foreground)] mt-1">
                All member checkboxes remain strictly controlled by each
                traveler&apos;s own private access link.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {board.progress.members.map((m) => (
            <div
              key={m.memberId}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-xs font-medium flex items-center gap-2",
                m.memberId === currentMemberId
                  ? "border-sky-400 bg-sky-100/80 dark:bg-sky-900/50 text-sky-950 dark:text-sky-100"
                  : "border-[var(--border)] bg-white/60 dark:bg-slate-900/50"
              )}
            >
              <span className="font-semibold">{m.name}</span>
              <span className="text-[var(--muted-foreground)]">
                {m.percentage}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Search & Filters */}
      <Card className="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)]" />
              <Input
                placeholder="Search products or categories..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[var(--muted-foreground)] shrink-0" />
              <select
                aria-label="Filter by category"
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="h-10 rounded-xl border border-[var(--input)] bg-white/80 dark:bg-slate-900/70 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <option value="all">
                  All Categories ({board.categories.length})
                </option>
                {board.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.items.length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {currentMemberId && (
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <Switch
                  checked={onlyMyUnpacked}
                  onCheckedChange={setOnlyMyUnpacked}
                />
                <span>Unpacked by me</span>
              </label>
            )}
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Switch
                checked={onlyEssentials}
                onCheckedChange={setOnlyEssentials}
              />
              <span>Essentials only</span>
            </label>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleCollapseAll(false)}
              >
                Expand All
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleCollapseAll(true)}
              >
                Collapse All
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Categories List */}
      {filteredCategories.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Sparkles className="h-8 w-8 text-sky-500 mx-auto" />
          <h3 className="text-lg font-bold">No matching checklist items</h3>
          <p className="text-sm text-[var(--muted-foreground)]">
            {board.categories.length === 0
              ? "Create your first category to start preparing for Himachal."
              : "Try clearing your search or filters to view all items."}
          </p>
        </Card>
      ) : (
        <div className="space-y-5">
          {filteredCategories.map((category) => {
            const catProgress = board.progress.categories.find(
              (c) => c.categoryId === category.id
            );
            const isCollapsed = Boolean(collapsedCategories[category.id]);

            return (
              <Card key={category.id} className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[var(--border)] bg-sky-50/60 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedCategories((prev) => ({
                        ...prev,
                        [category.id]: !isCollapsed,
                      }))
                    }
                    className="flex items-start gap-2.5 text-left cursor-pointer group"
                  >
                    <span className="mt-0.5 rounded-lg p-1 bg-white/80 dark:bg-slate-800 border border-[var(--border)]">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold tracking-tight group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors">
                          {category.name}
                        </h2>
                        <Badge variant="secondary">
                          {catProgress?.percentage ?? 0}% completed
                        </Badge>
                      </div>
                      {category.description && (
                        <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                          {category.description}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-32 hidden sm:block">
                      <Progress value={catProgress?.percentage ?? 0} />
                    </div>
                    {canCreateItem && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openCreateItem(category.id)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Product
                      </Button>
                    )}
                    {canEditCategory && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${category.name}`}
                        onClick={() => openEditCategory(category)}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                    )}
                    {canDeleteCategory && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${category.name}`}
                        onClick={() =>
                          setDeleteConfirm({
                            open: true,
                            kind: "category",
                            id: category.id,
                            label: category.name,
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>

                {!isCollapsed && (
                  <>
                    {category.items.length === 0 ? (
                      <div className="p-6 text-center text-sm text-[var(--muted-foreground)]">
                        No products in this category yet.
                      </div>
                    ) : (
                      <>
                        {/* Desktop Matrix Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-sm border-collapse">
                            <thead>
                              <tr className="border-b border-[var(--border)] bg-white/50 dark:bg-slate-950/30">
                                <th className="py-3 px-5 text-left font-semibold min-w-[260px]">
                                  Product
                                </th>
                                {board.members.map((member) => {
                                  const isMe = member.id === currentMemberId;
                                  return (
                                    <th
                                      key={member.id}
                                      className={cn(
                                        "py-3 px-3 text-center font-semibold min-w-[100px]",
                                        isMe &&
                                          "bg-sky-100/75 dark:bg-sky-900/40 text-sky-900 dark:text-sky-100"
                                      )}
                                    >
                                      <div className="flex flex-col items-center gap-0.5">
                                        <span className="truncate max-w-[110px]">
                                          {member.name}
                                        </span>
                                        <span className="text-[10px] font-medium text-[var(--muted-foreground)]">
                                          {isMe ? "You" : "Read-only"}
                                        </span>
                                      </div>
                                    </th>
                                  );
                                })}
                                {(canEditItem || canDeleteItem) && (
                                  <th className="py-3 px-4 text-right font-semibold w-24">
                                    Actions
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)]">
                              {category.items.map((item) => {
                                const itemStats =
                                  board.progress.items[item.id];
                                const packed = itemStats?.packedCount ?? 0;
                                const total =
                                  itemStats?.totalMembers ??
                                  board.members.length;

                                return (
                                  <tr
                                    key={item.id}
                                    className="hover:bg-sky-50/40 dark:hover:bg-slate-800/30 transition-colors"
                                  >
                                    <td className="py-3.5 px-5">
                                      <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="font-semibold">
                                            {item.name}
                                          </span>
                                          {item.isEssential && (
                                            <Badge
                                              variant="warning"
                                              className="text-[10px] py-0"
                                            >
                                              Essential
                                            </Badge>
                                          )}
                                        </div>
                                        {(item.quantity || item.description) && (
                                          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                                            {[item.quantity, item.description]
                                              .filter(Boolean)
                                              .join(" • ")}
                                          </p>
                                        )}
                                        <div className="flex items-center gap-2 mt-1.5">
                                          <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                                            {packed}/{total} packed
                                          </span>
                                          <div className="w-20">
                                            <Progress
                                              value={
                                                itemStats?.percentage ?? 0
                                              }
                                              className="h-1.5"
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    </td>

                                    {board.members.map((member) => {
                                      const isMe =
                                        member.id === currentMemberId;
                                      const key = `${item.id}:${member.id}`;
                                      const checked = Boolean(
                                        board.completionMatrix[key]
                                      );
                                      const isSaving = Boolean(
                                        pendingKeys[key]
                                      );

                                      return (
                                        <td
                                          key={member.id}
                                          className={cn(
                                            "py-3.5 px-3 text-center",
                                            isMe &&
                                              "bg-sky-50/70 dark:bg-sky-950/30"
                                          )}
                                        >
                                          {isMe ? (
                                            <button
                                              type="button"
                                              role="checkbox"
                                              aria-checked={checked}
                                              aria-label={`Mark ${item.name} as ${
                                                checked ? "unpacked" : "packed"
                                              }`}
                                              disabled={isSaving}
                                              onClick={() =>
                                                handleToggle(item, member.id)
                                              }
                                              className={cn(
                                                "mx-auto flex h-7 w-7 items-center justify-center rounded-lg border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                                                checked
                                                  ? "border-sky-600 bg-sky-600 text-white shadow-sm hover:bg-sky-700"
                                                  : "border-sky-400 bg-white dark:bg-slate-900 hover:border-sky-600",
                                                isSaving && "opacity-60"
                                              )}
                                            >
                                              {checked && (
                                                <Check className="h-4 w-4 stroke-[3]" />
                                              )}
                                            </button>
                                          ) : (
                                            <span
                                              title={`Read-only: only ${member.name} can modify their checkbox`}
                                              aria-label={`${member.name}: ${
                                                checked ? "Packed" : "Not packed"
                                              } (read-only)`}
                                              className={cn(
                                                "mx-auto inline-flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-bold select-none",
                                                checked
                                                  ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                                  : "border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/40 text-slate-400"
                                              )}
                                            >
                                              {checked ? (
                                                <Check className="h-3.5 w-3.5" />
                                              ) : (
                                                <Lock className="h-3 w-3 opacity-45" />
                                              )}
                                            </span>
                                          )}
                                        </td>
                                      );
                                    })}

                                    {(canEditItem || canDeleteItem) && (
                                      <td className="py-3.5 px-4 text-right">
                                        <div className="inline-flex items-center gap-1">
                                          {canEditItem && (
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              aria-label={`Edit ${item.name}`}
                                              onClick={() => openEditItem(item)}
                                            >
                                              <Edit3 className="h-3.5 w-3.5" />
                                            </Button>
                                          )}
                                          {canDeleteItem && (
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              aria-label={`Delete ${item.name}`}
                                              onClick={() =>
                                                setDeleteConfirm({
                                                  open: true,
                                                  kind: "item",
                                                  id: item.id,
                                                  label: item.name,
                                                })
                                              }
                                            >
                                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                                            </Button>
                                          )}
                                        </div>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Responsive Cards */}
                        <div className="md:hidden divide-y divide-[var(--border)]">
                          {category.items.map((item) => {
                            const myKey = currentMemberId
                              ? `${item.id}:${currentMemberId}`
                              : null;
                            const myChecked = myKey
                              ? Boolean(board.completionMatrix[myKey])
                              : false;
                            const isSaving = myKey
                              ? Boolean(pendingKeys[myKey])
                              : false;
                            const itemStats = board.progress.items[item.id];
                            const packed = itemStats?.packedCount ?? 0;
                            const total =
                              itemStats?.totalMembers ?? board.members.length;

                            return (
                              <div key={item.id} className="p-4 space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-bold text-sm">
                                        {item.name}
                                      </span>
                                      {item.isEssential && (
                                        <Badge
                                          variant="warning"
                                          className="text-[10px] py-0"
                                        >
                                          Essential
                                        </Badge>
                                      )}
                                    </div>
                                    {item.quantity && (
                                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                                        {item.quantity}
                                      </p>
                                    )}
                                    <p className="text-xs font-semibold text-sky-700 dark:text-sky-300 mt-1">
                                      {packed}/{total} packed
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    {canEditItem && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => openEditItem(item)}
                                      >
                                        <Edit3 className="h-4 w-4" />
                                      </Button>
                                    )}
                                    {canDeleteItem && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() =>
                                          setDeleteConfirm({
                                            open: true,
                                            kind: "item",
                                            id: item.id,
                                            label: item.name,
                                          })
                                        }
                                      >
                                        <Trash2 className="h-4 w-4 text-rose-500" />
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                {currentMemberId && (
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={myChecked}
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleToggle(item, currentMemberId)
                                    }
                                    className={cn(
                                      "w-full flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-sm font-semibold transition-all cursor-pointer",
                                      myChecked
                                        ? "border-sky-600 bg-sky-600 text-white"
                                        : "border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/30 text-[var(--foreground)]"
                                    )}
                                  >
                                    <span>
                                      {myChecked
                                        ? "Packed in your bag"
                                        : "Tap to mark packed (You)"}
                                    </span>
                                    <span
                                      className={cn(
                                        "flex h-6 w-6 items-center justify-center rounded-md border",
                                        myChecked
                                          ? "border-white bg-white/20"
                                          : "border-sky-500 bg-white dark:bg-slate-900"
                                      )}
                                    >
                                      {myChecked && (
                                        <Check className="h-4 w-4" />
                                      )}
                                    </span>
                                  </button>
                                )}

                                <div className="flex flex-wrap gap-1.5">
                                  {board.members
                                    .filter((m) => m.id !== currentMemberId)
                                    .map((member) => {
                                      const checked = Boolean(
                                        board.completionMatrix[
                                          `${item.id}:${member.id}`
                                        ]
                                      );
                                      return (
                                        <Badge
                                          key={member.id}
                                          variant={
                                            checked ? "success" : "outline"
                                          }
                                          className="text-[11px]"
                                        >
                                          {member.name}: {checked ? "✓" : "✗"}
                                        </Badge>
                                      );
                                    })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Category Create / Edit Modal */}
      <Dialog
        open={categoryDialog.open}
        onOpenChange={(open) => setCategoryDialog((p) => ({ ...p, open }))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {categoryDialog.mode === "edit"
                ? "Edit Category"
                : "Create Checklist Category"}
            </DialogTitle>
            <DialogDescription>
              Organize items into clear packing groups for your Himachal route.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitCategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name</Label>
              <Input
                id="cat-name"
                required
                placeholder="e.g., Snow Trekking Gear"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description (optional)</Label>
              <Input
                id="cat-desc"
                placeholder="Cold-weather essentials for high passes"
                value={catDescription}
                onChange={(e) => setCatDescription(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setCategoryDialog((p) => ({ ...p, open: false }))
                }
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? "Saving..."
                  : categoryDialog.mode === "edit"
                  ? "Save Changes"
                  : "Create Category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Product Create / Edit Modal */}
      <Dialog
        open={itemDialog.open}
        onOpenChange={(open) => setItemDialog((p) => ({ ...p, open }))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {itemDialog.mode === "edit" ? "Edit Product" : "Add Product"}
            </DialogTitle>
            <DialogDescription>
              Every active trip member automatically receives their own checkbox
              for this product.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitItem} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="item-cat">Category</Label>
              <select
                id="item-cat"
                value={itemCategoryId}
                onChange={(e) => setItemCategoryId(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[var(--input)] bg-white/80 dark:bg-slate-900/70 px-3 text-sm"
              >
                {board.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-name">Product Name</Label>
              <Input
                id="item-name"
                required
                placeholder="e.g., Insulated Gloves"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-qty">Quantity / Spec Hint (optional)</Label>
              <Input
                id="item-qty"
                placeholder="e.g., 2 pairs"
                value={itemQuantity}
                onChange={(e) => setItemQuantity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-desc">Notes (optional)</Label>
              <Input
                id="item-desc"
                placeholder="Waterproof recommended for Sethan & Sissu"
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
              />
            </div>
            <label className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3 cursor-pointer">
              <div>
                <p className="text-sm font-semibold">Mark as Essential</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Highlight this item for sub-zero safety
                </p>
              </div>
              <Switch
                checked={itemEssential}
                onCheckedChange={setItemEssential}
              />
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setItemDialog((p) => ({ ...p, open: false }))}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? "Saving..."
                  : itemDialog.mode === "edit"
                  ? "Save Product"
                  : "Add Product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteConfirm?.open)}
        onOpenChange={(open) => !open && setDeleteConfirm(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Confirm{" "}
              {deleteConfirm?.kind === "category"
                ? "Category Deletion"
                : "Product Removal"}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong>{deleteConfirm?.label}</strong>?{" "}
              {deleteConfirm?.kind === "category"
                ? "All products and member checkmarks inside this category will also be removed."
                : "All members' checkmarks for this product will be removed."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteConfirm(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={executeDelete}
              disabled={submitting}
            >
              {submitting ? "Deleting..." : "Yes, Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
