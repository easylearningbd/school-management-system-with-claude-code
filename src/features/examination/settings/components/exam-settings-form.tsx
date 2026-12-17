"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Card, CardHeader } from "@/components/shared/card";
import { FormField } from "@/components/shared/form-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { recordMessages } from "@/lib/record";
import { updateExamSettings } from "../actions";
import {
  EXAM_SETTINGS_NOUNS,
  examSettingsSchema,
  type ExamSettingsInput,
  type ExamSettingsValues,
} from "../schemas";

// A-25 Examination Settings (Examination Settings 2.png): one card titled
// "Examination Settings", the pass mark in the left half, Update with a
// check icon at the bottom right. The form stays on the page after saving.

const FIELDS = ["passMark"] as const;
const m = recordMessages(EXAM_SETTINGS_NOUNS);

/** The saved pass mark, as text: "33", "33.5". */
export function ExamSettingsForm({ passMark }: { passMark: string }) {
  const titleId = useId();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExamSettingsInput, unknown, ExamSettingsValues>({
    resolver: zodResolver(examSettingsSchema),
    defaultValues: { passMark },
  });

  async function onValid(values: ExamSettingsValues): Promise<void> {
    try {
      const result = await updateExamSettings(values);
      if (result.ok) {
        toast.success(m.updated);
        // The field shows the value as saved: "40.00" becomes "40".
        if (result.data) reset(result.data);
        return;
      }
      if (showFieldErrors(result.fieldErrors, FIELDS, setError)) return;
      toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));

  return (
    <Card>
      <CardHeader title={EXAM_SETTINGS_NOUNS.title} titleId={titleId} />
      <form
        noValidate
        onSubmit={onSubmit}
        aria-labelledby={titleId}
        className="flex flex-col gap-6 p-6"
      >
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
          <FormField
            id="passMark"
            label="Average Pass Marks Percentage"
            required
            error={errors.passMark?.message}
          >
            {(field) => (
              <TextInput
                {...field}
                {...register("passMark")}
                autoComplete="off"
                inputMode="decimal"
              />
            )}
          </FormField>
        </div>
        <div className="flex justify-end">
          <Button
            type="submit"
            size="lg"
            icon={<Icon icon={SquareCheckBig} size={16} />}
            loading={isSubmitting}
            loadingText="Updating…"
          >
            Update
          </Button>
        </div>
      </form>
    </Card>
  );
}
