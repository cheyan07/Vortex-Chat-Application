import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const requiredString = (label) => ({
  error: (iss) =>
    iss.input === undefined ? `${label} is required` : `${label} must be text`,
});

export const objectIdSchema = z
  .string({ error: "Invalid ObjectId format" })
  .regex(objectIdRegex, "Invalid ObjectId format");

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
        "Username can only contain alphanumeric characters and underscores"
      ),
    password: z
      .string(requiredString("Password"))
      .min(6, "Password must be at least 6 characters")
      .max(100, "Password is too long"),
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
    .min(1, "Username is required"),
  password: z
    .string(requiredString("Password"))
    .min(1, "Password is required"),
});

export const sendMessageSchema = z.object({
  message: z
    .string(requiredString("Message content"))
    .trim()
    .min(1, "Message cannot be empty")
    .max(5000, "Message cannot exceed 5000 characters"),
  idempotencyKey: z.string().max(100).optional(),
});

export const reactionSchema = z.object({
  emoji: z
    .string(requiredString("Emoji"))
    .trim()
    .min(1, "Emoji cannot be empty")
    .max(10, "Invalid emoji length"),
});

export const createGroupSchema = z.object({
  groupName: z
    .string(requiredString("Group name"))
    .trim()
    .min(2, "Group name must be at least 2 characters")
    .max(60, "Group name cannot exceed 60 characters"),
  groupDescription: z.string().trim().max(300).optional().default(""),
  members: z
    .array(objectIdSchema, { error: "Members must be an array of valid user IDs" })
    .min(1, "Group must have at least one additional member"),
  groupPhoto: z.union([z.string().url(), z.literal("")]).optional(),
});

export const updateGroupSchema = z.object({
  groupName: z.string().trim().min(2).max(60).optional(),
  groupDescription: z.string().trim().max(300).optional(),
  groupPhoto: z.union([z.string().url(), z.literal("")]).optional(),
});

export const addMembersSchema = z.object({
  members: z
    .array(objectIdSchema, { error: "Members must be an array of valid user IDs" })
    .min(1, "Members array is required and must not be empty"),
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

export const updateThemeSchema = z.object({
  theme: z.enum(["default", "cyberpunk", "ocean", "emerald", "sunset", "light"], {
    error: "Invalid theme selection",
  }),
});

export const paginationQuerySchema = z.object({
  page: z
    .string()
    .regex(/^\d+$/, "Page must be a positive integer")
    .transform(Number)
    .optional(),
  limit: z
    .string()
    .regex(/^\d+$/, "Limit must be a positive integer")
    .transform(Number)
    .optional(),
  cursor: z.string().optional(),
  search: z.string().trim().optional(),
});

export const messageQuerySchema = z.object({
  cursor: objectIdSchema.optional(),
  limit: z
    .string()
    .regex(/^\d+$/, "Limit must be a positive integer")
    .transform(Number)
    .optional(),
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
