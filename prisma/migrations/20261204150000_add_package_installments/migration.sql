-- CreateTable
CREATE TABLE "PackageInstallment" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "percentage" INTEGER NOT NULL,
    "amountRupees" INTEGER NOT NULL,
    "isPaid" BOOLEAN NOT NULL DEFAULT false,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackageInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PackageInstallment_tripId_stepNumber_idx" ON "PackageInstallment"("tripId", "stepNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PackageInstallment_tripId_stepNumber_key" ON "PackageInstallment"("tripId", "stepNumber");

-- AddForeignKey
ALTER TABLE "PackageInstallment" ADD CONSTRAINT "PackageInstallment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
