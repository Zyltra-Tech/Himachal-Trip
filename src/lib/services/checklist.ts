import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AccessContext, AuthorizationError } from "@/lib/auth-guards";
import { computeTripProgress } from "@/lib/progress";

export async function ensureMemberCompletionsTx(
  tx: Prisma.TransactionClient,
  tripId: string,
  memberId: string
) {
  const items = await tx.checklistItem.findMany({
    where: { tripId },
    select: { id: true },
  });

  if (items.length === 0) return;

  await tx.checklistCompletion.createMany({
    data: items.map((item) => ({
      tripId,
      itemId: item.id,
      memberId,
      isCompleted: false,
    })),
    skipDuplicates: true,
  });
}

export async function getTripChecklistBoard(tripId: string) {
  const [members, categories, completions] = await Promise.all([
    prisma.tripMember.findMany({
      where: { tripId, status: "ACTIVE" },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    }),
    prisma.category.findMany({
      where: { tripId },
      include: {
        items: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.checklistCompletion.findMany({
      where: { tripId },
      select: {
        id: true,
        itemId: true,
        memberId: true,
        isCompleted: true,
        completedAt: true,
      },
    }),
  ]);

  const progressMembers = members.map((m) => ({
    id: m.id,
    name: m.displayName,
    role: m.role,
    status: m.status,
  }));

  const progressCategories = categories.map((c) => ({
    id: c.id,
    name: c.name,
    items: c.items.map((i) => ({
      id: i.id,
      categoryId: i.categoryId,
      name: i.name,
    })),
  }));

  const progress = computeTripProgress(
    progressMembers,
    progressCategories,
    completions
  );

  const activeMemberSet = new Set(members.map((m) => m.id));
  const completionMatrix: Record<string, boolean> = {};
  for (const c of completions) {
    if (activeMemberSet.has(c.memberId)) {
      completionMatrix[`${c.itemId}:${c.memberId}`] = c.isCompleted;
    }
  }

  return {
    members: members.map((m) => ({
      id: m.id,
      name: m.displayName,
      role: m.role,
      status: m.status,
      joinedAt: m.joinedAt,
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      icon: c.icon,
      sortOrder: c.sortOrder,
      items: c.items.map((i) => ({
        id: i.id,
        categoryId: i.categoryId,
        name: i.name,
        description: i.description,
        quantity: i.quantity,
        isEssential: i.isEssential,
        sortOrder: i.sortOrder,
      })),
    })),
    completionMatrix,
    progress,
  };
}

export async function createCategoryForTrip(
  ctx: AccessContext,
  input: { name: string; description?: string; icon?: string }
) {
  if (!ctx.isSuperAdmin && !ctx.trip.allowMemberCategoryCreate) {
    throw new AuthorizationError(
      "Only Super Admins can create checklist categories",
      403
    );
  }

  const existing = await prisma.category.findFirst({
    where: {
      tripId: ctx.trip.id,
      name: { equals: input.name.trim(), mode: "insensitive" },
    },
  });

  if (existing) {
    throw new AuthorizationError(
      `Category "${input.name.trim()}" already exists`,
      409
    );
  }

  return prisma.$transaction(async (tx) => {
    const maxOrder = await tx.category.aggregate({
      where: { tripId: ctx.trip.id },
      _max: { sortOrder: true },
    });

    const category = await tx.category.create({
      data: {
        tripId: ctx.trip.id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        icon: input.icon?.trim() || "backpack",
        sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
        createdById: ctx.member?.id ?? null,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "CATEGORY_CREATED",
        description: `${ctx.actorName} created category ${category.name}`,
        categoryId: category.id,
        categoryName: category.name,
      },
    });

    return category;
  });
}

export async function updateCategoryForTrip(
  ctx: AccessContext,
  categoryId: string,
  input: { name?: string; description?: string; icon?: string }
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can edit checklist categories",
      403
    );
  }

  const existing = await prisma.category.findUnique({
    where: { id: categoryId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Category not found in this trip", 404);
  }

  if (
    input.name &&
    input.name.trim().toLowerCase() !== existing.name.toLowerCase()
  ) {
    const duplicate = await prisma.category.findFirst({
      where: {
        tripId: ctx.trip.id,
        name: { equals: input.name.trim(), mode: "insensitive" },
        NOT: { id: categoryId },
      },
    });
    if (duplicate) {
      throw new AuthorizationError(
        `Category "${input.name.trim()}" already exists`,
        409
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.category.update({
      where: { id: categoryId },
      data: {
        name: input.name ? input.name.trim() : existing.name,
        description:
          input.description !== undefined
            ? input.description.trim() || null
            : existing.description,
        icon: input.icon !== undefined ? input.icon.trim() || null : existing.icon,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "CATEGORY_UPDATED",
        description: `${ctx.actorName} updated category ${updated.name}`,
        categoryId: updated.id,
        categoryName: updated.name,
      },
    });

    return updated;
  });
}

export async function deleteCategoryForTrip(
  ctx: AccessContext,
  categoryId: string
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can delete checklist categories",
      403
    );
  }

  const existing = await prisma.category.findUnique({
    where: { id: categoryId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Category not found in this trip", 404);
  }

  return prisma.$transaction(async (tx) => {
    await tx.category.delete({ where: { id: categoryId } });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "CATEGORY_DELETED",
        description: `${ctx.actorName} deleted category ${existing.name}`,
        categoryName: existing.name,
      },
    });

    return existing;
  });
}

export async function createChecklistItemForTrip(
  ctx: AccessContext,
  input: {
    categoryId: string;
    name: string;
    description?: string;
    quantity?: string;
    isEssential?: boolean;
  }
) {
  if (!ctx.isSuperAdmin && !ctx.trip.allowMemberItemCreate) {
    throw new AuthorizationError(
      "Members do not have permission to add products",
      403
    );
  }

  const category = await prisma.category.findUnique({
    where: { id: input.categoryId },
  });

  if (!category || category.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Category not found in this trip", 404);
  }

  const duplicate = await prisma.checklistItem.findFirst({
    where: {
      categoryId: category.id,
      name: { equals: input.name.trim(), mode: "insensitive" },
    },
  });

  if (duplicate) {
    throw new AuthorizationError(
      `"${input.name.trim()}" already exists in ${category.name}`,
      409
    );
  }

  return prisma.$transaction(async (tx) => {
    const maxOrder = await tx.checklistItem.aggregate({
      where: { categoryId: category.id },
      _max: { sortOrder: true },
    });

    const item = await tx.checklistItem.create({
      data: {
        tripId: ctx.trip.id,
        categoryId: category.id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        quantity: input.quantity?.trim() || null,
        isEssential: Boolean(input.isEssential),
        sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
        createdById: ctx.member?.id ?? null,
      },
    });

    const activeMembers = await tx.tripMember.findMany({
      where: { tripId: ctx.trip.id, status: "ACTIVE" },
      select: { id: true },
    });

    if (activeMembers.length > 0) {
      await tx.checklistCompletion.createMany({
        data: activeMembers.map((m) => ({
          tripId: ctx.trip.id,
          itemId: item.id,
          memberId: m.id,
          isCompleted: false,
        })),
        skipDuplicates: true,
      });
    }

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "ITEM_CREATED",
        description: `${ctx.actorName} added ${item.name}`,
        categoryId: category.id,
        categoryName: category.name,
        itemId: item.id,
        itemName: item.name,
      },
    });

    return item;
  });
}

