"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { FileField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl, LEAVE_FILE_ACCEPT } from "@/lib/file-type";
import { LEAVE_PATH } from "../../entities";
import { LEAVE_DESCRIPTION_MAX, LEAVE_MESSAGES as M } from "../../rules";
import {
  type LeaveChoice,
  type MyLeaveRequestInput,
  myLeaveRequestSchema,
  type MyLeaveRequestValues,
  toLeaveFormData,
} from "../../schemas";
import type { MyLeaveRequest } from "../queries";

// S-08 Add Leave Request (Add Leave Request 2.png): Leave Type, Start Date
// and End Date; Description and Attachment. No status, class or student:
// the request is the signed-in student's and starts Pending. A Pending
// request opens in the same form to be changed.

const FIELDS = [
  "leaveTypeId",
  "startDate",
  "endDate",
  "description",
  "attachment",
] as const;

type MyLeaveFormProps = {
  /** The Pending request being changed, or null on the add page. */
  request: MyLeaveRequest | null;
  leaveTypes: readonly LeaveChoice[];
  /** createMyLeaveRequest, or updateMyLeaveRequest bound to the id. */
  save: (formData: FormData) => Promise<ActionResult<{ id: number }>>;
};

function defaultsOf(request: MyLeaveRequest | null): MyLeaveRequestInput {
  return {
    leaveTypeId: request ? String(request.leaveTypeId) : "",
    startDate: request?.startDate ?? "",
    endDate: request?.endDate ?? "",
    description: request?.description ?? "",
    attachment: undefined,
    removeAttachment: false,
  };
}

export function MyLeaveForm({ request, leaveTypes, save }: MyLeaveFormProps) {
  const router = useRouter();
  const list = LEAVE_PATH.student.list;
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm<MyLeaveRequestInput, unknown, MyLeaveRequestValues>({
    resolver: zodResolver(myLeaveRequestSchema),
    defaultValues: defaultsOf(request),
  });
  const removeAttachment =
    useWatch({ control, name: "removeAttachment" }) === true;

  async function onValid(values: MyLeaveRequestValues): Promise<void> {
    try {
      const result = await save(toLeaveFormData(values));
      if (result.ok) {
        toast.success(request ? M.updated : M.submitted);
        setLeaving(true);
        router.push(list);
        return;
      }
      if (showFieldErrors(result.fieldErrors, FIELDS, setError)) return;
      toast.error(result.error);
      // Gone, or decided meanwhile: the page shows what it is now.
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(list);
      }
      if (result.code === "STALE") router.refresh();
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const saved = request?.attachment ?? null;
  const title = request ? "Edit Leave Request" : "Add Leave Request";

  return (
    <FormPage
      title={title}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.student },
        { label: "Leave Request", href: list },
        { label: request ? "Edit" : "Add New" },
      ]}
      cardTitle={title}
      cancelHref={list}
      submitLabel={request ? "Update" : "Submit"}
      savingLabel={request ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
        <FormField
          id="leaveTypeId"
          label="Leave Type"
          required
          error={errors.leaveTypeId?.message}
        >
          {(field) => (
            <Select {...field} {...register("leaveTypeId")}>
              <option value="">Select Leave Type</option>
              {leaveTypes.map((type) => (
                <option key={type.id} value={String(type.id)}>
                  {type.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="startDate"
          label="Start Date"
          required
          error={errors.startDate?.message}
        >
          {(field) => (
            <DateInput
              {...field}
              {...register("startDate")}
              placeholder="Select a date"
              pickerLabel="Choose the start date"
            />
          )}
        </FormField>
        <FormField
          id="endDate"
          label="End Date"
          required
          error={errors.endDate?.message}
        >
          {(field) => (
            <DateInput
              {...field}
              {...register("endDate")}
              placeholder="Select a date"
              pickerLabel="Choose the end date"
            />
          )}
        </FormField>

        <div className="md:col-span-2">
          <FormField
            id="description"
            label="Description"
            error={errors.description?.message}
          >
            {(field) => (
              <TextArea
                {...field}
                {...register("description")}
                rows={5}
                maxLength={LEAVE_DESCRIPTION_MAX}
              />
            )}
          </FormField>
        </div>
        <FormField
          id="attachment"
          label="Attachment"
          error={errors.attachment?.message}
          hint="PDF, JPG or PNG, up to 5 MB."
        >
          {(field) => (
            <Controller
              control={control}
              name="attachment"
              render={({ field: { value, onChange, onBlur } }) => (
                <FileField
                  {...field}
                  look="dropzone"
                  kind="document"
                  name="attachment"
                  label="Attachment"
                  accept={LEAVE_FILE_ACCEPT}
                  value={value}
                  onChange={(file) => {
                    onChange(file);
                    // Quick feedback; the server checks the file again.
                    void trigger("attachment");
                  }}
                  onBlur={onBlur}
                  currentName={removeAttachment ? null : (saved?.name ?? null)}
                  currentHref={
                    removeAttachment || !saved ? null : fileUrl(saved.id)
                  }
                  onRemove={() => {
                    onChange(undefined);
                    clearErrors("attachment");
                    if (saved) setValue("removeAttachment", true);
                  }}
                />
              )}
            />
          )}
        </FormField>
      </div>
    </FormPage>
  );
}
