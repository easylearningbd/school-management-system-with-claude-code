"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  ClassSectionSelect,
  type ClassSectionChoice,
} from "@/components/shared/class-section-select";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { EMPTY_TITLE } from "@/components/shared/empty-state";
import { FieldMessage, FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  GENDER_LABEL,
  GENDERS,
  type GenderValue,
} from "@/features/students/students/rules";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { ActionResult } from "@/lib/action-result";
import { formatMoney } from "@/lib/money";
import { recordMessages } from "@/lib/record";
import { FEES_ASSIGN_NOUNS, FEES_PATH } from "../../entities";
import { getFeesAssignStudents } from "../actions";
import type { FeesAssignFormOptions } from "../queries";
import {
  FEES_ASSIGN_MESSAGES as M,
  isStudentShown,
  SPECIAL_DISCOUNT,
  tickedTotal,
  type StudentFilters,
} from "../rules";
import {
  FEES_ASSIGN_FIELDS,
  feesAssignSchema,
  type AssignFee,
  type AssignStudent,
  type FeesAssignForEdit,
  type FeesAssignInput,
  type FeesAssignSaved,
  type FeesAssignValues,
} from "../schemas";

// Fees Assign add / edit (Fees Assign Add 2.png): one card "Fees Assign".
// The first row holds Fees Group *, Class *, Section *, Gender and Student
// Category; under it "Fees Types" (the group's fees masters of the session,
// a Total of the ticked ones) and "Students List" (the class-section's
// students, narrowed by Gender and Student Category). Choosing a group,
// class and section that already have an assign opens its Edit page. On
// Edit the group, class and section are fixed; the students the assign has
// always show, tagged "Assigned", whatever the filters say.

type FeesAssignFormProps = {
  /** The assign being edited, or null on the add page. */
  assign: FeesAssignForEdit | null;
  options: FeesAssignFormOptions;
  /** The edit page's students, loaded with the page; null on the add page. */
  initialStudents: AssignStudent[] | null;
  /** saveFeesAssign, bound to the assign's id (null to create). */
  save: (input: unknown) => Promise<ActionResult<FeesAssignSaved>>;
};

const LIST = FEES_PATH.assign;
const TITLE = FEES_ASSIGN_NOUNS.title;
const m = recordMessages(FEES_ASSIGN_NOUNS);

function defaultsOf(assign: FeesAssignForEdit | null): FeesAssignInput {
  if (!assign) {
    return {
      feesGroupId: "",
      classId: "",
      sectionId: "",
      gender: "",
      studentCategoryId: "",
      feesMasterIds: [],
      studentIds: [],
    };
  }
  return {
    feesGroupId: String(assign.feesGroupId),
    classId: String(assign.classId),
    sectionId: String(assign.sectionId),
    gender: assign.gender ?? "",
    studentCategoryId:
      assign.studentCategoryId === null ? "" : String(assign.studentCategoryId),
    feesMasterIds: assign.feesMasterIds,
    studentIds: assign.studentIds,
  };
}

/** The Gender and Student Category filters as the form holds them. */
function filtersOf(gender: unknown, category: unknown): StudentFilters {
  const genderValue = GENDERS.find((value) => value === gender) ?? null;
  const categoryId = Number(category);
  return {
    gender: genderValue,
    categoryId:
      Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
  };
}

/** "One (A)", from the choices the form was given. */
function pairLabel(
  classes: readonly ClassSectionChoice[],
  classId: string,
  sectionId: string,
): string {
  const schoolClass = classes.find((choice) => String(choice.id) === classId);
  const section = schoolClass?.sections.find(
    (choice) => String(choice.id) === sectionId,
  );
  return classSectionName(schoolClass?.label ?? "", section?.label ?? "");
}

const FEE_COLUMNS: DataTableColumn<AssignFee>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "font-normal text-foreground wrap-anywhere",
    cell: (fee) => fee.name,
  },
  {
    key: "amount",
    header: "Amount ($)",
    className: "w-32 whitespace-nowrap",
    cell: (fee) => fee.amount,
  },
];

