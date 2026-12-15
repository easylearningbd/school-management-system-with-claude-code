"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/sonner";
import { changePassword } from "../actions";
import { PROFILE_MESSAGES as M } from "../messages";
import {
  changePasswordSchema,
  type ChangePasswordInput,
  type ChangePasswordValues,
} from "../schemas";

// The Update Password tab: docs/reference/screenshots/Admin Password Update.png.
// Current and New on the first row, Confirm below, Update at the bottom right.

const FIELDS = ["currentPassword", "newPassword", "confirmPassword"] as const;
const EMPTY: ChangePasswordInput = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

type ChangePasswordFormProps = {
  /** Where to go after a successful change; by default the form stays. */
  doneHref?: string;
};

export function ChangePasswordForm({ doneHref }: ChangePasswordFormProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput, unknown, ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  });

  async function onSubmit(values: ChangePasswordValues) {
    try {
      const result = await changePassword(values);
      if (result.ok) {
        toast.success(M.passwordUpdated);
        reset(EMPTY);
        if (doneHref) router.replace(doneHref);
        return;
      }
      const field = FIELDS.find((name) => result.fieldErrors?.[name]);
      if (!field) {
        toast.error(result.error);
        return;
      }
      for (const name of FIELDS) {
        const message = result.fieldErrors?.[name];
        if (message)
          setError(name, { message }, { shouldFocus: name === field });
      }
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.passwordUpdateFailed);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      aria-label="Update password"
      className="flex flex-col gap-6"
    >
      <div className="grid gap-x-7 gap-y-5 md:grid-cols-2">
        <FormField
          id="currentPassword"
          label="Current Password"
          required
          error={errors.currentPassword?.message}
        >
          {(field) => (
            <PasswordInput
              {...field}
              {...register("currentPassword")}
              autoComplete="current-password"
              placeholder="Current Password"
              toggleTone="primary"
            />
          )}
        </FormField>
        <FormField
          id="newPassword"
          label="New Password"
          required
          error={errors.newPassword?.message}
        >
          {(field) => (
            <PasswordInput
              {...field}
              {...register("newPassword")}
              autoComplete="new-password"
              placeholder="New Password"
              toggleTone="primary"
            />
          )}
        </FormField>
        <FormField
          id="confirmPassword"
          label="Confirm Password"
          required
          error={errors.confirmPassword?.message}
        >
          {(field) => (
            <PasswordInput
              {...field}
              {...register("confirmPassword")}
              autoComplete="new-password"
              placeholder="Confirm Password"
              toggleTone="primary"
            />
          )}
        </FormField>
      </div>
      <div className="flex justify-end">
        <Button
          type="submit"
          size="lg"
          loading={isSubmitting}
          loadingText="Updating…"
        >
          Update
        </Button>
      </div>
    </form>
  );
}
