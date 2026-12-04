import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function resolveDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;

  if (!raw.startsWith("postgres://") && !raw.startsWith("postgresql://")) {
    return raw;
  }

  try {
    const parsed = new URL(raw);
    const isPooledOrLocalProxy =
      parsed.hostname.includes("pooler") ||
      parsed.port === "6543" ||
      parsed.port === "51213" ||
      parsed.port === "51214" ||
      parsed.port === "51215";

    if (isPooledOrLocalProxy && !parsed.searchParams.has("pgbouncer")) {
      parsed.searchParams.set("pgbouncer", "true");
    }

    return parsed.toString();
  } catch {
    return raw;
  }
}

const datasourceUrl = resolveDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
