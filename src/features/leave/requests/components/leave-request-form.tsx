"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ClassSectionSelect } from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { FileField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl, LEAVE_FILE_ACCEPT } from "@/lib/file-type";
import { recordMessages } from "@/lib/record";
import { LEAVE_PATH, LEAVE_REQUEST_NOUNS } from "../../entities";
import {
  LEAVE_DESCRIPTION_MAX,
  LEAVE_STATUS_INFO,
  LEAVE_STATUSES,
} from "../../rules";
import { toLeaveFormData } from "../../schemas";
import {
  type LeaveRequestForEdit,
  type LeaveRequestFormOptions,
  type LeaveRequestInput,
  leaveRequestSchema,
  type LeaveRequestValues,
} from "../schemas";

// A-42 Add Leave Request (Leave Request Add 2.png): one card in four
// columns: Select Role (Student only, shown), Select Class, Select
// Section, Select Student; Leave Type, Start Date, End Date, Select
// Status; Description and Attachment. The edit page (no design) is the
// same form, filled in.

const FIELDS = [
  "classId",
  "sectionId",
  "studentId",
  "leaveTypeId",
  "startDate",
  "endDate",
  "status",
  "description",
  "attachment",
] as const;

type LeaveRequestFormProps = {
  /** The request being edited, or null on the add page. */
  request: LeaveRequestForEdit | null;
  options: LeaveRequestFormOptions;
  /** createLeaveRequest, or updateLeaveRequest bound to the request's id. */
  save: (formData: FormData) => Promise<ActionResult<{ id: number }>>;
};

function defaultsOf(request: LeaveRequestForEdit | null): LeaveRequestInput {
  if (!request) {
    return {
      classId: "",
      sectionId: "",
      studentId: "",
      leaveTypeId: "",
      startDate: "",
      endDate: "",
      status: "PENDING",
      description: "",
      attachment: undefined,
      removeAttachment: false,
    };
  }
  return {
    classId: request.classId === null ? "" : String(request.classId),
    sectionId: request.sectionId === null ? "" : String(request.sectionId),
    studentId: String(request.studentId),
    leaveTypeId: String(request.leaveTypeId),
    startDate: request.startDate,
    endDate: request.endDate,
    status: request.status,
    description: request.description,
    attachment: undefined,
    removeAttachment: false,
  };
}

export function LeaveRequestForm({
  request,
  options,
  save,
}: LeaveRequestFormProps) {
  const m = recordMessages(LEAVE_REQUEST_NOUNS);
  const router = useRouter();
  const list = LEAVE_PATH.admin.requests;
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
  } = useForm<LeaveRequestInput, unknown, LeaveRequestValues>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: defaultsOf(request),
  });

  const classId = String(useWatch({ control, name: "classId" }) ?? "");
  const sectionId = String(useWatch({ control, name: "sectionId" }) ?? "");
  const removeAttachment =
    useWatch({ control, name: "removeAttachment" }) === true;
  const students = options.students[`${classId}-${sectionId}`] ?? [];

  async function onValid(values: LeaveRequestValues): Promise<void> {
    try {
      const result = await save(toLeaveFormData(values));
      if (result.ok) {
        toast.success(request ? m.updated : m.created);
        setLeaving(true);
        router.push(list);
        return;
      }
      if (showFieldErrors(result.fieldErrors, FIELDS, setError)) return;
      toast.error(result.error);
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(list);
      }
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const saved = request?.attachment ?? null;

  return (
    <FormPage
      title="Leave Request"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: "Leave Request", href: list },
        { label: request ? "Edit" : "Add New" },
      ]}
      cardTitle={request ? m.editTitle : m.addTitle}
      cancelHref={list}
      submitLabel={request ? "Update" : "Submit"}
      savingLabel={request ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        <FormField id="role" label="Select Role" required>
          {(field) => (
            // Only student leave exists (OQ-22): shown, never sent.
            <Select {...field} defaultValue="STUDENT" disabled>
              <option value="STUDENT">Student</option>
            </Select>
          )}
        </FormField>
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          classLabel="Select Class"
          sectionLabel="Select Section"
          choices={options.classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
          onPairChange={() => setValue("studentId", "")}
        />
        <FormField
          id="studentId"
          label="Select Student"
          required
          error={errors.studentId?.message}
        >
          {(field) => (
            <Controller
              control={control}
              name="studentId"
              render={({ field: student }) => (
                <SearchableSelect
                  {...field}
                  ref={student.ref}
                  name={student.name}
                  value={String(student.value ?? "")}
                  onChange={student.onChange}
                  onBlur={student.onBlur}
                  options={students}
                  placeholder="Select Student"
                  emptyText={
                    sectionId === ""
                      ? "Select a class and section first"
                      : "No student found"
                  }
                />
              )}
            />
          )}
        </FormField>

        <FormField
          id="leaveTypeId"
          label="Leave Type"
          required
          error={errors.leaveTypeId?.message}
        >
          {(field) => (
            <Select {...field} {...register("leaveTypeId")}>
              <option value="">Select Leave Type</option>
              {options.leaveTypes.map((type) => (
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
        <FormField
          id="status"
          label="Select Status"
          required
          error={errors.status?.message}
        >
          {(field) => (
            <Select {...field} {...register("status")}>
              <option value="">Select Status</option>
              {LEAVE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {LEAVE_STATUS_INFO[status].label}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <div className="grid gap-x-6 gap-y-5 md:col-span-2 lg:grid-cols-[2fr_1fr] xl:col-span-4">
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
                    currentName={
                      removeAttachment ? null : (saved?.name ?? null)
                    }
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
      </div>
    </FormPage>
  );
}