const STUDENT_COLUMNS: DataTableColumn<AssignStudent>[] = [
  {
    key: "admissionNo",
    header: "Admission No",
    className: "whitespace-nowrap",
    cell: (student) => student.admissionNo,
  },
  {
    key: "name",
    header: "Student Name",
    rowHeader: true,
    className: "min-w-40 font-normal text-foreground wrap-anywhere",
    cell: (student) => (
      <span className="flex flex-wrap items-center gap-2">
        {student.name}
        {student.assigned ? <Badge tone="primary">{M.assigned}</Badge> : null}
      </span>
    ),
  },
  {
    key: "classSection",
    header: "Class (Section)",
    className: "whitespace-nowrap",
    cell: (student) => student.classSection,
  },
  {
    key: "guardianName",
    header: "Guardian Name",
    className: "min-w-36 wrap-anywhere",
    cell: (student) => student.guardianName,
  },
  {
    key: "guardianPhone",
    header: "Mobile Number",
    className: "whitespace-nowrap",
    cell: (student) => student.guardianPhone,
  },
  {
    key: "specialDiscount",
    header: "Special Discount",
    className: "whitespace-nowrap",
    cell: () => SPECIAL_DISCOUNT,
  },
];

const CELL = "border-r border-border px-4 py-2.5 last:border-r-0";

