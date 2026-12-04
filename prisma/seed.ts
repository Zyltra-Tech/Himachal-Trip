import { PrismaClient } from "@prisma/client";
import { ensureDefaultTripInitialized } from "../src/lib/bootstrap";

const prisma = new PrismaClient();

async function main() {
  const trip = await ensureDefaultTripInitialized(prisma);

  // Ensure all active members have completion rows for all existing items
  const [items, activeMembers] = await Promise.all([
    prisma.checklistItem.findMany({
      where: { tripId: trip.id },
      select: { id: true },
    }),
    prisma.tripMember.findMany({
      where: { tripId: trip.id, status: "ACTIVE" },
      select: { id: true },
    }),
  ]);

  if (items.length > 0 && activeMembers.length > 0) {
    await prisma.checklistCompletion.createMany({
      data: activeMembers.flatMap((m) =>
        items.map((item) => ({
          tripId: trip.id,
          itemId: item.id,
          memberId: m.id,
          isCompleted: false,
        }))
      ),
      skipDuplicates: true,
    });
  }

  console.log(`Seeded Default Trip: ${trip.name} (${trip.id})`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
