// T-01 teacher dashboard content: docs/design/screens/teacher-dashboard.html
// (md and up) and teacher-dashboard-mobile.html (phone).
//
// TODO(dashboard data): apart from the greeting, name and date, everything
// below is the design's sample data. Replace it with the teacher's own
// routine, classes, homework and exams as those modules are built (scope:
// OQ-2, through permissions.ts).
import {
  ClipboardCheck,
  FilePen,
  Inbox,
  Layers,
  NotebookPen,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Card,
  CardAction,
  CardFooterAction,
  CardHeader,
} from "@/components/shared/card";
import { DateTile } from "@/components/shared/date-tile";
import {
  DayTimeline,
  TimelineFooter,
  type TimelineEntry,
} from "@/components/shared/day-timeline";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { UnavailableLink } from "@/components/shared/unavailable";
import { InitialsAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatLongDate, formatWeekdayDate, greetingFor } from "@/lib/format";
import {
  bodyCell,
  CardColumn,
  CardRow,
  headCell,
  ListItem,
  SummaryTable,
} from "./parts";

const SCHEDULE: readonly TimelineEntry[] = [
  {
    kind: "period",
    start: "08:00",
    end: "08:45",
    title: "Mathematics",
    meta: "Period 1 · Six A · Room 204",
    state: "done",
    extra: <Badge tone="success">Attendance taken</Badge>,
  },
  {
    kind: "period",
    start: "08:50",
    end: "09:35",
    title: "Mathematics",
    meta: "Period 2 · Eight A · Room 210",
    state: "pending",
    extra: (
      <>
        <Badge tone="warning">Attendance pending</Badge>
        <UnavailableLink className="text-sm font-medium text-link">
          Take attendance
        </UnavailableLink>
      </>
    ),
  },
  {
    kind: "period",
    start: "09:40",
    end: "10:25",
    title: "Higher mathematics",
    meta: "Period 3 · Ten A · Room 301",
    state: "now",
    extra: (
      <Button
        size="sm"
        unavailable
        aria-label="Take attendance for Ten A"
        icon={<Icon icon={ClipboardCheck} size={16} />}
      >
        Take attendance
      </Button>
    ),
  },
  { kind: "break", at: "10:25", label: "Break · 20 minutes" },
  {
    kind: "period",
    start: "10:45",
    end: "11:30",
    title: "Mathematics",
    meta: "Period 4 · Seven B · Room 206",
    state: "upcoming",
  },
  {
    kind: "period",
    start: "11:35",
    end: "12:20",
    title: "Higher mathematics",
    meta: "Period 5 · Nine A · Room 305",
    state: "upcoming",
  },
  {
    kind: "period",
    start: "12:25",
    end: "13:10",
    title: "Higher mathematics",
    meta: "Period 6 · Ten B · Room 302",
    state: "upcoming",
  },
];

const SUBMISSIONS = [
  {
    initials: "TA",
    name: "Tanvir Ahmed",
    section: "Ten A",
    homework: "Quadratic equations worksheet",
    at: "Today, 09:12",
    late: false,
  },
  {
    initials: "SA",
    name: "Sadia Akter",
    section: "Nine A",
    homework: "Trigonometry exercise 7.2",
    at: "Today, 08:47",
    late: false,
  },
  {
    initials: "IH",
    name: "Imran Hasan",
    section: "Eight A",
    homework: "Algebraic expressions, set B",
    at: "Yesterday, 21:30",
    late: true,
  },
  {
    initials: "MS",
    name: "Mehjabin Sultana",
    section: "Ten B",
    homework: "Coordinate geometry practice",
    at: "Yesterday, 18:05",
    late: false,
  },
  {
    initials: "RU",
    name: "Rakib Uddin",
    section: "Seven B",
    homework: "Ratio and proportion",
    at: "Yesterday, 16:40",
    late: false,
  },
] as const;

const EXAMS = [
  {
    day: "15",
    weekday: "Tue",
    subject: "Mathematics",
    classes: "Six A",
    room: "Room 204",
  },
  {
    day: "15",
    weekday: "Tue",
    subject: "Mathematics",
    classes: "Seven B",
    room: "Room 206",
  },
  {
    day: "15",
    weekday: "Tue",
    subject: "Mathematics",
    classes: "Eight A",
    room: "Room 210",
  },
  {
    day: "21",
    weekday: "Mon",
    subject: "Higher mathematics",
    classes: "Nine A, Ten A, Ten B",
    room: "Exam hall 1",
  },
] as const;