export async function updateChecklistItemForTrip(
  ctx: AccessContext,
  itemId: string,
  input: {
    categoryId?: string;
    name?: string;
    description?: string;
    quantity?: string;
    isEssential?: boolean;
  }
) {
  if (!ctx.isSuperAdmin && !ctx.trip.allowMemberItemEdit) {
    throw new AuthorizationError(
      "You do not have permission to edit checklist products",
      403
    );
  }

  const existing = await prisma.checklistItem.findUnique({
    where: { id: itemId },
    include: { category: true },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Checklist product not found in this trip", 404);
  }

  let targetCategory = existing.category;
  if (input.categoryId && input.categoryId !== existing.categoryId) {
    const nextCat = await prisma.category.findUnique({
      where: { id: input.categoryId },
    });
    if (!nextCat || nextCat.tripId !== ctx.trip.id) {
      throw new AuthorizationError("Target category not found in this trip", 404);
    }
    targetCategory = nextCat;
  }

  const nextName = input.name ? input.name.trim() : existing.name;
  if (
    nextName.toLowerCase() !== existing.name.toLowerCase() ||
    targetCategory.id !== existing.categoryId
  ) {
    const dup = await prisma.checklistItem.findFirst({
      where: {
        categoryId: targetCategory.id,
        name: { equals: nextName, mode: "insensitive" },
        NOT: { id: itemId },
      },
    });
    if (dup) {
      throw new AuthorizationError(
        `"${nextName}" already exists in ${targetCategory.name}`,
        409
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.checklistItem.update({
      where: { id: itemId },
      data: {
        categoryId: targetCategory.id,
        name: nextName,
        description:
          input.description !== undefined
            ? input.description.trim() || null
            : existing.description,
        quantity:
          input.quantity !== undefined
            ? input.quantity.trim() || null
            : existing.quantity,
        isEssential:
          input.isEssential !== undefined
            ? input.isEssential
            : existing.isEssential,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "ITEM_UPDATED",
        description: `${ctx.actorName} updated ${updated.name}`,
        categoryId: targetCategory.id,
        categoryName: targetCategory.name,
        itemId: updated.id,
        itemName: updated.name,
      },
    });

    return updated;
  });
}

export async function deleteChecklistItemForTrip(
  ctx: AccessContext,
  itemId: string
) {
  if (!ctx.isSuperAdmin && !ctx.trip.allowMemberItemDelete) {
    throw new AuthorizationError(
      "You do not have permission to delete checklist products",
      403
    );
  }

  const existing = await prisma.checklistItem.findUnique({
    where: { id: itemId },
    include: { category: true },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Checklist product not found in this trip", 404);
  }

  return prisma.$transaction(async (tx) => {
    await tx.checklistItem.delete({ where: { id: itemId } });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "ITEM_DELETED",
        description: `${ctx.actorName} removed ${existing.name}`,
        categoryId: existing.categoryId,
        categoryName: existing.category.name,
        itemName: existing.name,
      },
    });

    return existing;
  });
}

