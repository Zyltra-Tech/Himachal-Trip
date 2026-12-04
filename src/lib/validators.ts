import { z } from "zod";

export const adminLoginSchema = z.object({
  accessKey: z.string().min(1, "Administrative access key is required"),
});

export const verifyAccessTokenSchema = z.object({
  token: z.string().trim().min(16, "Invalid private access token"),
});

export const createMemberSchema = z.object({
  tripId: z.string().uuid().optional(),
  displayName: z
    .string()
    .trim()
    .min(2, "Member name must be at least 2 characters")
    .max(50, "Member name must be 50 characters or fewer"),
  contactNote: z
    .string()
    .trim()
    .max(100, "Contact note must be 100 characters or fewer")
    .optional()
    .or(z.literal("")),
  role: z.enum(["MEMBER", "SUPER_ADMIN"]).default("MEMBER"),
});

export const updateMemberSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Member name must be at least 2 characters")
    .max(50)
    .optional(),
  contactNote: z.string().trim().max(100).optional().or(z.literal("")),
  role: z.enum(["MEMBER", "SUPER_ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "DEACTIVATED", "REMOVED"]).optional(),
});

export const categorySchema = z.object({
  tripId: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(60, "Category name must be 60 characters or fewer"),
  description: z
    .string()
    .trim()
    .max(240, "Description must be 240 characters or fewer")
    .optional()
    .or(z.literal("")),
  icon: z.string().trim().max(40).optional().or(z.literal("")),
});

export const checklistItemSchema = z.object({
  tripId: z.string().uuid().optional(),
  categoryId: z.string().uuid("Valid category is required"),
  name: z
    .string()
    .trim()
    .min(2, "Product name must be at least 2 characters")
    .max(80, "Product name must be 80 characters or fewer"),
  description: z
    .string()
    .trim()
    .max(240, "Description must be 240 characters or fewer")
    .optional()
    .or(z.literal("")),
  quantity: z
    .string()
    .trim()
    .max(40, "Quantity hint must be 40 characters or fewer")
    .optional()
    .or(z.literal("")),
  isEssential: z.boolean().optional().default(false),
});

export const updateChecklistItemSchema = checklistItemSchema.partial().extend({
  name: z
    .string()
    .trim()
    .min(2, "Product name must be at least 2 characters")
    .max(80, "Product name must be 80 characters or fewer")
    .optional(),
});

export const toggleCompletionSchema = z.object({
  tripId: z.string().uuid().optional(),
  itemId: z.string().uuid("Valid product ID is required"),
  memberId: z.string().uuid().optional(),
  isCompleted: z.boolean(),
});

export const updateTripSettingsSchema = z.object({
  name: z.string().trim().min(3).max(100).optional(),
  subtitle: z.string().trim().max(160).optional().or(z.literal("")),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  allowMemberCategoryCreate: z.boolean().optional(),
  allowMemberItemCreate: z.boolean().optional(),
  allowMemberItemEdit: z.boolean().optional(),
  allowMemberItemDelete: z.boolean().optional(),
});

export const updateAppSettingsSchema = z.object({
  siteName: z.string().trim().min(3).max(80).optional(),
  snowfallDefaultEnabled: z.boolean().optional(),
  realtimeSyncIntervalMs: z.number().int().min(5000).max(120000).optional(),
  maintenanceMode: z.boolean().optional(),
});