function SubmissionBadge({ late }: { late: boolean }) {
  return late ? (
    <Badge tone="warning">Late</Badge>
  ) : (
    <Badge tone="success">On time</Badge>
  );
}

function EvaluateButton({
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
      aria-label={`Evaluate homework from ${name}`}
      className={className}
    >
      Evaluate
    </Button>
  );
}

const QUICK_ACTIONS = {
  attendance: { label: "Take attendance", icon: ClipboardCheck },
  homework: { label: "Add homework", icon: NotebookPen },
  marks: { label: "Enter marks", icon: FilePen },
} as const;

function QuickAction({
  action,
  variant,
  className,
}: {
  action: keyof typeof QUICK_ACTIONS;
  variant: "primary" | "outline";
  className?: string;
}) {
  const { label, icon } = QUICK_ACTIONS[action];
  return (
    <Button
      variant={variant}
      unavailable
      icon={<Icon icon={icon} size={16} />}
      className={className}
    >
      {label}
    </Button>
  );
}

type TeacherDashboardProps = {
  name: string;
  today: Date;
  /** The current session's name, e.g. "2026". */
  sessionYear: string;
};

export function TeacherDashboard({
  name,
  today,
  sessionYear,
}: TeacherDashboardProps) {
  const greeting = `${greetingFor(today)}, ${name}`;
  return (
    <>
      <div className="hidden flex-col gap-6 md:flex">
        <TeacherDashboardWide
          greeting={greeting}
          today={today}
          year={sessionYear}
        />
      </div>
      <div className="flex flex-col gap-4 md:hidden">
        <TeacherDashboardPhone
          greeting={greeting}
          today={today}
          year={sessionYear}
        />
      </div>
    </>
  );
}

type ViewProps = { greeting: string; today: Date; year: string };

