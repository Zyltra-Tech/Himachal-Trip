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

export const createExpenseSchema = z.object({
  tripId: z.string().uuid().optional(),
  title: z
    .string()
    .trim()
    .min(2, "Expense title must be at least 2 characters")
    .max(100, "Expense title must be 100 characters or fewer"),
  category: z.string().trim().min(2).max(40).default("General"),
  amountRupees: z
    .number()
    .positive("Amount must be greater than ₹0")
    .max(10_000_000, "Amount is too large"),
  paidByMemberId: z.string().uuid("Select who paid for this expense"),
  splitMode: z.enum(["EQUAL", "EXACT"]).default("EQUAL"),
  participantMemberIds: z
    .array(z.string().uuid())
    .min(1, "Select at least one person to split with")
    .optional(),
  exactShares: z
    .array(
      z.object({
        memberId: z.string().uuid(),
        amountRupees: z.number().min(0),
      })
    )
    .optional(),
  notes: z.string().trim().max(240).optional().or(z.literal("")),
});

export const settleExpenseSchema = z.object({
  tripId: z.string().uuid().optional(),
  fromMemberId: z.string().uuid("Valid payer member ID is required"),
  toMemberId: z.string().uuid("Valid receiver member ID is required"),
  amountRupees: z
    .number()
    .positive("Settlement amount must be greater than ₹0")
    .max(10_000_000),
  note: z.string().trim().max(200).optional().or(z.literal("")),
});

export const toggleInstallmentSchema = z.object({
  tripId: z.string().uuid().optional(),
  installmentId: z.string().uuid("Valid installment ID is required"),
  isPaid: z.boolean(),
});

export const driveSettingsSchema = z.object({
  tripId: z.string().uuid().optional(),
  rootFolderName: z
    .string()
    .trim()
    .min(2, "Folder name must be at least 2 characters")
    .max(80, "Folder name must be 80 characters or fewer")
    .optional(),
  isPublicAccess: z.boolean().optional(),
  allowMemberUploads: z.boolean().optional(),
});

export const photoUploadMetaSchema = z.object({
  tripId: z.string().uuid().optional(),
  destinationTag: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .default("General"),
  caption: z.string().trim().max(200).optional().or(z.literal("")),
});

export const walletActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("TOP_UP"),
    tripId: z.string().uuid().optional(),
    title: z
      .string()
      .trim()
      .min(2, "Title must be at least 2 characters")
      .max(100),
    mode: z.enum(["PER_PERSON", "CUSTOM"]).default("PER_PERSON"),
    perPersonRupees: z.number().positive().max(1_000_000).optional(),
    participantMemberIds: z
      .array(z.string().uuid())
      .min(1, "Select at least one trip member")
      .optional(),
    contributorCount: z.number().int().min(1).max(100).optional(),
    amountRupees: z.number().positive().max(10_000_000).optional(),
    notes: z.string().trim().max(240).optional().or(z.literal("")),
  }),
  z.object({
    action: z.literal("DEDUCT"),
    tripId: z.string().uuid().optional(),
    title: z
      .string()
      .trim()
      .min(2, "Usage title must be at least 2 characters")
      .max(100),
    category: z.string().trim().min(2).max(40).default("Food"),
    amountRupees: z
      .number()
      .positive("Usage amount must be greater than ₹0")
      .max(10_000_000),
    notes: z.string().trim().max(240).optional().or(z.literal("")),
  }),
]);
