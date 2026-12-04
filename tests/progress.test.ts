import { describe, expect, it } from "vitest";
import {
  calculatePercentage,
  computeTripProgress,
  type ProgressCategory,
  type ProgressCompletion,
  type ProgressMember,
} from "@/lib/progress";

describe("Checklist Progress Calculations", () => {
  const members: ProgressMember[] = [
    { id: "m1", name: "Rahul", role: "SUPER_ADMIN", status: "ACTIVE" },
    { id: "m2", name: "Aman", role: "MEMBER", status: "ACTIVE" },
    { id: "m3", name: "Priya", role: "MEMBER", status: "ACTIVE" },
    { id: "m4", name: "Sneha", role: "MEMBER", status: "ACTIVE" },
    { id: "m5", name: "Karan", role: "MEMBER", status: "ACTIVE" },
  ];

  const categories: ProgressCategory[] = [
    {
      id: "cat-winter",
      name: "Winter Clothes",
      items: [
        { id: "i1", categoryId: "cat-winter", name: "Winter Jacket" },
        { id: "i2", categoryId: "cat-winter", name: "Sweater" },
        { id: "i3", categoryId: "cat-winter", name: "Gloves" },
      ],
    },
  ];

  it("calculates exact product, category, member, and overall percentages", () => {
    const completions: ProgressCompletion[] = [
      // Winter Jacket: Rahul, Aman, Priya (3/5 = 60%)
      { itemId: "i1", memberId: "m1", isCompleted: true },
      { itemId: "i1", memberId: "m2", isCompleted: true },
      { itemId: "i1", memberId: "m3", isCompleted: true },
      { itemId: "i1", memberId: "m4", isCompleted: false },
      { itemId: "i1", memberId: "m5", isCompleted: false },
      // Sweater: Rahul, Aman, Sneha (3/5 = 60%)
      { itemId: "i2", memberId: "m1", isCompleted: true },
      { itemId: "i2", memberId: "m2", isCompleted: true },
      { itemId: "i2", memberId: "m4", isCompleted: true },
      // Gloves: Rahul, Priya, Sneha, Karan (4/5 = 80%)
      { itemId: "i3", memberId: "m1", isCompleted: true },
      { itemId: "i3", memberId: "m3", isCompleted: true },
      { itemId: "i3", memberId: "m4", isCompleted: true },
      { itemId: "i3", memberId: "m5", isCompleted: true },
    ];

    const summary = computeTripProgress(members, categories, completions);

    // Individual products
    expect(summary.items["i1"].packedCount).toBe(3);
    expect(summary.items["i1"].totalMembers).toBe(5);
    expect(summary.items["i1"].percentage).toBe(60);
    expect(summary.items["i3"].packedCount).toBe(4);
    expect(summary.items["i3"].percentage).toBe(80);

    // Category: (3 + 3 + 4) / (3 * 5) = 10 / 15 = 67%
    expect(summary.categories[0].packedChecks).toBe(10);
    expect(summary.categories[0].totalPossibleChecks).toBe(15);
    expect(summary.categories[0].percentage).toBe(67);

    // Member progress: Rahul packed 3/3 = 100%, Karan packed 1/3 = 33%
    const rahul = summary.members.find((m) => m.memberId === "m1")!;
    const karan = summary.members.find((m) => m.memberId === "m5")!;
    expect(rahul.packedItems).toBe(3);
    expect(rahul.percentage).toBe(100);
    expect(karan.packedItems).toBe(1);
    expect(karan.percentage).toBe(33);

    // Overall trip: 10 / 15 = 67%
    expect(summary.overallPercentage).toBe(67);
  });

  it("excludes removed and deactivated members without corrupting active percentages", () => {
    const withRemoved: ProgressMember[] = [
      ...members.slice(0, 4),
      { id: "m5", name: "Karan", role: "MEMBER", status: "REMOVED" },
    ];

    const completions: ProgressCompletion[] = [
      { itemId: "i1", memberId: "m1", isCompleted: true },
      { itemId: "i1", memberId: "m2", isCompleted: true },
      // Karan had checked i1 before removal — should remain in DB but not count in active denominator
      { itemId: "i1", memberId: "m5", isCompleted: true },
    ];

    const summary = computeTripProgress(withRemoved, categories, completions);
    expect(summary.totalActiveMembers).toBe(4);
    expect(summary.items["i1"].packedCount).toBe(2);
    expect(summary.items["i1"].totalMembers).toBe(4);
    expect(summary.items["i1"].percentage).toBe(50);
    expect(summary.members.find((m) => m.memberId === "m5")).toBeUndefined();
  });

  it("handles zero items and zero members safely", () => {
    expect(calculatePercentage(0, 0)).toBe(0);
    const empty = computeTripProgress([], [], []);
    expect(empty.overallPercentage).toBe(0);
    expect(empty.totalPossibleChecks).toBe(0);
  });
});