/**
 * Toggles a checklist completion strictly for the authenticated member derived from
 * the server-side signed HttpOnly cookie. Frontend-supplied memberId is never trusted.
 */
export async function toggleChecklistCompletionForMember(
  ctx: AccessContext,
  input: { itemId: string; requestedMemberId?: string; isCompleted: boolean }
) {
  if (!ctx.member) {
    throw new AuthorizationError(
      "Open your personal member access link to check off your own packing items",
      403
    );
  }

  // Never trust a memberId from the frontend; reject any attempt targeting another member
  if (
    input.requestedMemberId &&
    input.requestedMemberId !== ctx.member.id
  ) {
    throw new AuthorizationError(
      "Forbidden: your private link only authorizes updates to your own checklist column",
      403
    );
  }

  const verifiedMember = ctx.member;

  const item = await prisma.checklistItem.findUnique({
    where: { id: input.itemId },
    include: { category: true },
  });

  if (!item || item.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Checklist product not found in this trip", 404);
  }

  return prisma.$transaction(async (tx) => {
    const completion = await tx.checklistCompletion.upsert({
      where: {
        itemId_memberId: {
          itemId: item.id,
          memberId: verifiedMember.id,
        },
      },
      update: {
        isCompleted: input.isCompleted,
        completedAt: input.isCompleted ? new Date() : null,
      },
      create: {
        tripId: ctx.trip.id,
        itemId: item.id,
        memberId: verifiedMember.id,
        isCompleted: input.isCompleted,
        completedAt: input.isCompleted ? new Date() : null,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: verifiedMember.id,
        actorName: verifiedMember.displayName,
        action: input.isCompleted ? "ITEM_CHECKED" : "ITEM_UNCHECKED",
        description: `${verifiedMember.displayName} ${
          input.isCompleted ? "checked" : "unchecked"
        } ${item.name}`,
        categoryId: item.categoryId,
        categoryName: item.category.name,
        itemId: item.id,
        itemName: item.name,
      },
    });

    if (input.isCompleted) {
      const categoryItems = await tx.checklistItem.findMany({
        where: { categoryId: item.categoryId },
        select: { id: true },
      });
      const completedCount = await tx.checklistCompletion.count({
        where: {
          memberId: verifiedMember.id,
          itemId: { in: categoryItems.map((ci) => ci.id) },
          isCompleted: true,
        },
      });

      if (categoryItems.length > 0 && completedCount === categoryItems.length) {
        await tx.activityLog.create({
          data: {
            tripId: ctx.trip.id,
            actorMemberId: verifiedMember.id,
            actorName: verifiedMember.displayName,
            action: "CATEGORY_COMPLETED",
            description: `${verifiedMember.displayName} completed ${item.category.name}`,
            categoryId: item.categoryId,
            categoryName: item.category.name,
          },
        });
      }
    }

    return {
      completion,
      item,
      member: verifiedMember,
    };
  });
}