function TeacherDashboardWide({ greeting, today, year }: ViewProps) {
  return (
    <>
      <PageHeader
        title={greeting}
        description={`${formatLongDate(today)} · Session ${year} · 6 periods today`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <QuickAction action="attendance" variant="primary" />
            <QuickAction action="homework" variant="outline" />
            <QuickAction action="marks" variant="outline" />
          </div>
        }
      />

      <StatGrid>
        <StatCard
          label="My classes"
          value="6"
          icon={Layers}
          footer="Mathematics, Higher mathematics"
        />
        <StatCard
          label="My students"
          value="214"
          icon={Users}
          footer="Across your 6 classes"
        />
        <StatCard
          label="Attendance pending today"
          value="2"
          icon={ClipboardCheck}
          footer={<Badge tone="warning">Eight A, Ten A</Badge>}
        />
        <StatCard
          label="Submissions to review"
          value="17"
          icon={Inbox}
          footer="From 5 homework tasks"
        />
      </StatGrid>

      <CardRow>
        <CardColumn basis="flex-[5_1_300px]">
          <Card className="flex-1">
            <CardHeader
              title="Today's schedule"
              description={`${formatLongDate(today)} · 6 periods`}
              action={<CardAction>My routine</CardAction>}
            />
            <DayTimeline entries={SCHEDULE} />
            <TimelineFooter>
              6 periods, 4 h 30 min of teaching · class teacher of Eight A
            </TimelineFooter>
          </Card>
        </CardColumn>
        <CardColumn basis="flex-[7_1_420px]">
          <Card>
            <CardHeader
              title="Recent submissions"
              description="17 waiting for review"
              action={<CardAction>All submissions</CardAction>}
            />
            <SummaryTable minWidth="min-w-[560px]">
              <thead>
                <tr>
                  <th scope="col" className={`${headCell(true)} w-[31%]`}>
                    Student
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[33%]`}>
                    Homework
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[16%]`}>
                    Status
                  </th>
                  <th
                    scope="col"
                    className={`${headCell(true)} w-[20%] text-right`}
                  >
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {SUBMISSIONS.map((submission) => (
                  <tr key={submission.name}>
                    <th scope="row" className={bodyCell(true)}>
                      <div className="flex items-center gap-3">
                        <InitialsAvatar
                          initials={submission.initials}
                          size="sm"
                        />
                        <div className="flex min-w-0 flex-col">
                          <span className="text-sm font-semibold whitespace-nowrap text-heading">
                            {submission.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {submission.section}
                          </span>
                        </div>
                      </div>
                    </th>
                    <td className={bodyCell(true)}>
                      <div className="flex flex-col">
                        <span className="text-sm text-foreground">
                          {submission.homework}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {submission.at}
                        </span>
                      </div>
                    </td>
                    <td className={bodyCell(true)}>
                      <SubmissionBadge late={submission.late} />
                    </td>
                    <td className={`${bodyCell(true)} text-right`}>
                      <EvaluateButton name={submission.name} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </SummaryTable>
          </Card>

          <Card className="flex-1">
            <CardHeader
              title="Upcoming exams"
              description="Your classes in the annual examination"
              action={<CardAction>Exam routine</CardAction>}
            />
            <SummaryTable minWidth="min-w-[560px]">
              <thead>
                <tr>
                  <th scope="col" className={`${headCell(true)} w-[40%]`}>
                    Exam
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[26%]`}>
                    Class
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[17%]`}>
                    Time
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[17%]`}>
                    Room
                  </th>
                </tr>
              </thead>
              <tbody>
                {EXAMS.map((exam) => (
                  <tr key={exam.classes}>
                    <th scope="row" className={bodyCell(true, "py-1.5")}>
                      <div className="flex items-center gap-3">
                        <DateTile day={exam.day} weekday={exam.weekday} />
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold whitespace-nowrap text-heading">
                            {exam.subject}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Annual examination
                          </span>
                        </div>
                      </div>
                    </th>
                    <td className={bodyCell(true, "py-1.5")}>
                      <span className="text-sm text-foreground">
                        {exam.classes}
                      </span>
                    </td>
                    <td className={bodyCell(true, "py-1.5")}>
                      <span className="text-sm whitespace-nowrap text-foreground tabular-nums">
                        09:00–12:00
                      </span>
                    </td>
                    <td className={bodyCell(true, "py-1.5")}>
                      <span className="text-sm whitespace-nowrap text-foreground">
                        {exam.room}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SummaryTable>
          </Card>
        </CardColumn>
      </CardRow>
    </>
  );
}

function TeacherDashboardPhone({ greeting, today, year }: ViewProps) {
  return (
    <>
      <PageHeader
        compact
        title={greeting}
        description={`${formatWeekdayDate(today)} · Session ${year}`}
      />
      <div className="flex flex-col gap-2">
        <QuickAction
          action="attendance"
          variant="primary"
          className="h-10 w-full"
        />
        <div className="grid grid-cols-2 gap-2">
          <QuickAction
            action="homework"
            variant="outline"
            className="h-10 w-full"
          />
          <QuickAction
            action="marks"
            variant="outline"
            className="h-10 w-full"
          />
        </div>
      </div>

      <StatGrid compact>
        <StatCard
          compact
          label="My classes"
          value="6"
          footer="Six A to Ten B"
        />
        <StatCard
          compact
          label="My students"
          value="214"
          footer="In 6 classes"
        />
        <StatCard
          compact
          label="Attendance pending today"
          value="2"
          footer={<Badge tone="warning">Eight A, Ten A</Badge>}
        />
        <StatCard
          compact
          label="Submissions to review"
          value="17"
          footer="From 5 tasks"
        />
      </StatGrid>

      <Card className="flex-1">
        <CardHeader
          compact
          title="Today's schedule"
          description={`${formatLongDate(today)} · 6 periods`}
        />
        <DayTimeline compact entries={SCHEDULE} />
        <TimelineFooter compact>
          6 periods, 4 h 30 min of teaching · class teacher of Eight A
        </TimelineFooter>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Recent submissions"
          description="17 waiting for review"
        />
        <ul>
          {SUBMISSIONS.map((submission) => (
            <ListItem key={submission.name}>
              <InitialsAvatar initials={submission.initials} size="sm" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold text-heading">
                  {submission.name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    · {submission.section}
                  </span>
                </span>
                <span className="text-xs text-foreground">
                  {submission.homework}
                </span>
                <span className="flex items-center gap-2 pt-1">
                  <SubmissionBadge late={submission.late} />
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {submission.at}
                  </span>
                </span>
              </div>
              <EvaluateButton name={submission.name} className="mt-0.5" />
            </ListItem>
          ))}
        </ul>
        <CardFooterAction>All submissions</CardFooterAction>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Upcoming exams"
          description="Your classes, annual examination"
        />
        <ul className="px-4 py-2">
          {EXAMS.map((exam) => (
            <li
              key={exam.classes}
              className="flex items-center gap-3 py-2 [&+&]:border-t [&+&]:border-border"
            >
              <DateTile day={exam.day} weekday={exam.weekday} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-semibold text-heading">
                  {exam.subject}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {exam.classes} · {exam.room} · 09:00–12:00
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
