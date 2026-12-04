export interface ProgressMember {
  id: string;
  name: string;
  role: "SUPER_ADMIN" | "MEMBER";
  status: "ACTIVE" | "DEACTIVATED" | "REMOVED";
}

export interface ProgressCompletion {
  itemId: string;
  memberId: string;
  isCompleted: boolean;
}

export interface ProgressItem {
  id: string;
  categoryId: string;
  name: string;
}

export interface ProgressCategory {
  id: string;
  name: string;
  items: ProgressItem[];
}

export interface ItemProgressSummary {
  itemId: string;
  packedCount: number;
  totalMembers: number;
  percentage: number;
}

export interface CategoryProgressSummary {
  categoryId: string;
  name: string;
  totalItems: number;
  packedChecks: number;
  totalPossibleChecks: number;
  percentage: number;
}

export interface MemberProgressSummary {
  memberId: string;
  name: string;
  role: "SUPER_ADMIN" | "MEMBER";
  packedItems: number;
  totalItems: number;
  percentage: number;
}

export interface TripProgressSummary {
  overallPercentage: number;
  totalItems: number;
  totalActiveMembers: number;
  totalCompletedChecks: number;
  totalPossibleChecks: number;
  items: Record<string, ItemProgressSummary>;
  categories: CategoryProgressSummary[];
  members: MemberProgressSummary[];
}

export function calculatePercentage(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((completed / total) * 100);
}

/**
 * Computes dynamic checklist progress across products, categories, active members,
 * and the overall trip. Only ACTIVE members count toward denominators and active totals,
 * ensuring removed/deactivated members preserve historical DB rows without skewing progress.
 */
export function computeTripProgress(
  members: ProgressMember[],
  categories: ProgressCategory[],
  completions: ProgressCompletion[]
): TripProgressSummary {
  const activeMembers = members.filter((m) => m.status === "ACTIVE");
  const activeMemberIds = new Set(activeMembers.map((m) => m.id));

  // Index completions by `${itemId}:${memberId}` using only active members
  const completedMap = new Set<string>();
  for (const c of completions) {
    if (c.isCompleted && activeMemberIds.has(c.memberId)) {
      completedMap.add(`${c.itemId}:${c.memberId}`);
    }
  }

  const allItems: ProgressItem[] = [];
  const itemSummaries: Record<string, ItemProgressSummary> = {};
  const categorySummaries: CategoryProgressSummary[] = [];

  for (const category of categories) {
    let categoryPackedChecks = 0;
    const categoryPossibleChecks = category.items.length * activeMembers.length;

    for (const item of category.items) {
      allItems.push(item);
      let packedCount = 0;
      for (const member of activeMembers) {
        if (completedMap.has(`${item.id}:${member.id}`)) {
          packedCount += 1;
        }
      }
      categoryPackedChecks += packedCount;
      itemSummaries[item.id] = {
        itemId: item.id,
        packedCount,
        totalMembers: activeMembers.length,
        percentage: calculatePercentage(packedCount, activeMembers.length),
      };
    }

    categorySummaries.push({
      categoryId: category.id,
      name: category.name,
      totalItems: category.items.length,
      packedChecks: categoryPackedChecks,
      totalPossibleChecks: categoryPossibleChecks,
      percentage: calculatePercentage(
        categoryPackedChecks,
        categoryPossibleChecks
      ),
    });
  }

  const memberSummaries: MemberProgressSummary[] = activeMembers.map(
    (member) => {
      let packedItems = 0;
      for (const item of allItems) {
        if (completedMap.has(`${item.id}:${member.id}`)) {
          packedItems += 1;
        }
      }
      return {
        memberId: member.id,
        name: member.name,
        role: member.role,
        packedItems,
        totalItems: allItems.length,
        percentage: calculatePercentage(packedItems, allItems.length),
      };
    }
  );

  const totalPossibleChecks = allItems.length * activeMembers.length;
  const totalCompletedChecks = categorySummaries.reduce(
    (sum, cat) => sum + cat.packedChecks,
    0
  );

  return {
    overallPercentage: calculatePercentage(
      totalCompletedChecks,
      totalPossibleChecks
    ),
    totalItems: allItems.length,
    totalActiveMembers: activeMembers.length,
    totalCompletedChecks,
    totalPossibleChecks,
    items: itemSummaries,
    categories: categorySummaries,
    members: memberSummaries,
  };
}
