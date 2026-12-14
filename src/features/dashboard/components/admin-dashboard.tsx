// A-01 admin dashboard content: docs/design/screens/admin-dashboard.html
// (md and up) and admin-dashboard-mobile.html (phone).
//
// TODO(dashboard data): every figure, chart and row below is the design's
// sample data. Replace each with a query as its module is built (students,
// staff, attendance, fees, exams, online admission).
import { CalendarCheck, GraduationCap, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { SessionSwitcher } from "@/components/layout/session-switcher";
import {
  Card,
  CardAction,
  CardFooterAction,
  CardHeader,
} from "@/components/shared/card";
import { DateTile } from "@/components/shared/date-tile";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { InitialsAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SessionBar } from "@/features/academic-session/rules";
import { formatLongDate, formatWeekdayDate } from "@/lib/format";
import {
  AttendanceByClassChart,
  AttendanceByClassChartMobile,
  AttendanceTrendChart,
  AttendanceTrendChartMobile,
  EnrollmentChart,
  EnrollmentChartMobile,
  FeeCollectionDonut,
  FeeCollectionDonutMobile,
  MonthlyFeeChart,
  MonthlyFeeChartMobile,
} from "./admin-charts";
import {
  bodyCell,
  CardColumn,
  CardRow,
  ChartBody,
  ChartSummary,
  headCell,
  Legend,
  LegendLine,
  LegendSquare,
  ListItem,
  SummaryTable,
} from "./parts";

const EXAMS = [
  {
    day: "13",
    weekday: "Sun",
    subject: "Bangla",
    classes: "Classes One to Ten",
  },
  {
    day: "14",
    weekday: "Mon",
    subject: "English",
    classes: "Classes One to Ten",
  },
  {
    day: "15",
    weekday: "Tue",
    subject: "Mathematics",
    classes: "Classes One to Ten",
  },
  {
    day: "17",
    weekday: "Thu",
    subject: "Science",
    classes: "Classes Six to Ten",
  },
  {
    day: "20",
    weekday: "Sun",
    subject: "Bangladesh and global studies",
    classes: "Classes Six to Ten",
  },
] as const;

const APPLICATIONS = [
  {
    initials: "AH",
    name: "Ayaan Hossain",
    id: "APP-2026-0418",
    className: "One",
    guardian: "Rashed Hossain",
    phone: "+880 1711-204518",
    appliedOn: "09 Dec 2026",
    paid: true,
  },
  {
    initials: "NJ",
    name: "Nusrat Jahan",
    id: "APP-2026-0417",
    className: "Three",
    guardian: "Salma Begum",
    phone: "+880 1819-336072",
    appliedOn: "08 Dec 2026",
    paid: true,
  },
  {
    initials: "TC",
    name: "Tahmid Chowdhury",
    id: "APP-2026-0415",
    className: "Six",
    guardian: "Arif Chowdhury",
    phone: "+880 1552-781943",
    appliedOn: "07 Dec 2026",
    paid: false,
  },
  {
    initials: "RI",
    name: "Rafia Islam",
    id: "APP-2026-0412",
    className: "Two",
    guardian: "Nazrul Islam",
    phone: "+880 1678-409215",
    appliedOn: "05 Dec 2026",
    paid: true,
  },
  {
    initials: "ZR",
    name: "Zayan Rahim",
    id: "APP-2026-0409",
    className: "Nine",
    guardian: "Abdur Rahim",
    phone: "+880 1913-552870",
    appliedOn: "04 Dec 2026",
    paid: false,
  },
] as const;

function FeeBadge({ paid }: { paid: boolean }) {
  return paid ? (
    <Badge tone="success">Paid</Badge>
  ) : (
    <Badge tone="warning">Unpaid</Badge>
  );
}

function ReviewButton({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      unavailable
      aria-label={`Review application from ${name}`}
      className={className}
    >
      Review
    </Button>
  );
}

function ExamList({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={compact ? "px-4 py-2" : "px-6 py-2"}>
      {EXAMS.map((exam) => (
        <li
          key={exam.subject}
          className="flex items-center gap-3 py-2 [&+&]:border-t [&+&]:border-border"
        >
          <DateTile day={exam.day} weekday={exam.weekday} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold text-heading">
              {exam.subject}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {exam.classes} · 09:00–12:00
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function FeeSplit() {
  const rows = [
    { label: "Paid", color: "bg-chart-1", amount: "$48,300", share: "78.9%" },
    { label: "Due", color: "bg-chart-2", amount: "$12,900", share: "21.1%" },
  ];
  return (
    <div className="w-full">
      {rows.map((row) => (
        <div
          key={row.label}
          className="box-content flex h-11 items-center justify-between gap-3 [&+&]:border-t [&+&]:border-border"
        >
          <LegendSquare color={row.color}>{row.label}</LegendSquare>
          <span className="inline-flex items-baseline gap-2">
            <span className="text-sm font-semibold text-heading tabular-nums">
              {row.amount}
            </span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
              {row.share}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

const ATTENDANCE_LEGEND = (
  <Legend>
    <LegendSquare color="bg-chart-1">Present</LegendSquare>
    <LegendSquare color="bg-chart-2">Absent</LegendSquare>
  </Legend>
);

const TREND_LEGEND = (
  <Legend>
    <LegendLine color="stroke-chart-1">Present</LegendLine>
    <LegendLine color="stroke-chart-2" dashed>
      Absent
    </LegendLine>
  </Legend>
);

type AdminDashboardProps = {
  today: Date;
  /** The working session: named in the header, switched on phones. */
  session: SessionBar;
};

export function AdminDashboard({ today, session }: AdminDashboardProps) {
  const year = session.working?.name ?? "—";
  return (
    <>
      <div className="hidden flex-col gap-6 md:flex">
        <AdminDashboardWide today={today} year={year} />
      </div>
      <div className="flex flex-col gap-4 md:hidden">
        <AdminDashboardPhone today={today} year={year} session={session} />
      </div>
    </>
  );
}

function AdminDashboardWide({ today, year }: { today: Date; year: string }) {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${formatLongDate(today)} · Session ${year}`}
      />

      <StatGrid>
        <StatCard
          label="Students enrolled"
          value="1,248"
          icon={GraduationCap}
          footer={`Session ${year}, classes One to Ten`}
        />
        <StatCard
          label="Teachers"
          value="64"
          icon={Users}
          footer="Teaching staff on roll"
        />
        <StatCard
          label="Today's attendance"
          value="94.2%"
          icon={CalendarCheck}
          footer="1,176 of 1,248 students present"
        />
        <StatCard
          label="Fees collected this month"
          value="$48,300"
          icon={Wallet}
          footer={<Badge tone="warning">Due $12,900</Badge>}
        />
      </StatGrid>

      <CardRow>
        <CardColumn basis="flex-[8_1_480px]">
          <Card className="flex-1">
            <CardHeader
              title="Attendance trend"
              description="Average daily attendance by month, session 2026"
              action={<CardAction>Attendance report</CardAction>}
            />
            <ChartBody>
              {TREND_LEGEND}
              <AttendanceTrendChart />
            </ChartBody>
          </Card>
        </CardColumn>
        <CardColumn basis="flex-[4_1_240px]">
          <Card className="flex-1">
            <CardHeader
              title="Upcoming exams"
              description="Annual examination 2026"
              action={<CardAction>Exam routine</CardAction>}
            />
            <ExamList />
          </Card>
        </CardColumn>
      </CardRow>

      <CardRow>
        <CardColumn basis="flex-[8_1_480px]">
          <Card className="flex-1">
            <CardHeader
              title="Today's attendance by class"
              description="1,176 present and 72 absent across 20 sections"
              action={<CardAction>Daily attendance</CardAction>}
            />
            <ChartBody>
              {ATTENDANCE_LEGEND}
              <AttendanceByClassChart />
            </ChartBody>
          </Card>
        </CardColumn>
        <CardColumn basis="flex-[4_1_240px]">
          <Card className="flex-1">
            <CardHeader
              title="Fee collection"
              description="December 2026, paid and due"
              action={<CardAction>Due fees</CardAction>}
            />
            <ChartBody className="items-center gap-5">
              <FeeCollectionDonut />
              <FeeSplit />
            </ChartBody>
          </Card>
        </CardColumn>
      </CardRow>

      <CardRow>
        <CardColumn basis="flex-[6_1_360px]">
          <Card className="flex-1">
            <CardHeader
              title="Monthly fee collection"
              description="Fees collected each month, session 2026"
            />
            <ChartBody>
              <ChartSummary figure="$680,100">
                collected so far this session · December is month to date
              </ChartSummary>
              <MonthlyFeeChart />
            </ChartBody>
          </Card>
        </CardColumn>
        <CardColumn basis="flex-[6_1_360px]">
          <Card className="flex-1">
            <CardHeader
              title="Enrollment by month"
              description="New students admitted, session 2026"
            />
            <ChartBody>
              <ChartSummary figure="326">
                new students this session
              </ChartSummary>
              <EnrollmentChart />
            </ChartBody>
          </Card>
        </CardColumn>
      </CardRow>

      <Card>
        <CardHeader
          title="Pending online admissions"
          description="5 applications waiting for review"
          action={<CardAction>All applications</CardAction>}
        />
        <SummaryTable minWidth="min-w-[760px]">
          <thead>
            <tr>
              <th scope="col" className={`${headCell()} w-[28%]`}>
                Applicant
              </th>
              <th scope="col" className={`${headCell()} w-[12%]`}>
                Class applied
              </th>
              <th scope="col" className={`${headCell()} w-[24%]`}>
                Guardian
              </th>
              <th scope="col" className={`${headCell()} w-[13%]`}>
                Applied on
              </th>
              <th scope="col" className={`${headCell()} w-[12%]`}>
                Admission fee
              </th>
              <th scope="col" className={`${headCell()} w-[11%] text-right`}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {APPLICATIONS.map((application) => (
              <tr key={application.id}>
                <th scope="row" className={bodyCell()}>
                  <div className="flex items-center gap-3">
                    <InitialsAvatar initials={application.initials} size="sm" />
                    <div className="flex flex-col">
                      <span className="text-sm font-semibold text-heading">
                        {application.name}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {application.id}
                      </span>
                    </div>
                  </div>
                </th>
                <td className={bodyCell()}>
                  <span className="text-sm text-foreground">
                    {application.className}
                  </span>
                </td>
                <td className={bodyCell()}>
                  <div className="flex flex-col">
                    <span className="text-sm text-foreground">
                      {application.guardian}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {application.phone}
                    </span>
                  </div>
                </td>
                <td className={bodyCell()}>
                  <span className="text-sm whitespace-nowrap text-foreground tabular-nums">
                    {application.appliedOn}
                  </span>
                </td>
                <td className={bodyCell()}>
                  <FeeBadge paid={application.paid} />
                </td>
                <td className={`${bodyCell()} text-right`}>
                  <ReviewButton name={application.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </SummaryTable>
      </Card>
    </>
  );
}

function AdminDashboardPhone({
  today,
  year,
  session,
}: AdminDashboardProps & { year: string }) {
  return (
    <>
      <PageHeader
        compact
        title="Dashboard"
        description={formatWeekdayDate(today)}
        actions={<SessionSwitcher bar={session} />}
      />

      <StatGrid compact>
        <StatCard
          compact
          label="Students enrolled"
          value="1,248"
          footer={`Session ${year}`}
        />
        <StatCard compact label="Teachers" value="64" footer="Teaching staff" />
        <StatCard
          compact
          label="Today's attendance"
          value="94.2%"
          footer="1,176 present"
        />
        <StatCard
          compact
          label="Fees collected this month"
          value="$48,300"
          footer={<Badge tone="warning">Due $12,900</Badge>}
        />
      </StatGrid>

      <Card>
        <CardHeader
          compact
          title="Today's attendance by class"
          description="1,176 present, 72 absent"
        />
        <ChartBody compact>
          {ATTENDANCE_LEGEND}
          <AttendanceByClassChartMobile />
        </ChartBody>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Fee collection"
          description="December 2026, paid and due"
        />
        <ChartBody compact className="items-center gap-4">
          <FeeCollectionDonutMobile />
          <FeeSplit />
        </ChartBody>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Pending online admissions"
          description="5 applications waiting for review"
        />
        <ul>
          {APPLICATIONS.map((application) => (
            <ListItem key={application.id}>
              <InitialsAvatar initials={application.initials} size="sm" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold text-heading">
                  {application.name}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Class {application.className} · Applied{" "}
                  {application.appliedOn.slice(0, 6)}
                </span>
                <span className="flex pt-1">
                  <FeeBadge paid={application.paid} />
                </span>
              </div>
              <ReviewButton name={application.name} className="mt-0.5" />
            </ListItem>
          ))}
        </ul>
        <CardFooterAction>All applications</CardFooterAction>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Upcoming exams"
          description="Annual examination 2026"
        />
        <ExamList compact />
      </Card>

      <Card>
        <CardHeader
          compact
          title="Attendance trend"
          description="Average daily attendance, 2026"
        />
        <ChartBody compact>
          {TREND_LEGEND}
          <AttendanceTrendChartMobile />
        </ChartBody>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Monthly fee collection"
          description="Fees collected each month, 2026"
        />
        <ChartBody compact>
          <ChartSummary figure="$680,100">
            so far this session · Dec to date
          </ChartSummary>
          <MonthlyFeeChartMobile />
        </ChartBody>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Enrollment by month"
          description="New students admitted, 2026"
        />
        <ChartBody compact>
          <ChartSummary figure="326">new students this session</ChartSummary>
          <EnrollmentChartMobile />
        </ChartBody>
      </Card>
    </>
  );
}
