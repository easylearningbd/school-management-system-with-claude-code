import {
  BadgeDollarSign,
  CalendarCheck,
  Hash,
  School,
  SquareCheckBig,
} from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { SkeletonBar } from "@/components/shared/two-panel-skeleton";
import { PhotoAvatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { studentAttendanceSummary } from "@/features/attendance/history";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { studentDueFees } from "@/features/fees/student-fees/queries";
import { studentLeaveSummary } from "@/features/leave/history";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { formatDollars } from "@/lib/money";
import type { PageRequest } from "@/lib/pagination";
import {
  STUDENTS_PATH,
  TEACHER_STUDENTS_PATH,
  studentDetailsPath,
} from "../entities";
import { classSectionLabel, type DetailsTab } from "../students/rules";
import type { StudentDetails } from "../students/schemas";
import { DetailsTabNav } from "./details-tab-nav";
import { AttendanceTab } from "./details-tabs/attendance-tab";
import { ExamTab } from "./details-tabs/exam-tab";
import { FeesTab } from "./details-tabs/fees-tab";
import { GuardianTab } from "./details-tabs/guardian-tab";
import { LeaveTab } from "./details-tabs/leave-tab";
import { ProfileTab } from "./details-tabs/profile-tab";
import { ResultTab } from "./details-tabs/result-tab";
import { NA, NOT_YET, type DetailsTabProps } from "./details-tabs/types";
import { StudentDetailsActions } from "./student-details-actions";

// A student's details page (Student Details *.png), the same for the admin
// (A-55) and the teacher (T-18): the top cards, the student's photo, name,
// Admission No and roll, and the tabs. The admin's page adds Edit and
// Delete. Only the open tab is loaded; the others wait for their click.

const TABS: Record<
  DetailsTab,
  (props: DetailsTabProps) => ReactNode | Promise<ReactNode>
> = {
  profile: ProfileTab,
  guardian: GuardianTab,
  fees: FeesTab,
  result: ResultTab,
  exam: ExamTab,
  attendance: AttendanceTab,
  leave: LeaveTab,
};

type StudentDetailsViewProps = {
  role: "admin" | "teacher";
  student: StudentDetails;
  tab: DetailsTab;
  sessionId: number | null;
  /** ?page= and ?perPage= (the Attendance and Leave tabs' tables). */
  page: PageRequest;
  /** deleteStudent on the admin's page: shows Edit and Delete. */
  remove?: (id: unknown) => Promise<ActionResult>;
};

export function StudentDetailsView({
  role,
  student,
  tab,
  sessionId,
  page,
  remove,
}: StudentDetailsViewProps) {
  const title = `${student.name} Details View`;
  const Tab = TABS[tab];
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          {
            label: "Student List",
            href:
              role === "admin"
                ? STUDENTS_PATH.students
                : TEACHER_STUDENTS_PATH.students,
          },
          { label: student.name },
        ]}
      />
      <StatGrid>
        <StatCard
          label="Class Section"
          value={classSectionLabel(student.enrollment)}
          icon={School}
          footer=""
        />
        <Suspense
          fallback={
            <StatCard
              label="Attendance"
              value={NOT_YET}
              icon={SquareCheckBig}
              footer={`${NOT_YET} Leaves`}
            />
          }
        >
          <AttendanceCard studentId={student.id} sessionId={sessionId} />
        </Suspense>
        <StatCard
          label="Admission Date"
          value={student.admissionDate}
          icon={CalendarCheck}
          footer=""
        />
        <Suspense
          fallback={
            <StatCard
              label="Due Fees"
              value={NOT_YET}
              icon={BadgeDollarSign}
              footer={DUE_FOOTER}
            />
          }
        >
          <DueFeesCard studentId={student.id} sessionId={sessionId} />
        </Suspense>
      </StatGrid>
      <Card>
        <CardHeader title={title} />
        <div className="flex flex-col gap-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-5">
              <PhotoAvatar
                size="xl"
                src={
                  student.imageFileId === null
                    ? null
                    : fileUrl(student.imageFileId)
                }
              />
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="text-2xl font-semibold wrap-anywhere text-heading">
                  {student.name}
                </p>
                <p className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                  <span className="font-semibold text-link">
                    Admission No: {student.admissionNo}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
                    <Icon icon={Hash} size={16} />
                    Roll: {student.enrollment?.rollNo ?? NA}
                  </span>
                </p>
              </div>
            </div>
            {remove ? (
              <StudentDetailsActions
                student={{ id: student.id, name: student.name }}
                remove={remove}
              />
            ) : null}
          </div>
          <DetailsTabNav
            path={studentDetailsPath(role, student.id)}
            current={tab}
          />
          {/* Keyed by tab: a new tab shows its own loading state while the
              header above stays. */}
          <Suspense key={tab} fallback={<TabSkeleton />}>
            <Tab studentId={student.id} sessionId={sessionId} page={page} />
          </Suspense>
        </div>
      </Card>
    </>
  );
}

/**
 * The top Attendance card: the working session's daily attendance as a
 * percentage with 2 decimals ("95.38%", or "—" with no day yet) and the
 * days of its APPROVED leave requests ("3 Leaves").
 */
async function AttendanceCard({
  studentId,
  sessionId,
}: {
  studentId: number;
  sessionId: number | null;
}) {
  const [{ percent }, leave] = await Promise.all([
    studentAttendanceSummary(studentId, sessionId),
    studentLeaveSummary(studentId, sessionId),
  ]);
  return (
    <StatCard
      label="Attendance"
      value={percent}
      icon={SquareCheckBig}
      footer={`${leave.approvedDays} Leaves`}
    />
  );
}

const DUE_FOOTER = "Outstanding balance";

/**
 * The top Due Fees card: what the student owes in the working session
 * today, the Fees tab's Total Due: each unpaid fee's payable and today's
 * fine ("$1,440.00", or "$0.00"); paid fees count nothing.
 */
async function DueFeesCard({
  studentId,
  sessionId,
}: {
  studentId: number;
  sessionId: number | null;
}) {
  const due = await studentDueFees(studentId, sessionId);
  return (
    <StatCard
      label="Due Fees"
      value={formatDollars(due)}
      icon={BadgeDollarSign}
      footer={DUE_FOOTER}
    />
  );
}

function TabSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-col gap-4">
      <p className="sr-only">Loading</p>
      <SkeletonBar className="h-5 w-40" />
      <SkeletonBar className="h-32 w-full rounded-xl" />
    </div>
  );
}
