"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Path,
} from "react-hook-form";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FormPage, FormPageCard } from "@/components/shared/form-page";
import { FileField, ImageField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PasswordInput } from "@/components/ui/password-input";
import { Radio } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { DEFAULT_PASSWORD } from "@/features/auth/schemas";
import { GENDER_LABEL, GENDERS } from "@/features/students/students/rules";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";
import { recordMessages } from "@/lib/record";
import { STAFF_NOUNS, STAFF_PATH } from "../../entities";
import {
  documentField,
  MARITAL_STATUS_LABEL,
  MARITAL_STATUSES,
  STAFF_MESSAGES,
  STAFF_ROLE_LABEL,
  STAFF_ROLES,
  STAFF_TEXT_FIELDS,
  type StaffTextField,
} from "../rules";
import {
  STAFF_FORM_FIELDS,
  staffSchema,
  toStaffFormData,
  type StaffFormOptions,
  type StaffInput,
  type StaffRecord,
  type StaffValues,
} from "../schemas";

// A-48 Create Staff and Edit Staff (Staff Add 2.png): Basic Information,
// Contact Information, Account Information (added: PRD §3.5, OQ-23), then
// Upload Documents. "+ Import" is not built yet. "Genders" is labelled
// "Gender" (PRD §10.3); "Roles", "Designations" and "Departments" stay as
// designed. On edit the password is not part of the form.

type StaffFormProps = {
  /** The teacher being edited, or null on the Create page. */
  staff: StaffRecord | null;
  options: StaffFormOptions;
  /** createStaff, or updateStaff bound to the teacher's user id. */
  save: (formData: FormData) => Promise<ActionResult<{ userId: string }>>;
};

const M = STAFF_MESSAGES;
const LIST = STAFF_PATH.staff;
const GRID = "grid gap-x-6 gap-y-5 md:grid-cols-2 lg:grid-cols-4";
const WIDE = "md:col-span-2";
const ROW = "grid gap-x-4 gap-y-3 md:grid-cols-[1fr_1fr_auto]";
const BLANK_DOCUMENT = { name: "", file: undefined };

const EMPTY: StaffInput = {
  staffCode: "",
  role: "TEACHER",
  designationId: "",
  departmentId: "",
  firstName: "",
  lastName: "",
  fatherName: "",
  motherName: "",
  gender: "",
  dateOfBirth: "",
  joiningDate: "",
  // Staff Add 2.png shows Unmarried chosen.
  maritalStatus: "UNMARRIED",
  status: "ACTIVE",
  image: undefined,
  removeImage: false,
  email: "",
  phone: "",
  emergencyContact: "",
  basicSalary: "",
  currentAddress: "",
  permanentAddress: "",
  passwordMode: "DEFAULT",
  password: "",
  confirmPassword: "",
  // The design starts with no document rows: "+ Add" adds one.
  documents: [],
  removeDocumentIds: [],
};

function idText(id: number | null): string {
  return id === null ? "" : String(id);
}

function defaultsOf(staff: StaffRecord | null): StaffInput {
  if (!staff) return EMPTY;
  const text = (value: string | null) => value ?? "";
  return {
    ...EMPTY,
    staffCode: staff.staffCode,
    // A teacher made by the seed starts on "Select Designation" and
    // "Select Department": saving asks for them.
    designationId: idText(staff.designationId),
    departmentId: idText(staff.departmentId),
    firstName: staff.firstName,
    lastName: text(staff.lastName),
    fatherName: text(staff.fatherName),
    motherName: text(staff.motherName),
    gender: staff.gender ?? "",
    dateOfBirth: staff.dateOfBirth,
    joiningDate: text(staff.joiningDate),
    maritalStatus: staff.maritalStatus ?? EMPTY.maritalStatus,
    status: staff.status,
    email: staff.email,
    phone: text(staff.phone),
    emergencyContact: text(staff.emergencyContact),
    basicSalary: staff.basicSalary,
    currentAddress: text(staff.currentAddress),
    permanentAddress: text(staff.permanentAddress),
  };
}

type Field = Path<StaffInput>;

