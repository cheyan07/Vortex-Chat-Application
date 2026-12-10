import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const idempotencyKeyRegex = /^[a-zA-Z0-9_-]{8,100}$/;

const requiredString = (label) => ({
  error: (iss) =>
    iss.input === undefined ? `${label} is required` : `${label} must be text`,
});

export const objectIdSchema = z
  .string({ error: "Invalid ObjectId format" })
  .regex(objectIdRegex, "Invalid ObjectId format");

const emojiStringSchema = z
  .string(requiredString("Emoji"))
  .trim()
  .min(1, "Emoji cannot be empty")
  .max(16, "Invalid emoji length");

export const registerSchema = z
  .object({
    fullName: z
      .string(requiredString("Full name"))
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(50, "Full name cannot exceed 50 characters"),
    userName: z
      .string(requiredString("Username"))
      .trim()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username cannot exceed 30 characters")
      .regex(
        /^[a-zA-Z0-9_]+$/,
        "Username can only contain alphanumeric characters and underscores",
      ),
    password: z
      .string(requiredString("Password"))
      .min(8, "Password must be at least 8 characters")
      .max(72, "Password cannot exceed 72 characters")
      .refine(
        (val) => Buffer.byteLength(val, "utf8") <= 72,
        "Password must not exceed 72 bytes",
      ),
    confirmPassword: z.string(requiredString("Confirm password")),
    gender: z.enum(["male", "female", "other"], {
      error: "Gender must be male, female, or other",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Password and Confirm Password do not match!",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  userName: z
    .string(requiredString("Username"))
    .trim()
    .min(1, "Username is required")
    .max(60, "Username is too long"),
  password: z
    .string(requiredString("Password"))
    .min(1, "Password is required")
    .max(128, "Password is too long"),
});

export const sendMessageSchema = z.object({
  message: z
    .string(requiredString("Message content"))
    .trim()
    .min(1, "Message cannot be empty")
    .max(5000, "Message cannot exceed 5000 characters"),
  idempotencyKey: z
    .string()
    .trim()
    .regex(
      idempotencyKeyRegex,
      "Idempotency key must be 8-100 alphanumeric, underscore, or hyphen characters",
    )
    .optional(),
});

export const reactionSchema = z.object({
  emoji: emojiStringSchema,
});

export const receiptMarkDeliveredSchema = z.object({
  messageIds: z.array(objectIdSchema).min(1).max(100),
});

export const receiptMarkReadSchema = z.object({
  conversationId: objectIdSchema.optional(),
  messageIds: z
    .array(objectIdSchema, {
      error: "messageIds must be an array of valid message IDs",
    })
    .min(1, "At least one message ID is required")
    .max(100, "Cannot acknowledge more than 100 messages at once"),
});

export const socketTypingSchema = z
  .object({
    conversationId: objectIdSchema.optional(),
    receiverId: objectIdSchema.optional(),
  })
  .refine((d) => Boolean(d.conversationId || d.receiverId));

export const socketAddReactionSchema = z.object({
  messageId: objectIdSchema,
  emoji: emojiStringSchema,
});

export const socketRemoveReactionSchema = z.object({
  messageId: objectIdSchema,
});

const safeHttpUrlSchema = z
  .string()
  .url("Must be a valid URL")
  .refine((val) => /^https?:\/\//i.test(val), "URL must use HTTP or HTTPS");

export const createGroupSchema = z.object({
  groupName: z
    .string(requiredString("Group name"))
    .trim()
    .min(2, "Group name must be at least 2 characters")
    .max(60, "Group name cannot exceed 60 characters"),
  groupDescription: z.string().trim().max(300).optional().default(""),
  members: z
    .array(objectIdSchema, {
      error: "Members must be an array of valid user IDs",
    })
    .min(1, "Group must have at least one additional member")
    .max(100, "Too many initial members"),
  groupPhoto: z.union([safeHttpUrlSchema, z.literal("")]).optional(),
});

export const updateGroupSchema = z.object({
  groupName: z.string().trim().min(2).max(60).optional(),
  groupDescription: z.string().trim().max(300).optional(),
  groupPhoto: z.union([safeHttpUrlSchema, z.literal("")]).optional(),
});

export const addMembersSchema = z.object({
  members: z
    .array(objectIdSchema, {
      error: "Members must be an array of valid user IDs",
    })
    .min(1, "Members array is required and must not be empty")
    .max(100, "Cannot add more than 100 members in one request"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["GROUP_ADMIN", "GROUP_MEMBER"], {
    error: "Role must be GROUP_ADMIN or GROUP_MEMBER",
  }),
});

export const updateVisibilitySchema = z.object({
  visibility: z.enum(["PRIVATE", "PUBLIC"], {
    error: "Visibility must be PRIVATE or PUBLIC",
  }),
});

const optionalPositiveInt = (label) =>
  z
    .string()
    .regex(/^\d+$/, `${label} must be a positive integer`)
    .transform(Number)
    .optional();

export const paginationQuerySchema = z.object({
  page: optionalPositiveInt("Page"),
  limit: optionalPositiveInt("Limit"),
  cursor: z.string().max(64).optional(),
  search: z.string().trim().max(100).optional(),
});

export const messageQuerySchema = z.object({
  cursor: objectIdSchema.optional(),
  afterCursor: objectIdSchema.optional(),
  limit: optionalPositiveInt("Limit"),
});

export const pendingDeliveriesQuerySchema = z.object({
  cursor: objectIdSchema.optional(),
  limit: optionalPositiveInt("Limit"),
});

/**
 * Middleware factory to validate request body, params, or query
 */
export const validate = ({ body, params, query }) => {
  return (req, res, next) => {
    try {
      if (body) {
        req.body = body.parse(req.body ?? {});
      }
      if (params) {
        const parsedParams = params.parse(req.params);
        Object.assign(req.params, parsedParams);
      }
      if (query) {
        req.validatedQuery = query.parse(req.query ?? {});
      }
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const issues = error.issues || [];
        const errorMessages = issues.map((e) => e.message);
        return res.status(400).json({
          success: false,
          message: errorMessages[0] || "Invalid request payload",
          errors: issues,
        });
      }
      return res.status(400).json({
        success: false,
        message: "Invalid request data",
      });
    }
  };
};

export const validateObjectIdParam = (paramName = "id") => {
  const schema = z.object({
    [paramName]: objectIdSchema,
  });
  return (req, res, next) => {
    try {
      schema.parse(req.params);
      next();
    } catch {
      return res.status(400).json({
        success: false,
        message: `Invalid ID in URL parameter '${paramName}'`,
      });
    }
  };
};
