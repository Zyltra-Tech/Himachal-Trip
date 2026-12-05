"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Loader2,
  MapPin,
  RefreshCw,
  Trash2,
  User,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTripRealtime } from "@/hooks/use-trip-realtime";
import type { TripRealtimeEvent } from "@/lib/realtime";
import type {
  TripPhotoDTO,
  TripPhotosWorkspaceData,
} from "@/lib/services/google-drive";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DESTINATION_TAGS = [
  "Manali",
  "Sissu",
  "Jispa",
  "Sethan",
  "Kasol",
  "General",
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function compressImageIfNeeded(
  file: File,
  enabled: boolean
): Promise<File> {
  if (
    !enabled ||
    file.type === "image/gif" ||
    file.size <= 550 * 1024 ||
    typeof window === "undefined"
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.84)
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    // Fallback cleanly if browser cannot decode format (e.g. HEIC on desktop)
    return file;
  }
}

export function PhotosWorkspace({
  initialData,
  actorName,
  currentMemberId,
  isSuperAdmin,
}: {
  initialData: TripPhotosWorkspaceData;
  actorName: string;
  currentMemberId: string | null;
  isSuperAdmin: boolean;
}) {
  const [data, setData] = useState<TripPhotosWorkspaceData>(initialData);
  const [syncing, setSyncing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Filters
  const [folderFilter, setFolderFilter] = useState<string>("ALL");
  const [spotFilter, setSpotFilter] = useState<string>("ALL");

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [destinationTag, setDestinationTag] = useState("Manali");
  const [caption, setCaption] = useState("");
  const [fastCompress, setFastCompress] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");

  // Preview / Delete dialogs
  const [previewPhoto, setPreviewPhoto] = useState<TripPhotoDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TripPhotoDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refreshPhotos = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch(
        `/api/drive/photos?tripId=${encodeURIComponent(data.tripId)}`
      );
      if (res.ok) {
        const next = await res.json();
        setData({
          tripId: next.tripId,
          drive: next.drive,
          folders: next.folders,
          photos: next.photos,
        });
      }
    } catch {
      // Retry next sync cycle
    } finally {
      setSyncing(false);
    }
  }, [data.tripId]);

  const handleTripEvent = useCallback(
    (event: TripRealtimeEvent) => {
      if (
        event.type === "photo_uploaded" ||
        event.type === "photo_deleted" ||
        event.type === "drive_updated"
      ) {
        if (event.type === "photo_uploaded" && event.actorName) {
          toast.info(`${event.actorName} added a new trip photo`);
        }
        refreshPhotos();
      }
    },
    [refreshPhotos]
  );

  const realtimeStatus = useTripRealtime({
    tripId: data.tripId,
    onSyncNeeded: refreshPhotos,
    onTripEvent: handleTripEvent,
  });

  const canUpload =
    data.drive.connected && (isSuperAdmin || data.drive.allowMemberUploads);

  const handleCopyDriveLink = async () => {
    if (!data.drive.rootFolderUrl) return;
    await navigator.clipboard.writeText(data.drive.rootFolderUrl);
    setCopiedLink(true);
    toast.success("Google Drive album link copied!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleFileSelection = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;

    setUploading(true);
    let successCount = 0;

    try {
      for (let idx = 0; idx < fileList.length; idx++) {
        const rawFile = fileList[idx];
        setUploadProgressText(
          `Uploading ${idx + 1} of ${fileList.length}: ${rawFile.name}`
        );

        const prepared = await compressImageIfNeeded(rawFile, fastCompress);
        const formData = new FormData();
        formData.append("file", prepared);
        formData.append("tripId", data.tripId);
        formData.append("destinationTag", destinationTag);
        if (caption.trim()) {
          formData.append("caption", caption.trim());
        }

        const res = await fetch("/api/drive/photos", {
          method: "POST",
          body: formData,
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || `Failed to upload ${rawFile.name}`);
        }
        successCount++;
      }

      toast.success(
        `Uploaded ${successCount} photo${successCount === 1 ? "" : "s"} into "${data.drive.rootFolderName}/${actorName}"`
      );
      setCaption("");
      await refreshPhotos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
      if (successCount > 0) {
        await refreshPhotos();
      }
    } finally {
      setUploading(false);
      setUploadProgressText("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDeletePhoto = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/drive/photos/${deleteTarget.id}?tripId=${encodeURIComponent(
          data.tripId
        )}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not delete photo");
      }
      toast.success("Photo removed");
      setDeleteTarget(null);
      if (previewPhoto?.id === deleteTarget.id) {
        setPreviewPhoto(null);
      }
      await refreshPhotos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const filteredPhotos = useMemo(() => {
    return data.photos.filter((p) => {
      if (folderFilter !== "ALL" && p.driveFolderId !== folderFilter) {
        return false;
      }
      if (spotFilter !== "ALL" && p.destinationTag !== spotFilter) {
        return false;
      }
      return true;
    });
  }, [data.photos, folderFilter, spotFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge
                variant={
                  realtimeStatus === "connected"
                    ? "success"
                    : realtimeStatus === "reconnecting"
                    ? "warning"
                    : "destructive"
                }
              >
                {realtimeStatus === "offline" ? (
                  <WifiOff className="h-3 w-3" />
                ) : (
                  <Wifi className="h-3 w-3" />
                )}
                {realtimeStatus === "connected"
                  ? "Live"
                  : realtimeStatus === "reconnecting"
                  ? "Reconnecting..."
                  : "Offline"}
              </Badge>
              <Badge variant={data.drive.connected ? "success" : "warning"}>
                {data.drive.connected
                  ? `Drive Connected${
                      data.drive.isPublicAccess ? " • Public View" : ""
                    }`
                  : "Google Drive Pending Setup"}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <Camera className="h-7 w-7 text-sky-600 dark:text-sky-400" />
              Trip Photos &amp; Google Drive
            </h1>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              Photos you upload automatically go into{" "}
              <strong className="text-[var(--foreground)]">
                {data.drive.rootFolderName} / {actorName}
              </strong>{" "}
              so everyone knows who captured each moment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshPhotos}
              disabled={syncing}
            >
              <RefreshCw
                className={cn("h-4 w-4", syncing && "animate-spin")}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            {data.drive.rootFolderUrl && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyDriveLink}
                >
                  {copiedLink ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  Copy Drive Link
                </Button>
                <Button asChild size="sm">
                  <a
                    href={data.drive.rootFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open Drive Album
                  </a>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Upload Box */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <ImagePlus className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            Upload Photos as {actorName}
          </CardTitle>
          <CardDescription>
            Folder path:{" "}
            <code className="rounded bg-sky-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-semibold">
              {data.drive.rootFolderName}/{actorName}
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!data.drive.connected ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center space-y-3">
              <FolderOpen className="h-8 w-8 text-sky-500 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold">
                  Google Drive is not connected yet
                </p>
                <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                  {isSuperAdmin
                    ? data.drive.oauthConfigured
                      ? 'Connect your Google Drive now to automatically create the shared "Himachal trip images" folder.'
                      : "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env and restart the dev server, then connect Google Drive."
                    : "Ask the Super Admin to connect Google Drive in the Super Admin panel before uploading photos."}
                </p>
              </div>
              {isSuperAdmin && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {data.drive.oauthConfigured ? (
                    <Button asChild size="sm">
                      <a
                        href={`/api/drive/connect?tripId=${encodeURIComponent(
                          data.tripId
                        )}`}
                      >
                        <FolderOpen className="h-4 w-4" />
                        Connect Google Drive
                      </a>
                    </Button>
                  ) : null}
                  <Button asChild variant="outline" size="sm">
                    <Link href="/admin">Open Super Admin</Link>
                  </Button>
                </div>
              )}
            </div>
          ) : !canUpload ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-center text-sm text-[var(--muted-foreground)]">
              Photo uploads are currently paused by the Super Admin. You can
              still browse all uploaded trip photos below.
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  <MapPin className="h-3.5 w-3.5" /> Where was it taken?
                </Label>
                <div className="flex flex-wrap gap-2">
                  {DESTINATION_TAGS.map((spot) => (
                    <button
                      key={spot}
                      type="button"
                      onClick={() => setDestinationTag(spot)}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors min-h-9",
                        destinationTag === spot
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent shadow-sm"
                          : "border-[var(--border)] bg-white/70 dark:bg-slate-900/50 hover:bg-sky-50 dark:hover:bg-slate-800"
                      )}
                    >
                      {spot}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="photo-caption">Caption (Optional)</Label>
                  <Input
                    id="photo-caption"
                    placeholder="e.g. Fresh snowfall near Atal Tunnel!"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    disabled={uploading}
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-white/60 dark:bg-slate-900/50 px-4 py-2.5">
                  <div className="pr-3">
                    <p className="text-xs font-semibold flex items-center gap-1">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      Fast Mountain Upload
                    </p>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Auto-compresses large photos for slow 4G
                    </p>
                  </div>
                  <Switch
                    checked={fastCompress}
                    onCheckedChange={setFastCompress}
                    disabled={uploading}
                  />
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileSelection}
                className="hidden"
                disabled={uploading}
              />

              <Button
                type="button"
                size="lg"
                className="w-full sm:w-auto min-h-12"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {uploadProgressText || "Uploading to Google Drive..."}
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4" />
                    Select &amp; Upload Photos
                  </>
                )}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {/* Member Subfolders & Spot Filter */}
      <div className="space-y-3">
        {data.folders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mr-1">
              Travelers:
            </span>
            <Button
              size="sm"
              variant={folderFilter === "ALL" ? "default" : "outline"}
              onClick={() => setFolderFilter("ALL")}
            >
              All ({data.photos.length})
            </Button>
            {data.folders.map((folder) => (
              <div key={folder.id} className="inline-flex items-center gap-1">
                <Button
                  size="sm"
                  variant={
                    folderFilter === folder.driveFolderId
                      ? "default"
                      : "outline"
                  }
                  onClick={() => setFolderFilter(folder.driveFolderId)}
                >
                  <User className="h-3.5 w-3.5" />
                  {folder.folderName} ({folder.photoCount})
                </Button>
                {folder.driveFolderUrl && (
                  <Button
                    asChild
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    title={`Open ${folder.folderName}'s Drive folder`}
                  >
                    <a
                      href={folder.driveFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] mr-1">
            Spot:
          </span>
          <button
            type="button"
            onClick={() => setSpotFilter("ALL")}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium border",
              spotFilter === "ALL"
                ? "bg-sky-600 text-white border-transparent"
                : "border-[var(--border)] bg-white/60 dark:bg-slate-900/50"
            )}
          >
            All Spots
          </button>
          {DESTINATION_TAGS.map((spot) => (
            <button
              key={spot}
              type="button"
              onClick={() => setSpotFilter(spot)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium border",
                spotFilter === spot
                  ? "bg-sky-600 text-white border-transparent"
                  : "border-[var(--border)] bg-white/60 dark:bg-slate-900/50"
              )}
            >
              {spot}
            </button>
          ))}
        </div>
      </div>

      {/* Gallery Grid */}
      {filteredPhotos.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Camera className="h-9 w-9 text-sky-500 mx-auto" />
          <p className="text-base font-bold">No photos match this filter yet</p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {data.photos.length === 0
              ? "Be the first traveler to drop snow photos into your Drive folder!"
              : "Try switching the traveler or spot filter above."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {filteredPhotos.map((photo) => {
            const canDelete =
              isSuperAdmin ||
              (currentMemberId !== null &&
                photo.uploadedByMemberId === currentMemberId);

            return (
              <Card
                key={photo.id}
                className="overflow-hidden flex flex-col group"
              >
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(photo)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900 focus:outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.imageUrl}
                    alt={`${photo.fileName} by ${photo.uploaderName}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute top-2 left-2 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    {photo.destinationTag}
                  </span>
                </button>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <Badge variant="secondary" className="text-[11px] truncate">
                        Captured by {photo.uploaderName}
                      </Badge>
                    </div>
                    {photo.caption && (
                      <p className="text-xs text-[var(--foreground)] mt-1.5 line-clamp-2">
                        {photo.caption}
                      </p>
                    )}
                    <p className="text-[10px] text-[var(--muted-foreground)] mt-1 truncate">
                      {photo.fileName} • {formatFileSize(photo.sizeBytes)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--border)]">
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                    >
                      <a
                        href={photo.driveWebViewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Drive
                      </a>
                    </Button>
                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Delete ${photo.fileName}`}
                        onClick={() => setDeleteTarget(photo)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Lightbox Preview Dialog */}
      <Dialog
        open={Boolean(previewPhoto)}
        onOpenChange={(open) => !open && setPreviewPhoto(null)}
      >
        <DialogContent className="max-w-3xl">
          {previewPhoto && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 flex-wrap">
                  <span>Captured by {previewPhoto.uploaderName}</span>
                  <Badge variant="secondary">
                    {previewPhoto.destinationTag}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  {previewPhoto.caption || previewPhoto.fileName} •{" "}
                  {new Date(previewPhoto.createdAt).toLocaleString()}
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-xl bg-slate-950/90 max-h-[65vh] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewPhoto.imageUrl}
                  alt={previewPhoto.fileName}
                  className="max-h-[65vh] w-auto object-contain"
                />
              </div>

              <DialogFooter>
                <Button asChild variant="outline">
                  <a
                    href={previewPhoto.driveWebViewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open Original in Google Drive
                  </a>
                </Button>
                <Button onClick={() => setPreviewPhoto(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove photo?</DialogTitle>
            <DialogDescription>
              This removes <strong>{deleteTarget?.fileName}</strong> from both
              the trip gallery and Google Drive.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeletePhoto}
              disabled={deleting}
            >
              {deleting ? "Removing..." : "Delete Photo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