/** Every field a message can go under, in the order focus looks for one. */
function fieldsOf(documentRows: number): Field[] {
  const rows = Array.from({ length: documentRows }, (_, index) => [
    documentField(index, "name"),
    documentField(index, "file"),
  ]).flat();
  return [...STAFF_FORM_FIELDS, ...rows];
}

type TextOptions = Pick<
  ComponentProps<"input">,
  "type" | "inputMode" | "autoComplete"
> & { required?: boolean; className?: string };

export function StaffForm({ staff, options, save }: StaffFormProps) {
  const m = recordMessages(STAFF_NOUNS);
  const router = useRouter();
  const editing = staff !== null;
  const today = todayAtSchool();
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<StaffInput, unknown, StaffValues>({
    resolver: zodResolver(staffSchema(editing ? "edit" : "create")),
    defaultValues: defaultsOf(staff),
  });
  const documentRows = useFieldArray({ control, name: "documents" });
  const [email, passwordMode, removeImage] = useWatch({
    control,
    name: ["email", "passwordMode", "removeImage"],
  });
  const removedDocuments = useWatch({ control, name: "removeDocumentIds" });

  async function onValid(values: StaffValues): Promise<void> {
    try {
      const result = await save(toStaffFormData(values));
      if (result.ok) {
        toast.success(editing ? m.updated : m.created);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (
        showFieldErrors(
          result.fieldErrors,
          fieldsOf(documentRows.fields.length),
          setError,
        )
      ) {
        return;
      }
      toast.error(result.error);
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(LIST);
      }
    } catch {
      // The request itself failed (offline, server down, too large).
      toast.error(M.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));

  function text(
    name: StaffTextField,
    placeholder: string,
    { required = false, type = "text", className, ...input }: TextOptions = {},
  ) {
    return (
      <div className={className}>
        <FormField
          id={name}
          label={STAFF_TEXT_FIELDS[name].label}
          required={required}
          error={errors[name]?.message}
        >
          {(field) => (
            <TextInput
              {...field}
              {...register(name)}
              type={type}
              autoComplete="off"
              placeholder={placeholder}
              {...input}
            />
          )}
        </FormField>
      </div>
    );
  }

  function date(
    name: "dateOfBirth" | "joiningDate",
    label: string,
    required: boolean,
  ) {
    return (
      <FormField
        id={name}
        label={label}
        required={required}
        error={errors[name]?.message}
      >
        {(field) => (
          <TextInput
            {...field}
            {...register(name)}
            type="date"
            min="1900-01-02"
            // A date of birth is in the past; a joining date may be ahead.
            max={name === "dateOfBirth" ? today : undefined}
          />
        )}
      </FormField>
    );
  }

  function choice(
    name: "designationId" | "departmentId",
    label: string,
    placeholder: string,
    choices: StaffFormOptions["designations"],
    none: string,
  ) {
    return (
      <FormField
        id={name}
        label={label}
        required
        error={errors[name]?.message}
        hint={choices.length === 0 ? none : undefined}
      >
        {(field) => (
          <Select {...field} {...register(name)}>
            <option value="">{placeholder}</option>
            {choices.map((option) => (
              <option key={option.id} value={String(option.id)}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
    );
  }

  const savedDocuments =
    staff?.documents.filter(
      (document) => !removedDocuments.includes(document.id),
    ) ?? [];
  // A message about the documents as a whole (how many, how large).
  const documentsError =
    errors.documents?.message ?? errors.documents?.root?.message;
  const noDocuments =
    savedDocuments.length === 0 && documentRows.fields.length === 0;

  return (
    <FormPage
      title={editing ? "Edit Staff" : "Create Staff"}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: "Staff", href: LIST },
        { label: editing ? "Edit" : "Add New" },
      ]}
      actions={
        editing ? undefined : (
          <Button size="lg" unavailable icon={<Icon icon={Plus} size={16} />}>
            Import
          </Button>
        )
      }
      cancelHref={LIST}
      submitLabel={editing ? "Update" : "Submit"}
      savingLabel={editing ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <FormPageCard title="Basic Information">
        <div className={GRID}>
          {text("staffCode", "Enter Staff Id", { required: true })}
          <FormField
            id="role"
            label="Roles"
            required
            error={errors.role?.message}
          >
            {(field) => (
              <Select {...field} {...register("role")}>
                <option value="">Select Role</option>
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {STAFF_ROLE_LABEL[role]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {choice(
            "designationId",
            "Designations",
            "Select Designation",
            options.designations,
            M.noDesignations,
          )}
          {choice(
            "departmentId",
            "Departments",
            "Select Department",
            options.departments,
            M.noDepartments,
          )}
          {text("firstName", "Enter First Name", { required: true })}
          {text("lastName", "Enter Last Name")}
          {text("fatherName", "Enter Father Name")}
          {text("motherName", "Enter Mother Name")}
          <FormField
            id="gender"
            label="Gender"
            required
            error={errors.gender?.message}
          >
            {(field) => (
              <Select {...field} {...register("gender")}>
                <option value="">Select Gender</option>
                {GENDERS.map((value) => (
                  <option key={value} value={value}>
                    {GENDER_LABEL[value]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {date("dateOfBirth", "Date Of Birth", true)}
          {date("joiningDate", "Joining Date", false)}
          <FormField
            id="maritalStatus"
            label="Marital Status"
            error={errors.maritalStatus?.message}
          >
            {(field) => (
              <Select {...field} {...register("maritalStatus")}>
                {MARITAL_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {MARITAL_STATUS_LABEL[value]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField
            id="status"
            label="Status"
            required
            error={errors.status?.message}
          >
            {(field) => (
              <Select {...field} {...register("status")}>
                <StatusOptions />
              </Select>
            )}
          </FormField>
          <FormField
            id="image"
            label="Image (95 × 95 px)"
            error={errors.image?.message}
          >
            {(field) => (
              <Controller
                control={control}
                name="image"
                render={({ field: { value, onChange, onBlur } }) => (
                  <ImageField
                    {...field}
                    name="image"
                    label="Image"
                    value={value}
                    onChange={(file) => {
                      onChange(file);
                      // Quick feedback; the server checks the file again.
                      void trigger(["image", "documents"]);
                    }}
                    onBlur={onBlur}
                    currentSrc={
                      staff?.image && !removeImage
                        ? fileUrl(staff.image.id)
                        : null
                    }
                    currentName={
                      staff?.image && !removeImage ? staff.image.name : null
                    }
                    onRemove={() => {
                      onChange(undefined);
                      if (staff?.image) setValue("removeImage", true);
                      void trigger(["image", "documents"]);
                    }}
                  />
                )}
              />
            )}
          </FormField>
        </div>
      </FormPageCard>

      <FormPageCard title="Contact Information">
        <div className={GRID}>
          {text("email", "Enter Your Email", {
            required: true,
            type: "email",
            inputMode: "email",
          })}
          {text("phone", "Enter Phone", {
            required: true,
            type: "tel",
            inputMode: "tel",
          })}
          {text("emergencyContact", "Enter Emergency Contact", {
            type: "tel",
            inputMode: "tel",
          })}
          <FormField
            id="basicSalary"
            label="Basic Salary"
            required
            error={errors.basicSalary?.message}
          >
            {(field) => (
              <TextInput
                {...field}
                {...register("basicSalary")}
                inputMode="decimal"
                autoComplete="off"
                placeholder="Enter Basic Salary"
              />
            )}
          </FormField>
          {text("currentAddress", "Enter Current Address", {
            className: WIDE,
          })}
          {text("permanentAddress", "Enter Permanent Address", {
            className: WIDE,
          })}
        </div>
      </FormPageCard>

      <FormPageCard title="Account Information">
        <div className={GRID}>
          <FormField
            id="loginEmail"
            label="Login Email"
            hint={editing ? M.passwordNotChanged : undefined}
          >
            {(field) => (
              <TextInput
                {...field}
                type="email"
                value={email ?? ""}
                placeholder="Login Email"
                readOnly
                disabled
              />
            )}
          </FormField>
          {editing ? null : (
            <>
              <FormFieldset
                id="passwordMode"
                legend="Password"
                error={errors.passwordMode?.message}
              >
                <div className="flex flex-col">
                  <Radio
                    value="DEFAULT"
                    label={`Default Password (${DEFAULT_PASSWORD})`}
                    {...register("passwordMode")}
                  />
                  <Radio
                    value="CUSTOM"
                    label="Custom Password"
                    {...register("passwordMode")}
                  />
                </div>
              </FormFieldset>
              {passwordMode === "CUSTOM" ? (
                <>
                  <FormField
                    id="password"
                    label="Password"
                    required
                    error={errors.password?.message}
                  >
                    {(field) => (
                      <PasswordInput
                        {...field}
                        {...register("password")}
                        autoComplete="new-password"
                        placeholder="Password"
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
                      />
                    )}
                  </FormField>
                </>
              ) : null}
            </>
          )}
        </div>
      </FormPageCard>

      <FormPageCard
        title="Upload Documents"
        action={
          <Button
            type="button"
            icon={<Icon icon={Plus} size={16} />}
            onClick={() => documentRows.append(BLANK_DOCUMENT)}
          >
            Add
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {documentsError ? (
            <p
              id="documents-error"
              role="alert"
              className="text-xs text-danger-text"
            >
              {documentsError}
            </p>
          ) : null}
          {noDocuments ? (
            // Staff Add 2.png: the empty table's header.
            <div
              aria-hidden="true"
              className="grid grid-cols-[1fr_1fr_auto] border-b border-border bg-muted text-sm font-medium text-muted-foreground"
            >
              <span className="border-r border-border px-4 py-3">Name</span>
              <span className="border-r border-border px-4 py-3">Document</span>
              <span className="px-4 py-3 text-right">Action</span>
            </div>
          ) : null}
          {savedDocuments.length > 0 ? (
            <ul aria-label="Saved documents" className="flex flex-col gap-4">
              {savedDocuments.map((document) => (
                <li key={document.id} className={`${ROW} items-end`}>
                  <FormField id={`saved-${document.id}-name`} label="Name">
                    {(field) => (
                      <TextInput
                        {...field}
                        value={document.name}
                        readOnly
                        disabled
                      />
                    )}
                  </FormField>
                  <FormField id={`saved-${document.id}-file`} label="Document">
                    {(field) => (
                      <FileField
                        {...field}
                        kind="document"
                        name={`saved-${document.id}`}
                        label={document.name}
                        value={undefined}
                        // A saved document is replaced by removing it and
                        // adding a new row.
                        readOnly
                        onChange={() => undefined}
                        currentName={document.file.name}
                        currentHref={fileUrl(document.file.id)}
                      />
                    )}
                  </FormField>
                  <RemoveButton
                    label={`Remove document ${document.name}`}
                    onClick={() =>
                      setValue("removeDocumentIds", [
                        ...removedDocuments,
                        document.id,
                      ])
                    }
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {documentRows.fields.length > 0 ? (
            <ul aria-label="New documents" className="flex flex-col gap-4">
              {documentRows.fields.map((row, index) => {
                const rowErrors = errors.documents?.[index];
                return (
                  <li key={row.id} className={`${ROW} items-start`}>
                    <FormField
                      id={`documents-${index}-name`}
                      label="Name"
                      required
                      error={rowErrors?.name?.message}
                    >
                      {(field) => (
                        <TextInput
                          {...field}
                          {...register(`documents.${index}.name`)}
                          autoComplete="off"
                          placeholder="Enter Name"
                        />
                      )}
                    </FormField>
                    <FormField
                      id={`documents-${index}-file`}
                      label="Document"
                      error={rowErrors?.file?.message}
                    >
                      {(field) => (
                        <Controller
                          control={control}
                          name={`documents.${index}.file`}
                          render={({ field: { value, onChange, onBlur } }) => (
                            <FileField
                              {...field}
                              kind="document"
                              name={`documents.${index}.file`}
                              label={`Document ${index + 1}`}
                              value={value}
                              onChange={(file) => {
                                onChange(file);
                                void trigger([
                                  `documents.${index}.file`,
                                  "documents",
                                ]);
                              }}
                              onBlur={onBlur}
                            />
                          )}
                        />
                      )}
                    </FormField>
                    <div className="md:pt-7">
                      <RemoveButton
                        label={`Remove document row ${index + 1}`}
                        onClick={() => documentRows.remove(index)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </FormPageCard>
    </FormPage>
  );
}

function RemoveButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-danger-text hover:bg-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Icon icon={Trash2} size={16} />
    </button>
  );
}
