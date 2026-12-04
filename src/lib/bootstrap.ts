import type { PrismaClient } from "@prisma/client";

export const STARTER_CATEGORIES = [
  {
    name: "Winter Clothes",
    description: "Sub-zero layering essentials for Manali, Sissu, Jispa & Sethan",
    icon: "snowflake",
    sortOrder: 1,
    items: [
      { name: "Winter Jacket", quantity: "1 heavy insulated", isEssential: true },
      { name: "Sweater", quantity: "2 fleece/wool", isEssential: true },
      { name: "Thermal Wear", quantity: "2 sets (top + bottom)", isEssential: true },
      { name: "Gloves", quantity: "1 waterproof + 1 liner", isEssential: true },
      { name: "Woollen Socks", quantity: "4-5 pairs", isEssential: true },
      { name: "Muffler", quantity: "1 warm scarf/neck gaiter", isEssential: false },
      { name: "Sunglasses", quantity: "UV400 snow glare protection", isEssential: true },
      { name: "Winter Shoes", quantity: "1 waterproof trekking boot", isEssential: true },
    ],
  },
  {
    name: "Mountain Health & First Aid",
    description: "High-altitude wellness, hydration, and cold protection",
    icon: "heart-pulse",
    sortOrder: 2,
    items: [
      { name: "Sunscreen SPF 50+", quantity: "1 tube", isEssential: true },
      { name: "Lip Balm with SPF", quantity: "1 stick", isEssential: true },
      { name: "Personal Medications & First Aid Kit", quantity: "1 pouch", isEssential: true },
      { name: "Moisturizer / Cold Cream", quantity: "1 travel bottle", isEssential: false },
      { name: "Reusable Insulated Water Bottle", quantity: "1L thermos", isEssential: true },
    ],
  },
  {
    name: "Electronics & Power",
    description: "Cold-weather charging and photography gear",
    icon: "battery-charging",
    sortOrder: 3,
    items: [
      { name: "Power Bank (20,000 mAh)", quantity: "1 unit", isEssential: true },
      { name: "Phone & Camera Chargers", quantity: "All cables", isEssential: true },
      { name: "Headlamp / Torch", quantity: "1 rechargeable", isEssential: false },
    ],
  },
  {
    name: "Documents & Travel Essentials",
    description: "IDs, permits, cash, and daypack basics",
    icon: "backpack",
    sortOrder: 4,
    items: [
      { name: "Government Photo ID", quantity: "Original + digital copy", isEssential: true },
      { name: "Emergency Cash", quantity: "Sufficient for mountain towns", isEssential: true },
      { name: "Daypack (25-35L) with Rain Cover", quantity: "1 bag", isEssential: true },
    ],
  },
];

/**
 * Idempotently ensures global AppSettings, the default "Welcome to Himachal Trip"
 * trip, and starter packing categories/products exist in PostgreSQL.
 */
export async function ensureDefaultTripInitialized(db: PrismaClient) {
  await db.appSettings.upsert({
    where: { key: "global" },
    update: {},
    create: {
      key: "global",
      siteName: "Welcome to Himachal Trip",
      snowfallDefaultEnabled: true,
      realtimeSyncIntervalMs: 15000,
      maintenanceMode: false,
    },
  });

  const trip = await db.trip.upsert({
    where: { slug: "welcome-to-himachal-trip" },
    update: {},
    create: {
      name: "Welcome to Himachal Trip",
      slug: "welcome-to-himachal-trip",
      subtitle: "Manali • Sissu • Jispa • Sethan • Kasol",
      description:
        "Collaborative winter expedition checklist covering alpine layering, snow gear, high-altitude essentials, and group readiness across five iconic Himachal destinations.",
      isDefault: true,
      allowMemberCategoryCreate: false,
      allowMemberItemCreate: true,
      allowMemberItemEdit: false,
      allowMemberItemDelete: false,
    },
  });

  const existingCategories = await db.category.count({
    where: { tripId: trip.id },
  });

  if (existingCategories === 0) {
    for (const catData of STARTER_CATEGORIES) {
      const category = await db.category.upsert({
        where: {
          tripId_name: {
            tripId: trip.id,
            name: catData.name,
          },
        },
        update: {},
        create: {
          tripId: trip.id,
          name: catData.name,
          description: catData.description,
          icon: catData.icon,
          sortOrder: catData.sortOrder,
        },
      });

      for (let idx = 0; idx < catData.items.length; idx++) {
        const itemData = catData.items[idx];
        await db.checklistItem.upsert({
          where: {
            categoryId_name: {
              categoryId: category.id,
              name: itemData.name,
            },
          },
          update: {},
          create: {
            tripId: trip.id,
            categoryId: category.id,
            name: itemData.name,
            quantity: itemData.quantity,
            isEssential: itemData.isEssential,
            sortOrder: idx + 1,
          },
        });
      }
    }

    const existingLogs = await db.activityLog.count({
      where: { tripId: trip.id },
    });
    if (existingLogs === 0) {
      await db.activityLog.create({
        data: {
          tripId: trip.id,
          actorName: "Super Admin",
          action: "TRIP_INITIALIZED",
          description:
            "Initialized Welcome to Himachal Trip with starter packing categories",
        },
      });
    }
  }

  return trip;
}
