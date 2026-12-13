import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { AUTH_MESSAGES } from "@/features/auth/messages";
import {
  isRole,
  PORTAL_HEADER,
  rolesAllowedToStartSession,
} from "@/features/auth/rules";
import {
  loginSchema,
  PASSWORD_MIN,
  registerSchema,
} from "@/features/auth/schemas";
import { prisma } from "@/lib/db";

// The answer Better Auth gives for a wrong email or password. A refused portal
// gets exactly the same answer, so it never reveals that a password was right.
function invalidCredentials(): APIError {
  return new APIError("UNAUTHORIZED", {
    message: AUTH_MESSAGES.invalidCredentials,
    code: "INVALID_EMAIL_OR_PASSWORD",
  });
}

function validationError(message: string | undefined): APIError {
  return new APIError("BAD_REQUEST", {
    message: message ?? "Check the highlighted fields.",
    code: "VALIDATION_ERROR",
  });
}

// Secret and base URL come from BETTER_AUTH_SECRET and BETTER_AUTH_URL.
export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "mysql",
    // Sign-up writes a user, an account and a session; all or nothing.
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN,
    requireEmailVerification: false,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "student",
        // Never read from the request: public sign-up can only ever create a
        // student. Admin and teacher accounts come from the seed.
        input: false,
      },
      // Profile fields. The public /update-user endpoint must not write them:
      // the profile server action validates and saves them.
      phone: { type: "string", required: false, input: false },
      dateOfBirth: { type: "date", required: false, input: false },
    },
  },
  hooks: {
    // The /api/auth endpoints are public, so the form rules are enforced here
    // too, with the same schemas the forms use.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email") {
        const parsed = loginSchema.safeParse(ctx.body);
        if (!parsed.success)
          throw validationError(parsed.error.issues[0]?.message);
        return;
      }
      if (ctx.path === "/sign-up/email") {
        const parsed = registerSchema.safeParse(ctx.body);
        if (!parsed.success)
          throw validationError(parsed.error.issues[0]?.message);
        // Save the trimmed name and email the form showed, not the raw input.
        return {
          context: {
            body: {
              ...ctx.body,
              name: parsed.data.name,
              email: parsed.data.email,
            },
          },
        };
      }
    }),
  },
  databaseHooks: {
    session: {
      create: {
        // Portal rule: /login is for students, /admin/login for admins and
        // teachers. This runs after the password check but before the session
        // exists, so a refused sign-in leaves no session row and no cookie.
        before: async (session, ctx) => {
          const user = ctx
            ? await ctx.context.internalAdapter.findUserById(session.userId)
            : null;
          const role: unknown = user
            ? (user as Record<string, unknown>).role
            : undefined;
          const portal =
            ctx?.headers?.get(PORTAL_HEADER) ??
            ctx?.request?.headers.get(PORTAL_HEADER);
          if (
            !isRole(role) ||
            !rolesAllowedToStartSession(ctx?.path, portal).includes(role)
          ) {
            throw invalidCredentials();
          }
        },
      },
    },
  },
  rateLimit: {
    // Better Auth only enables this in production by default; keep it on
    // everywhere so sign-in limits behave the same in development.
    enabled: true,
  },
  // Profile changes go only through the profile server actions, which apply
  // the form schemas and the per-account limit on wrong current passwords.
  // These are the public HTTP routes for the same changes; switching them off
  // leaves auth.api.changePassword working for the actions.
  disabledPaths: ["/change-password", "/update-user"],
  // nextCookies must stay last: it lets server actions set the session cookie.
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