export function FeesAssignForm({
  assign,
  options,
  initialStudents,
  save,
}: FeesAssignFormProps) {
  const router = useRouter();
  const feesTitleId = useId();
  const studentsTitleId = useId();
  const editing = assign !== null;
  const [students, setStudents] = useState<AssignStudent[] | null>(
    initialStudents,
  );
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Saved, or opening another page: the button stays busy until it opens.
  const [leaving, setLeaving] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<FeesAssignInput, unknown, FeesAssignValues>({
    resolver: zodResolver(feesAssignSchema),
    defaultValues: defaultsOf(assign),
  });
  const [groupId, classId, sectionId, gender, category] = useWatch({
    control,
    name: [
      "feesGroupId",
      "classId",
      "sectionId",
      "gender",
      "studentCategoryId",
    ],
  });
  const feesMasterIds = useWatch({ control, name: "feesMasterIds" });
  const studentIds = useWatch({ control, name: "studentIds" });

  const groupChosen = String(groupId ?? "") !== "";
  const fees = groupChosen ? (options.feesByGroup[Number(groupId)] ?? []) : [];
  const tickedFees = new Set(feesMasterIds);
  const filters = filtersOf(gender, category);
  const shownStudents =
    students?.filter((student) => isStudentShown(student, filters)) ?? [];
  const tickedStudents = new Set(studentIds);

  function tick(name: "feesMasterIds" | "studentIds", ids: Iterable<number>) {
    setValue(name, [...ids], {
      shouldDirty: true,
      shouldValidate: isSubmitted,
    });
  }

  /** An assign exists for the group, class and section: edit it instead. */
  function openExisting(group: string, classValue: string, section: string) {
    if (editing || group === "" || classValue === "" || section === "") {
      return false;
    }
    const existing = options.existing.find(
      (row) =>
        String(row.feesGroupId) === group &&
        String(row.classId) === classValue &&
        String(row.sectionId) === section,
    );
    if (!existing) return false;
    const groupLabel =
      options.groups.find((choice) => String(choice.id) === group)?.label ?? "";
    toast.info(
      M.exists(groupLabel, pairLabel(options.classes, classValue, section)),
    );
    setLeaving(true);
    router.push(FEES_PATH.editAssign(existing.id));
    return true;
  }

  function onGroupChange(): void {
    const values = getValues();
    // Another group has other fees.
    tick("feesMasterIds", []);
    openExisting(
      String(values.feesGroupId),
      String(values.classId),
      String(values.sectionId),
    );
  }

  /** Whether the form still shows this class-section. */
  function isCurrentPair(classValue: string, section: string): boolean {
    const now = getValues();
    return (
      String(now.classId) === classValue && String(now.sectionId) === section
    );
  }

  /**
   * Loads the class-section's students. An answer for a class-section the
   * form no longer shows is dropped.
   */
  async function loadStudents(classValue: string, section: string) {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getFeesAssignStudents({
        classId: classValue,
        sectionId: section,
        assignId: assign?.id ?? null,
      });
      if (!isCurrentPair(classValue, section)) return;
      if (result.ok && result.data) setStudents(result.data.students);
      else setLoadError(result.ok ? M.loadFailed : result.error);
      setLoading(false);
    } catch {
      if (!isCurrentPair(classValue, section)) return;
      setLoadError(M.loadFailed);
      setLoading(false);
    }
  }

  function onPairChange(classValue: string, section: string): void {
    setStudents(null);
    setLoading(false);
    setLoadError(null);
    tick("studentIds", []);
    if (classValue === "" || section === "") return;
    if (openExisting(String(getValues("feesGroupId")), classValue, section)) {
      return;
    }
    void loadStudents(classValue, section);
  }

  /** A filter changed: a ticked student it hides is no longer ticked. */
  function onFilterChange(): void {
    const values = getValues();
    const next = filtersOf(values.gender, values.studentCategoryId);
    const shown = new Set(
      (students ?? [])
        .filter((student) => isStudentShown(student, next))
        .map((student) => student.id),
    );
    tick(
      "studentIds",
      values.studentIds.filter((id) => shown.has(id)),
    );
  }

  async function onValid(values: FeesAssignValues): Promise<void> {
    // Only what the tables show now is sent (after a reload, a fee or
    // student that went away can't stay ticked out of sight).
    const offeredFees = new Set(fees.map((fee) => fee.id));
    const shown = new Set(shownStudents.map((student) => student.id));
    try {
      const result = await save({
        ...values,
        feesMasterIds: values.feesMasterIds.filter((id) => offeredFees.has(id)),
        studentIds: values.studentIds.filter((id) => shown.has(id)),
      });
      if (result.ok && result.data) {
        const { added, removed, skipped } = result.data;
        toast.success(
          editing
            ? M.updated(added, removed, skipped)
            : M.created(added, skipped),
        );
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (result.ok) return;
      if (result.code === "EXISTS" && result.existingId !== undefined) {
        toast.info(result.error);
        setLeaving(true);
        router.push(FEES_PATH.editAssign(result.existingId));
        return;
      }
      if (result.code === "NOT_FOUND") {
        toast.error(result.error);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (result.code === "STALE") {
        // The fees or students changed: show the lists as they are now.
        router.refresh();
        void loadStudents(String(values.classId), String(values.sectionId));
      }
      if (showFieldErrors(result.fieldErrors, FEES_ASSIGN_FIELDS, setError)) {
        return;
      }
      toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const feesError = errors.feesMasterIds?.message;
  const studentsError = errors.studentIds?.message;
  const pairChosen =
    String(classId ?? "") !== "" && String(sectionId ?? "") !== "";

  const feesEmpty = !groupChosen
    ? { title: M.noGroupYet, message: "" }
    : { title: M.noFees(options.sessionName), message: "" };
  const studentsEmpty = !pairChosen
    ? { title: M.noClassYet, message: "" }
    : loading
      ? { title: M.loading, message: "" }
      : loadError
        ? { title: loadError, message: "" }
        : { title: EMPTY_TITLE, message: "" };

  return (
    <FormPage
      title={TITLE}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: TITLE, href: LIST },
        { label: editing ? "Edit" : "Add New" },
      ]}
      actions={
        <Button size="lg" unavailable icon={<Icon icon={Plus} size={16} />}>
          Import
        </Button>
      }
      cardTitle={TITLE}
      cancelHref={LIST}
      submitLabel={editing ? "Update" : "Submit"}
      savingLabel={editing ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-6">
        <div className="md:col-span-2">
          <FormField
            id="feesGroupId"
            label="Fees Group"
            required
            error={errors.feesGroupId?.message}
          >
            {(field) =>
              editing ? (
                // Fixed on edit: not registered, so the saved id is sent.
                <Select {...field} value={String(groupId)} disabled>
                  {options.groups.map((group) => (
                    <option key={group.id} value={String(group.id)}>
                      {group.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <Select
                  {...field}
                  {...register("feesGroupId", { onChange: onGroupChange })}
                >
                  <option value="">Select Fees Group</option>
                  {options.groups.map((group) => (
                    <option key={group.id} value={String(group.id)}>
                      {group.label}
                    </option>
                  ))}
                </Select>
              )
            }
          </FormField>
        </div>
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={options.classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
          onPairChange={onPairChange}
          disabled={editing}
        />
        <FormField id="gender" label="Gender" error={errors.gender?.message}>
          {(field) => (
            <Select
              {...field}
              {...register("gender", { onChange: onFilterChange })}
            >
              <option value="">Select Gender</option>
              {GENDERS.map((value: GenderValue) => (
                <option key={value} value={value}>
                  {GENDER_LABEL[value]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="studentCategoryId"
          label="Student Category"
          error={errors.studentCategoryId?.message}
        >
          {(field) => (
            <Select
              {...field}
              {...register("studentCategoryId", { onChange: onFilterChange })}
            >
              <option value="">Select Student Category</option>
              {options.categories.map((choice) => (
                <option key={choice.id} value={String(choice.id)}>
                  {choice.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </div>

      <div className="grid gap-6 xl:grid-cols-6">
        <section className="flex min-w-0 flex-col gap-3 xl:col-span-2">
          <h3 id={feesTitleId} className="text-lg font-semibold text-heading">
            Fees Types
          </h3>
          <div className="overflow-hidden rounded-lg border border-border">
            <DataTable
              labelledBy={feesTitleId}
              columns={FEE_COLUMNS}
              rows={fees}
              firstSerial={1}
              serialLabel={null}
              tableClassName="min-w-0"
              empty={feesEmpty}
              selection={{
                selected: tickedFees,
                onChange: (next) => tick("feesMasterIds", next),
                rowLabel: (fee) => `Assign ${fee.name}`,
                allLabel: "Select all fees",
                allText: "All",
              }}
              foot={
                <tr>
                  <td className={CELL} />
                  <th
                    scope="row"
                    className={`${CELL} text-left font-semibold text-heading`}
                  >
                    Total
                  </th>
                  <td
                    className={`${CELL} font-semibold whitespace-nowrap text-heading`}
                    aria-live="polite"
                  >
                    {formatMoney(tickedTotal(fees, tickedFees))}
                  </td>
                </tr>
              }
            />
          </div>
          <FieldMessage id="feesMasterIds" error={feesError} />
        </section>
        <section className="flex min-w-0 flex-col gap-3 xl:col-span-4">
          <h3
            id={studentsTitleId}
            className="text-lg font-semibold text-heading"
          >
            Students List
          </h3>
          <div className="overflow-hidden rounded-lg border border-border">
            <DataTable
              labelledBy={studentsTitleId}
              columns={STUDENT_COLUMNS}
              rows={shownStudents}
              firstSerial={1}
              serialLabel={null}
              tableClassName="min-w-[900px]"
              empty={studentsEmpty}
              selection={{
                selected: tickedStudents,
                onChange: (next) => tick("studentIds", next),
                rowLabel: (student) => `Assign to ${student.name}`,
                allLabel: "Select all students",
                allText: "All",
              }}
            />
          </div>
          <FieldMessage id="studentIds" error={studentsError} />
        </section>
      </div>
    </FormPage>
  );
}
