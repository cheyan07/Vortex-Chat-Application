import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const objectIdSchema = z
  .string()
  .regex(objectIdRegex, "Invalid ObjectId format");

export const registerSchema = z
  .object({
    fullName: z
      .string({ required_error: "Full name is required" })
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(50, "Full name cannot exceed 50 characters"),
    userName: z
      .string({ required_error: "Username is required" })
      .trim()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username cannot exceed 30 characters")
      .regex(
        /^[a-zA-Z0-9_]+$/,
        "Username can only contain alphanumeric characters and underscores"
      ),
    password: z
      .string({ required_error: "Password is required" })
      .min(6, "Password must be at least 6 characters")
      .max(100, "Password is too long"),
    confirmPassword: z.string({
      required_error: "Confirm password is required",
    }),
    gender: z.enum(["male", "female", "other"], {
      errorMap: () => ({ message: "Gender must be male, female, or other" }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Password and Confirm Password do not match!",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  userName: z
    .string({ required_error: "Username is required" })
    .trim()
    .min(1, "Username is required"),
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required"),
});

export const sendMessageSchema = z.object({
  message: z
    .string({ required_error: "Message content is required" })
    .trim()
    .min(1, "Message cannot be empty")
    .max(5000, "Message cannot exceed 5000 characters"),
  idempotencyKey: z.string().max(100).optional(),
});

export const reactionSchema = z.object({
  emoji: z
    .string({ required_error: "Emoji is required" })
    .trim()
    .min(1, "Emoji cannot be empty")
    .max(10, "Invalid emoji length"),
});

export const createGroupSchema = z.object({
  groupName: z
    .string({ required_error: "Group name is required" })
    .trim()
    .min(2, "Group name must be at least 2 characters")
    .max(60, "Group name cannot exceed 60 characters"),
  groupDescription: z.string().trim().max(300).optional().default(""),
  members: z
    .array(objectIdSchema)
    .min(1, "Group must have at least one additional member"),
  groupPhoto: z.string().url().optional(),
});

export const updateGroupSchema = z.object({
  groupName: z.string().trim().min(2).max(60).optional(),
  groupDescription: z.string().trim().max(300).optional(),
  groupPhoto: z.string().url().optional(),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["GROUP_ADMIN", "GROUP_MEMBER"], {
    errorMap: () => ({ message: "Role must be GROUP_ADMIN or GROUP_MEMBER" }),
  }),
});

export const updateVisibilitySchema = z.object({
  visibility: z.enum(["PRIVATE", "PUBLIC"], {
    errorMap: () => ({ message: "Visibility must be PRIVATE or PUBLIC" }),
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

/**
 * Middleware factory to validate request body, params, or query
 */
export const validate = ({ body, params, query }) => {
  return (req, res, next) => {
    try {
      if (body) {
        req.body = body.parse(req.body);
      }
      if (params) {
        const parsedParams = params.parse(req.params);
        Object.assign(req.params, parsedParams);
      }
      if (query) {
        const parsedQuery = query.parse(req.query);
        try {
          req.query = parsedQuery;
        } catch {
          // Fallback if req.query is a getter in Express 5
          for (const key of Object.keys(req.query)) {
            delete req.query[key];
          }
          Object.assign(req.query, parsedQuery);
        }
      }
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const issues = error.errors || error.issues || [];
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
