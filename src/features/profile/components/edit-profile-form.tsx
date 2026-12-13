"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import type { Role } from "@/features/auth/rules";
import { updateProfile } from "../actions";
import { PROFILE_MESSAGES as M } from "../messages";
import { PROFILE_PATH } from "../rules";
import {
  profileSchema,
  type ProfileInput,
  type ProfileValues,
} from "../schemas";

// The My Profile tab in edit mode. Not designed: the details grid, with
// inputs styled like the password tab's and the same Update button.

type EditProfileFormProps = {
  role: Role;
  email: string;
  defaultValues: ProfileInput;
  /** The latest date the date picker offers (yesterday at the school). */
  maxDate: string;
};

const FIELDS = ["name", "phone", "dateOfBirth"] as const;

export function EditProfileForm({
  role,
  email,
  defaultValues,
  maxDate,
}: EditProfileFormProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileInput, unknown, ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues,
  });

  const leaveEditMode = () => router.replace(PROFILE_PATH[role]);

  async function onSubmit(values: ProfileValues) {
    try {
      const result = await updateProfile(values);
      if (result.ok) {
        toast.success(M.profileUpdated);
        leaveEditMode();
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
      toast.error(M.profileUpdateFailed);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      aria-label="Edit profile"
      className="flex flex-col gap-6"
    >
      <div className="grid gap-x-7 gap-y-5 md:grid-cols-2">
        <FormField id="name" label="Name" required error={errors.name?.message}>
          {(field) => (
            <TextInput
              {...field}
              {...register("name")}
              autoComplete="name"
              placeholder="Name"
            />
          )}
        </FormField>
        <FormField id="email" label="E Mail Address">
          {(field) => (
            <TextInput {...field} type="email" value={email} disabled />
          )}
        </FormField>
        <FormField id="phone" label="Phone" error={errors.phone?.message}>
          {(field) => (
            <TextInput
              {...field}
              {...register("phone")}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="Phone"
            />
          )}
        </FormField>
        <FormField
          id="dateOfBirth"
          label="Date Of Birth"
          error={errors.dateOfBirth?.message}
        >
          {(field) => (
            <TextInput
              {...field}
              {...register("dateOfBirth")}
              type="date"
              autoComplete="bday"
              min="1900-01-02"
              max={maxDate}
            />
          )}
        </FormField>
      </div>
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={isSubmitting}
          onClick={leaveEditMode}
        >
          Cancel
        </Button>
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
