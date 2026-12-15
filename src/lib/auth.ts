import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { ACCOUNT_INACTIVE_CODE, AUTH_MESSAGES } from "@/features/auth/messages";
import {
  isRole,
  isValidUsername,
  PORTAL_HEADER,
  rolesAllowedToStartSession,
  USERNAME_MAX,
  USERNAME_MIN,
} from "@/features/auth/rules";
import {
  loginSchema,
  PASSWORD_MIN,
  registerSchema,
  usernameLoginSchema,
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

// BR-P6: an inactive student's account can't start a session. Checked after
// the portal, so a wrong portal still says only "invalid".
function accountInactive(): APIError {
  return new APIError("FORBIDDEN", {
    message: AUTH_MESSAGES.accountInactive,
    code: ACCOUNT_INACTIVE_CODE,
  });
}

/** Whether a student user's student record is set to Inactive. */
async function isInactiveStudent(userId: string): Promise<boolean> {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: { status: true },
  });
  // Self-registered students have no student record: they stay as they are.
  return student?.status === "INACTIVE";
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
      if (ctx.path === "/sign-in/username") {
        const parsed = usernameLoginSchema.safeParse(ctx.body);
        if (!parsed.success)
          throw validationError(parsed.error.issues[0]?.message);
        return;
      }
      if (ctx.path === "/sign-up/email") {
        const parsed = registerSchema.safeParse(ctx.body);
        if (!parsed.success)
          throw validationError(parsed.error.issues[0]?.message);
        // Usernames are given only by the admin's Student Create (BR-P4).
        // The username plugin would take one from a sign-up body; this hook
        // runs before the plugin's, so a body that brings one is refused.
        const body: unknown = ctx.body;
        if (
          typeof body === "object" &&
          body !== null &&
          ("username" in body || "displayUsername" in body)
        ) {
          throw validationError("Usernames are given by the school office.");
        }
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
          if (role === "student" && (await isInactiveStudent(session.userId))) {
            throw accountInactive();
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
  // /is-username-available would let anyone test which usernames exist, and
  // only the admin gives usernames, so it is off too.
  disabledPaths: ["/change-password", "/update-user", "/is-username-available"],
  // username: students also sign in with a username (PRD §3.1, OQ-24). Only
  // the admin's Student Create sets one; the plugin's checks match ours.
  // nextCookies must stay last: it lets server actions set the session cookie.
  plugins: [
    username({
      minUsernameLength: USERNAME_MIN,
      maxUsernameLength: USERNAME_MAX,
      usernameValidator: isValidUsername,
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
