"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentProps } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Path,
} from "react-hook-form";
import { ClassSectionSelect } from "@/components/shared/class-section-select";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FormPage, FormPageCard } from "@/components/shared/form-page";
import { FileField, ImageField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { SearchableSelect } from "@/components/shared/searchable-select";
import { StatusOptions } from "@/components/shared/status-options";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { PasswordInput } from "@/components/ui/password-input";
import { Radio } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";
import { recordMessages } from "@/lib/record";
import { STUDENT_NOUNS, STUDENTS_PATH } from "../../entities";
import { loadSiblings } from "../actions";
import {
  BLOOD_GROUPS,
  DEFAULT_PASSWORD,
  documentField,
  GENDER_LABEL,
  GENDERS,
  RELIGIONS,
  STUDENT_MESSAGES,
  STUDENT_TEXT_FIELDS,
  type StudentTextField,
} from "../rules";
import {
  STUDENT_FORM_FIELDS,
  studentSchema,
  toStudentFormData,
  type Sibling,
  type StudentFormOptions,
  type StudentInput,
  type StudentRecord,
  type StudentValues,
} from "../schemas";
import { StudentSiblings } from "./student-siblings";

// A-32 Student Create (Student Create 2.png) and Student Edit (Student
// Edit.png): Basic, Academic (Department first), Guardian (with the
// guardian's other students), Contact, Other and Account Information, then
// Upload Documents. "+ Import" is not built yet. On edit the username is
// shown but fixed, and the password is not part of the form.

type StudentFormProps = {
  /** The student being edited, or null on the Create page. */
  student: StudentRecord | null;
  options: StudentFormOptions;
  /** The saved guardian's other students (edit page). */
  initialSiblings: Sibling[];
  /** createStudent, or updateStudent bound to the student's id. */
  save: (formData: FormData) => Promise<ActionResult<{ id: number }>>;
};

const M = STUDENT_MESSAGES;
const LIST = STUDENTS_PATH.students;
const GRID = "grid gap-x-6 gap-y-5 md:grid-cols-2 lg:grid-cols-4";
const BLANK_DOCUMENT = { name: "", file: undefined };

const EMPTY: StudentInput = {
  admissionNo: "",
  rollNo: "",
  firstName: "",
  lastName: "",
  arabicName: "",
  dateOfBirth: "",
  gender: "",
  religion: "",
  bloodGroup: "",
  studentCategoryId: "",
  status: "ACTIVE",
  image: undefined,
  removeImage: false,
  departmentId: "",
  classId: "",
  sectionId: "",
  shiftId: "",
  admissionDate: "",
  attendedPreviously: false,
  previousSchoolInfo: "",
  previousSchoolFile: undefined,
  removePreviousSchoolFile: false,
  guardianId: "",
  mobile: "",
  email: "",
  residenceAddress: "",
  emergencyContact: "",
  placeOfBirth: "",
  nationality: "",
  cprNumber: "",
  spokenLanguage: "",
  idCertificate: "",
  healthStatus: "",
  rankInFamily: "1",
  siblingsCount: "0",
  username: "",
  passwordMode: "DEFAULT",
  password: "",
  confirmPassword: "",
  // The design starts with one empty row; an empty row is not saved.
  documents: [BLANK_DOCUMENT],
  removeDocumentIds: [],
};

function idText(id: number | null | undefined): string {
  return id == null ? "" : String(id);
}

function defaultsOf(student: StudentRecord | null): StudentInput {
  if (!student) return EMPTY;
  const text = (value: string | null) => value ?? "";
  return {
    ...EMPTY,
    admissionNo: student.admissionNo,
    rollNo: idText(student.enrollment?.rollNo),
    firstName: student.firstName,
    lastName: student.lastName,
    arabicName: text(student.arabicName),
    dateOfBirth: student.dateOfBirth,
    gender: student.gender ?? "",
    religion: RELIGIONS.find((value) => value === student.religion) ?? "",
    bloodGroup:
      BLOOD_GROUPS.find((value) => value === student.bloodGroup) ?? "",
    studentCategoryId: idText(student.studentCategoryId),
    status: student.status,
    // A student saved before departments existed starts on "Select
    // Department": saving asks for one.
    departmentId: idText(student.departmentId),
    classId: idText(student.enrollment?.classId),
    sectionId: idText(student.enrollment?.sectionId),
    shiftId: idText(student.enrollment?.shiftId),
    admissionDate: student.admissionDate,
    attendedPreviously: student.attendedPreviously,
    previousSchoolInfo: text(student.previousSchoolInfo),
    guardianId: String(student.guardianId),
    mobile: text(student.mobile),
    email: text(student.email),
    residenceAddress: text(student.residenceAddress),
    emergencyContact: text(student.emergencyContact),
    placeOfBirth: text(student.placeOfBirth),
    nationality: text(student.nationality),
    cprNumber: text(student.cprNumber),
    spokenLanguage: text(student.spokenLanguage),
    idCertificate: text(student.idCertificate),
    healthStatus: text(student.healthStatus),
    rankInFamily: String(student.rankInFamily),
    siblingsCount: String(student.siblingsCount),
    documents: [],
  };
}

type Field = Path<StudentInput>;

/** Every field a message can go under, in the order focus looks for one. */
function fieldsOf(documentRows: number): Field[] {
  const rows = Array.from({ length: documentRows }, (_, index) => [
    documentField(index, "name"),
    documentField(index, "file"),
  ]).flat();
  return [...STUDENT_FORM_FIELDS, ...rows];
}

type TextOptions = Pick<
  ComponentProps<"input">,
  "type" | "inputMode" | "autoComplete" | "dir" | "max"
> & { required?: boolean; placeholder?: string };

export function StudentForm({
  student,
  options,
  initialSiblings,
  save,
}: StudentFormProps) {
  const m = recordMessages(STUDENT_NOUNS);
  const router = useRouter();
  const editing = student !== null;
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
  } = useForm<StudentInput, unknown, StudentValues>({
    resolver: zodResolver(studentSchema(editing ? "edit" : "create")),
    defaultValues: defaultsOf(student),
  });
  const documentRows = useFieldArray({ control, name: "documents" });
  const [attendedPreviously, passwordMode, removeImage, removePrevious] =
    useWatch({
      control,
      name: [
        "attendedPreviously",
        "passwordMode",
        "removeImage",
        "removePreviousSchoolFile",
      ],
    });
  const removedDocuments = useWatch({ control, name: "removeDocumentIds" });

  // The chosen guardian's other students, loaded when the choice changes.
  const [siblings, setSiblings] = useState({
    guardianId: student ? String(student.guardianId) : "",
    list: initialSiblings,
    loading: false,
    error: null as string | null,
  });
  const siblingsRequest = useRef(0);

  async function showSiblingsOf(guardianId: string): Promise<void> {
    const request = ++siblingsRequest.current;
    if (guardianId === "") {
      setSiblings({ guardianId, list: [], loading: false, error: null });
      return;
    }
    setSiblings((current) => ({ ...current, guardianId, loading: true }));
    let next: { list: Sibling[]; error: string | null };
    try {
      const result = await loadSiblings(
        Number(guardianId),
        student?.id ?? null,
      );
      next = result.ok
        ? { list: result.data ?? [], error: null }
        : { list: [], error: result.error };
    } catch {
      next = { list: [], error: M.siblingsFailed };
    }
    // An older answer must not replace a newer choice's siblings.
    if (request === siblingsRequest.current) {
      setSiblings({ guardianId, ...next, loading: false });
    }
  }

  async function onValid(values: StudentValues): Promise<void> {
    try {
      const result = await save(toStudentFormData(values));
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
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));

  function text(
    name: StudentTextField,
    placeholder: string,
    { required = false, type = "text", ...input }: TextOptions = {},
  ) {
    return (
      <FormField
        id={name}
        label={STUDENT_TEXT_FIELDS[name].label}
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
    );
  }

  function number(
    name: "rollNo" | "rankInFamily" | "siblingsCount",
    label: string,
    placeholder: string,
    required = false,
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
            inputMode="numeric"
            autoComplete="off"
            placeholder={placeholder}
          />
        )}
      </FormField>
    );
  }

  function date(name: "dateOfBirth" | "admissionDate", label: string) {
    return (
      <FormField id={name} label={label} required error={errors[name]?.message}>
        {(field) => (
          <TextInput {...field} {...register(name)} type="date" max={today} />
        )}
      </FormField>
    );
  }

  function select(
    name:
      "gender" | "religion" | "bloodGroup" | "studentCategoryId" | "shiftId",
    label: string,
    placeholder: string,
    choices: readonly { value: string; label: string }[],
  ) {
    return (
      <FormField id={name} label={label} error={errors[name]?.message}>
        {(field) => (
          <Select {...field} {...register(name)}>
            <option value="">{placeholder}</option>
            {choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
    );
  }

  const listed = (values: readonly string[]) =>
    values.map((value) => ({ value, label: value }));
  const fromChoices = (choices: readonly { id: number; label: string }[]) =>
    choices.map((choice) => ({
      value: String(choice.id),
      label: choice.label,
    }));
  const savedDocuments =
    student?.documents.filter(
      (document) => !removedDocuments.includes(document.id),
    ) ?? [];
  // A message about the documents as a whole (how many, how large).
  const documentsError =
    errors.documents?.message ?? errors.documents?.root?.message;

  return (
    <FormPage
      title={editing ? "Student Edit" : "Student Create"}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: "Student List", href: LIST },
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
          {text("admissionNo", "Enter Admission No", { required: true })}
          {number("rollNo", "Roll No", "Enter Roll No", true)}
          {text("firstName", "Enter First Name", { required: true })}
          {text("lastName", "Enter Last Name", { required: true })}
          {text("arabicName", "Arabic Name", { dir: "auto" })}
          {date("dateOfBirth", "Date Of Birth")}
          {select(
            "gender",
            "Gender",
            "Select Gender",
            GENDERS.map((value) => ({ value, label: GENDER_LABEL[value] })),
          )}
          {select("religion", "Religion", "Select Religion", listed(RELIGIONS))}
          {select("bloodGroup", "Blood", "Select Blood", listed(BLOOD_GROUPS))}
          {select(
            "studentCategoryId",
            "Category",
            "Select Category",
            fromChoices(options.categories),
          )}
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
            label="Image (100 X 100 Px)"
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
                      student?.image && !removeImage
                        ? fileUrl(student.image.id)
                        : null
                    }
                    currentName={
                      student?.image && !removeImage ? student.image.name : null
                    }
                    onRemove={() => {
                      onChange(undefined);
                      if (student?.image) setValue("removeImage", true);
                      void trigger(["image", "documents"]);
                    }}
                  />
                )}
              />
            )}
          </FormField>
        </div>
      </FormPageCard>

      <FormPageCard title="Academic Information">
        <div className={GRID}>
          <FormField
            id="departmentId"
            label="Department"
            required
            error={errors.departmentId?.message}
            hint={
              options.departments.length === 0 ? M.noDepartments : undefined
            }
          >
            {(field) => (
              <Select {...field} {...register("departmentId")}>
                <option value="">Select Department</option>
                {options.departments.map((choice) => (
                  <option key={choice.id} value={String(choice.id)}>
                    {choice.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <ClassSectionSelect
            control={control}
            classField="classId"
            sectionField="sectionId"
            choices={options.classes}
            classError={errors.classId?.message}
            sectionError={errors.sectionId?.message}
          />
          {select(
            "shiftId",
            "Shift",
            "Select Shift",
            fromChoices(options.shifts),
          )}
          {date("admissionDate", "Admission Date")}
          <div className="flex items-end lg:col-span-3">
            <Checkbox
              label="Attend School Previously"
              {...register("attendedPreviously", {
                // Unticked: a chosen file is not sent, nor checked unseen.
                onChange: (event: { target: { checked: boolean } }) => {
                  if (!event.target.checked) {
                    setValue("previousSchoolFile", undefined);
                  }
                },
              })}
            />
          </div>
          {attendedPreviously ? (
            <>
              <div className="md:col-span-2">
                <FormField
                  id="previousSchoolInfo"
                  label={STUDENT_TEXT_FIELDS.previousSchoolInfo.label}
                  error={errors.previousSchoolInfo?.message}
                >
                  {(field) => (
                    <TextArea
                      {...field}
                      {...register("previousSchoolInfo")}
                      placeholder="Previous School Information"
                    />
                  )}
                </FormField>
              </div>
              <div className="md:col-span-2">
                <FormField
                  id="previousSchoolFile"
                  label="Previous School Documents"
                  error={errors.previousSchoolFile?.message}
                >
                  {(field) => (
                    <Controller
                      control={control}
                      name="previousSchoolFile"
                      render={({ field: { value, onChange, onBlur } }) => {
                        const saved =
                          student?.previousSchoolFile && !removePrevious
                            ? student.previousSchoolFile
                            : null;
                        return (
                          <FileField
                            {...field}
                            kind="document"
                            name="previousSchoolFile"
                            label="Previous School Documents"
                            value={value}
                            onChange={(file) => {
                              onChange(file);
                              void trigger(["previousSchoolFile", "documents"]);
                            }}
                            onBlur={onBlur}
                            currentName={saved?.name ?? null}
                            currentHref={saved ? fileUrl(saved.id) : null}
                            onRemove={() => {
                              onChange(undefined);
                              if (student?.previousSchoolFile) {
                                setValue("removePreviousSchoolFile", true);
                              }
                              void trigger(["previousSchoolFile", "documents"]);
                            }}
                          />
                        );
                      }}
                    />
                  )}
                </FormField>
              </div>
            </>
          ) : null}
        </div>
      </FormPageCard>

      <FormPageCard title="Guardian">
        <div className="flex flex-col gap-6">
          <div className="grid gap-x-6 md:grid-cols-2">
            <FormField
              id="guardianId"
              label="Select Guardian"
              required
              error={errors.guardianId?.message}
              hint={
                options.guardians.length === 0
                  ? "No active guardians. Add one on the Parent List first."
                  : undefined
              }
            >
              {(field) => (
                <Controller
                  control={control}
                  name="guardianId"
                  render={({ field: guardian }) => (
                    <SearchableSelect
                      {...field}
                      ref={guardian.ref}
                      name={guardian.name}
                      value={guardian.value}
                      onChange={(value) => {
                        guardian.onChange(value);
                        void showSiblingsOf(value);
                      }}
                      onBlur={guardian.onBlur}
                      options={options.guardians}
                      placeholder="Select Guardian"
                      emptyText="No guardian found"
                    />
                  )}
                />
              )}
            </FormField>
          </div>
          {siblings.guardianId !== "" ? (
            <StudentSiblings
              siblings={siblings.list}
              loading={siblings.loading}
              error={siblings.error}
            />
          ) : null}
        </div>
      </FormPageCard>

      <FormPageCard title="Contact Information">
        <div className={GRID}>
          {text("mobile", "Enter Mobile", { type: "tel", inputMode: "tel" })}
          {text("email", "Enter Email", { type: "email", inputMode: "email" })}
          {text("residenceAddress", "Residence Address")}
          {text("emergencyContact", "Emergency Contact", {
            type: "tel",
            inputMode: "tel",
          })}
        </div>
      </FormPageCard>

      <FormPageCard title="Other Information">
        <div className={GRID}>
          {text("placeOfBirth", "Place Of Birth")}
          {text("nationality", "Student Nationality")}
          {text("cprNumber", "CPR Number")}
          {text("spokenLanguage", "Student Spoken Language At Home")}
          {text("idCertificate", "ID Certificate")}
          {text("healthStatus", "Health Status")}
          {number("rankInFamily", "Rank In Family", "Rank In Family")}
          {number(
            "siblingsCount",
            "Number Of Brothers/sisters",
            "Number Of Brothers/sisters",
          )}
        </div>
      </FormPageCard>

      <FormPageCard title="Account Information">
        {editing ? (
          <div className={GRID}>
            <FormField
              id="username"
              label="Username"
              hint="The username can't be changed."
            >
              {(field) => (
                <TextInput
                  {...field}
                  value={student?.username ?? ""}
                  placeholder="Username"
                  readOnly
                  disabled
                />
              )}
            </FormField>
          </div>
        ) : (
          <div className={GRID}>
            <FormField
              id="username"
              label="Username"
              error={errors.username?.message}
              hint="Leave empty to use the Admission No."
            >
              {(field) => (
                <TextInput
                  {...field}
                  {...register("username")}
                  autoComplete="off"
                  placeholder="Username"
                />
              )}
            </FormField>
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
          </div>
        )}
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
          {savedDocuments.length > 0 ? (
            <ul aria-label="Saved documents" className="flex flex-col gap-4">
              {savedDocuments.map((document) => (
                <li
                  key={document.id}
                  className="grid items-end gap-x-4 gap-y-3 md:grid-cols-[1fr_1fr_auto]"
                >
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
                  <li
                    key={row.id}
                    className="grid items-start gap-x-4 gap-y-3 md:grid-cols-[1fr_1fr_auto]"
                  >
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
