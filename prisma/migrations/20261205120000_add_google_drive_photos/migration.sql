-- CreateTable
CREATE TABLE "DriveConnection" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "connectedEmail" TEXT,
    "encryptedRefreshToken" TEXT NOT NULL,
    "encryptedAccessToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "rootFolderId" TEXT,
    "rootFolderName" TEXT NOT NULL DEFAULT 'Himachal trip images',
    "rootFolderUrl" TEXT,
    "isPublicAccess" BOOLEAN NOT NULL DEFAULT true,
    "allowMemberUploads" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriveConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriveMemberFolder" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "memberId" UUID,
    "folderName" TEXT NOT NULL,
    "driveFolderId" TEXT NOT NULL,
    "driveFolderUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriveMemberFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripPhoto" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "uploadedByMemberId" UUID,
    "uploaderName" TEXT NOT NULL,
    "destinationTag" TEXT NOT NULL DEFAULT 'General',
    "caption" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "driveFileId" TEXT NOT NULL,
    "driveFolderId" TEXT NOT NULL,
    "driveWebViewUrl" TEXT NOT NULL,
    "driveThumbnailUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DriveConnection_tripId_key" ON "DriveConnection"("tripId");

-- CreateIndex
CREATE INDEX "DriveMemberFolder_tripId_memberId_idx" ON "DriveMemberFolder"("tripId", "memberId");

-- CreateIndex
CREATE UNIQUE INDEX "DriveMemberFolder_tripId_folderName_key" ON "DriveMemberFolder"("tripId", "folderName");

-- CreateIndex
CREATE UNIQUE INDEX "TripPhoto_driveFileId_key" ON "TripPhoto"("driveFileId");

-- CreateIndex
CREATE INDEX "TripPhoto_tripId_createdAt_idx" ON "TripPhoto"("tripId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "TripPhoto_tripId_uploaderName_idx" ON "TripPhoto"("tripId", "uploaderName");

-- AddForeignKey
ALTER TABLE "DriveConnection" ADD CONSTRAINT "DriveConnection_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriveMemberFolder" ADD CONSTRAINT "DriveMemberFolder_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriveMemberFolder" ADD CONSTRAINT "DriveMemberFolder_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TripMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPhoto" ADD CONSTRAINT "TripPhoto_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPhoto" ADD CONSTRAINT "TripPhoto_uploadedByMemberId_fkey" FOREIGN KEY ("uploadedByMemberId") REFERENCES "TripMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;
