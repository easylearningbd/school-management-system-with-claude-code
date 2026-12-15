"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LogIn } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PasswordInput } from "@/components/ui/password-input";
import { TextInput } from "@/components/ui/text-input";
import {
  AUTH_MESSAGES,
  signInProblem,
  type SignInProblem,
} from "@/features/auth/messages";
import {
  isRole,
  PORTAL_HEADER,
  safeCallbackUrl,
  type Portal,
} from "@/features/auth/rules";
import {
  isEmailIdentifier,
  loginSchema,
  studentLoginSchema,
  type LoginInput,
  type LoginValues,
} from "@/features/auth/schemas";
import { authClient } from "@/lib/auth-client";

const COPY: Record<
  Portal,
  {
    emailLabel: string;
    emailPlaceholder: string;
    /** "email" checks the keyboard and autofill; a username is plain text. */
    inputType: "email" | "text";
    rememberLabel: string;
    footnote?: string;
  }
> = {
  student: {
    // Students sign in with their email or the username the school gave
    // them (PRD §3.1, OQ-24).
    emailLabel: "Email or username",
    emailPlaceholder: "e.g. nafisa.karim@sunrise.school",
    inputType: "text",
    rememberLabel: "Remember me",
    footnote:
      "Forgot your password? Ask your class teacher or the school office to reset it.",
  },
  staff: {
    // The design's label is kept; only email addresses are accepted for now.
    emailLabel: "Email or username",
    emailPlaceholder: "e.g. farzana.rahman@sunrise.school",
    inputType: "email",
    rememberLabel: "Remember me on this device",
  },
};

const PROBLEM_TITLE: Record<SignInProblem, string> = {
  "invalid-credentials": AUTH_MESSAGES.invalidCredentials,
  "account-inactive": AUTH_MESSAGES.accountInactive,
  "too-many-attempts": AUTH_MESSAGES.tooManyAttempts,
  unexpected: AUTH_MESSAGES.signInFailed,
};

type SignInFormProps = {
  portal: Portal;
  /** Page to return to; used only if it is inside the user's own area. */
  callbackUrl?: string;
};

export function SignInForm({ portal, callbackUrl }: SignInFormProps) {
  const copy = COPY[portal];
  const router = useRouter();
  const [problem, setProblem] = useState<SignInProblem | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput, unknown, LoginValues>({
    resolver: zodResolver(
      portal === "student" ? studentLoginSchema : loginSchema,
    ),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  async function onSubmit(values: LoginValues) {
    setProblem(null);
    // The server checks the account's role against this portal.
    const credentials = {
      password: values.password,
      rememberMe: values.rememberMe ?? false,
      fetchOptions: { headers: { [PORTAL_HEADER]: portal } },
    };
    try {
      const { data, error } =
        portal === "student" && !isEmailIdentifier(values.email)
          ? await authClient.signIn.username({
              ...credentials,
              username: values.email,
            })
          : await authClient.signIn.email({
              ...credentials,
              email: values.email,
            });
      if (error) {
        setProblem(signInProblem(error));
        return;
      }
      const role = data.user.role;
      if (!isRole(role)) {
        setProblem("unexpected");
        return;
      }
      setRedirecting(true);
      router.replace(safeCallbackUrl(callbackUrl, role));
    } catch {
      // Network failure: the request never got an answer.
      setProblem("unexpected");
    }
  }

  const credentialsRejected = problem === "invalid-credentials";

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
    >
      {problem ? (
        <Alert tone="danger" title={PROBLEM_TITLE[problem]}>
          {credentialsRejected ? AUTH_MESSAGES.invalidCredentialsHint : null}
        </Alert>
      ) : null}

      <FormField
        id="email"
        label={copy.emailLabel}
        required
        error={errors.email?.message}
        invalid={credentialsRejected}
      >
        {(field) => (
          <TextInput
            {...field}
            {...register("email")}
            type={copy.inputType}
            autoComplete="username"
            placeholder={copy.emailPlaceholder}
          />
        )}
      </FormField>

      <FormField
        id="password"
        label="Password"
        required
        error={errors.password?.message}
        invalid={credentialsRejected}
        labelAction={
          portal === "staff" ? (
            // Password reset is not built yet (out of scope), so the design's
            // link is shown disabled rather than leading to a missing page.
            <span
              aria-disabled="true"
              className="cursor-not-allowed text-sm font-medium text-link opacity-50"
            >
              Forgot password?
            </span>
          ) : null
        }
      >
        {(field) => (
          <PasswordInput
            {...field}
            {...register("password")}
            autoComplete="current-password"
            placeholder="Enter your password"
          />
        )}
      </FormField>

      <Checkbox label={copy.rememberLabel} {...register("rememberMe")} />

      <Button
        type="submit"
        size="lg"
        className="w-full"
        icon={
          <LogIn
            className="size-4 flex-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        }
        loading={isSubmitting || redirecting}
        loadingText="Signing in…"
      >
        Sign in
      </Button>

      {copy.footnote ? (
        <p className="text-center text-xs text-muted-foreground">
          {copy.footnote}
        </p>
      ) : null}
    </form>
  );
}
