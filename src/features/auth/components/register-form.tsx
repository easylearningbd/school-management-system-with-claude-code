"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { TextInput } from "@/components/ui/text-input";
import { AUTH_MESSAGES, registerProblem } from "@/features/auth/messages";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  PASSWORD_MIN,
  registerSchema,
  type RegisterInput,
  type RegisterValues,
} from "@/features/auth/schemas";
import { authClient } from "@/lib/auth-client";

export function RegisterForm() {
  const router = useRouter();
  const [alertTitle, setAlertTitle] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput, unknown, RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: RegisterValues) {
    setAlertTitle(null);
    try {
      // Every field goes to the server, which checks them with the same
      // schema. There is no role field: sign-up always creates a student.
      const { error } = await authClient.signUp.email({ ...values });
      if (error) {
        const problem = registerProblem(error);
        if (problem === "email-taken") {
          setError(
            "email",
            { message: AUTH_MESSAGES.emailTaken },
            { shouldFocus: true },
          );
        } else if (problem === "too-many-attempts") {
          setAlertTitle(AUTH_MESSAGES.tooManyAttempts);
        } else if (problem === "invalid") {
          setAlertTitle(error.message ?? AUTH_MESSAGES.registerFailed);
        } else {
          setAlertTitle(AUTH_MESSAGES.registerFailed);
        }
        return;
      }
      // Sign-up also signed the student in.
      setRedirecting(true);
      router.replace(DASHBOARD_PATH.student);
    } catch {
      setAlertTitle(AUTH_MESSAGES.registerFailed);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
    >
      {alertTitle ? <Alert tone="danger" title={alertTitle} /> : null}

      <FormField
        id="name"
        label="Full name"
        required
        error={errors.name?.message}
      >
        {(field) => (
          <TextInput
            {...field}
            {...register("name")}
            autoComplete="name"
            placeholder="e.g. Nafisa Karim"
          />
        )}
      </FormField>

      <FormField
        id="email"
        label="Email"
        required
        error={errors.email?.message}
      >
        {(field) => (
          <TextInput
            {...field}
            {...register("email")}
            type="email"
            autoComplete="email"
            placeholder="e.g. nafisa.karim@sunrise.school"
          />
        )}
      </FormField>

      <FormField
        id="password"
        label="Password"
        required
        error={errors.password?.message}
        hint={`At least ${PASSWORD_MIN} characters, with a letter and a number`}
      >
        {(field) => (
          <PasswordInput
            {...field}
            {...register("password")}
            autoComplete="new-password"
            placeholder="Create a password"
          />
        )}
      </FormField>

      <FormField
        id="confirmPassword"
        label="Confirm password"
        required
        error={errors.confirmPassword?.message}
      >
        {(field) => (
          <PasswordInput
            {...field}
            {...register("confirmPassword")}
            autoComplete="new-password"
            placeholder="Enter the password again"
          />
        )}
      </FormField>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        icon={
          <UserPlus
            className="size-4 flex-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        }
        loading={isSubmitting || redirecting}
        loadingText="Creating account…"
      >
        Create account
      </Button>
    </form>
  );
}
