// S-01 student dashboard content: docs/design/screens/student-dashboard.html
// (md and up) and student-dashboard-mobile.html (phone).
//
// TODO(dashboard data): apart from the student's name and the date,
// everything below is the design's sample data. Replace it with the signed-in
// student's own records (enrollment, routine, attendance, homework, exams,
// fees) as those modules are built. The student id must come from the
// session, never from the request.
import {
  BookOpen,
  CalendarCheck,
  CalendarClock,
  FileText,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardAction, CardHeader } from "@/components/shared/card";
import { DateTile } from "@/components/shared/date-tile";
import {
  DayTimeline,
  TimelineFooter,
  type TimelineEntry,
} from "@/components/shared/day-timeline";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { UnavailableLink } from "@/components/shared/unavailable";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatLongDate, formatWeekdayDate } from "@/lib/format";
import { bodyCell, CardColumn, CardRow, headCell, SummaryTable } from "./parts";

const PROFILE = {
  admissionNo: "2024-0187",
  className: "Eight",
  section: "A",
  roll: "12",
  fatherName: "Abdul Karim",
  guardianPhone: "+880 1712-345678",
} as const;

const PERIODS = [
  {
    start: "08:00",
    end: "08:45",
    subject: "Bangla",
    period: 1,
    teacher: "Mr. Habibur Rahman",
    room: "Room 210",
    state: "done",
  },
  {
    start: "08:50",
    end: "09:35",
    subject: "Mathematics",
    period: 2,
    teacher: "Ms. Farzana Rahman",
    room: "Room 210",
    state: "done",
  },
  {
    start: "09:40",
    end: "10:25",
    subject: "English",
    period: 3,
    teacher: "Ms. Tahmina Chowdhury",
    room: "Room 210",
    state: "now",
  },
  {
    start: "10:45",
    end: "11:30",
    subject: "Science",
    period: 4,
    teacher: "Mr. Shafiqul Islam",
    room: "Science lab 2",
    state: "upcoming",
  },
  {
    start: "11:35",
    end: "12:20",
    subject: "Bangladesh and global studies",
    period: 5,
    teacher: "Ms. Nasrin Sultana",
    room: "Room 210",
    state: "upcoming",
  },
  {
    start: "12:25",
    end: "13:10",
    subject: "ICT",
    period: 6,
    teacher: "Mr. Mahmudul Hasan",
    room: "Computer lab",
    state: "upcoming",
  },
] as const;

/** Today's periods; the phone layout leaves out "Period N". */
function routine(compact: boolean): TimelineEntry[] {
  const entries: TimelineEntry[] = PERIODS.map((period) => ({
    kind: "period",
    start: period.start,
    end: period.end,
    title: period.subject,
    meta: `${compact ? "" : `Period ${period.period} · `}${period.teacher} · ${period.room}`,
    state: period.state,
    extra:
      period.state === "upcoming" ? undefined : (
        <Badge tone="success">Present</Badge>
      ),
  }));
  entries.splice(3, 0, {
    kind: "break",
    at: "10:25",
    label: "Break · 20 minutes",
  });
  return entries;
}

const EXAMS = [
  { day: "13", weekday: "Sun", date: "Sun, 13 Dec 2026", subject: "Bangla" },
  { day: "14", weekday: "Mon", date: "Mon, 14 Dec 2026", subject: "English" },
  {
    day: "15",
    weekday: "Tue",
    date: "Tue, 15 Dec 2026",
    subject: "Mathematics",
  },
  { day: "17", weekday: "Thu", date: "Thu, 17 Dec 2026", subject: "Science" },
] as const;

const HOMEWORK: readonly {
  subject: string;
  task: string;
  due: string;
  status: string;
  tone: BadgeTone;
}[] = [
  {
    subject: "Science",
    task: "Label the parts of a plant cell",
    due: "09 Dec 2026",
    status: "Overdue",
    tone: "danger",
  },
  {
    subject: "Mathematics",
    task: "Algebraic expressions, set C",
    due: "11 Dec 2026",
    status: "Due tomorrow",
    tone: "warning",
  },
  {
    subject: "English",
    task: "Paragraph: a winter morning",
    due: "13 Dec 2026",
    status: "Not started",
    tone: "neutral",
  },
  {
    subject: "ICT",
    task: "Draw a flowchart for a bus ticket machine",
    due: "14 Dec 2026",
    status: "In progress",
    tone: "info",
  },
];

function PhotoPlaceholder({ size }: { size: "size-16" | "size-24" }) {
  // TODO(student photo): show the uploaded photo once Student Create stores one.
  return (
    <div
      className={`${size} flex flex-none items-center justify-center rounded-full border border-border bg-muted text-center text-xs text-foreground`}
    >
      Student photo
    </div>
  );
}

function ProfileFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold whitespace-nowrap text-heading tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function GpaPill() {
  return (
    <span className="inline-flex h-10 items-baseline gap-1.5 rounded-full border border-success-border bg-success-bg px-3.5 leading-[38px] whitespace-nowrap">
      <span className="text-xs/[38px] font-medium text-success-text">GPA</span>
      {/* The figure keeps section-title's 28px line; only "GPA" is 38px. */}
      <span className="font-display text-xl font-semibold tracking-[-0.01em] text-success-text tabular-nums">
        4.83
      </span>
    </span>
  );
}

function ResultSummary() {
  return (
    <div className="flex items-center gap-3">
      <GpaPill />
      <div className="flex flex-col">
        <span className="text-sm font-semibold text-heading">Grade A</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          Position 4 of 62 in Eight A
        </span>
      </div>
    </div>
  );
}

function MarksheetButton({ className }: { className?: string }) {
  return (
    <Button
      variant="outline"
      unavailable
      icon={<Icon icon={FileText} size={16} />}
      className={className}
    >
      View marksheet
    </Button>
  );
}

export function StudentDashboard({
  name,
  today,
  sessionYear,
}: {
  name: string;
  today: Date;
  /** The current session's name, e.g. "2026". */
  sessionYear: string;
}) {
  return (
    <>
      <div className="hidden flex-col gap-6 md:flex">
        <StudentDashboardWide name={name} today={today} year={sessionYear} />
      </div>
      <div className="flex flex-col gap-4 md:hidden">
        <StudentDashboardPhone name={name} today={today} year={sessionYear} />
      </div>
    </>
  );
}

type ViewProps = { name: string; today: Date; year: string };

function StudentDashboardWide({ name, today, year }: ViewProps) {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${formatLongDate(today)} · Session ${year}`}
      />

      <CardRow>
        <CardColumn basis="flex-[8_1_480px]">
          <Card className="flex-1">
            <div className="flex flex-1 items-center gap-6 p-6">
              <PhotoPlaceholder size="size-24" />
              <div className="flex min-w-0 flex-1 flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col gap-0.5">
                    <h2 className="text-xl font-semibold">{name}</h2>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      Admission no {PROFILE.admissionNo}
                    </p>
                  </div>
                  <UnavailableLink className="inline-flex min-h-7 items-center gap-1 text-sm font-medium whitespace-nowrap text-link">
                    View profile
                  </UnavailableLink>
                </div>
                <dl className="grid grid-cols-4 gap-4">
                  <ProfileFact
                    label="Class and section"
                    value={`${PROFILE.className} ${PROFILE.section}`}
                  />
                  <ProfileFact label="Roll" value={PROFILE.roll} />
                  <ProfileFact
                    label="Father’s name"
                    value={PROFILE.fatherName}
                  />
                  <ProfileFact
                    label="Guardian phone"
                    value={PROFILE.guardianPhone}
                  />
                </dl>
              </div>
            </div>
          </Card>
        </CardColumn>
        <CardColumn basis="flex-[4_1_240px]">
          <Card className="flex-1">
            <div className="flex flex-1 flex-col gap-4 px-6 py-5">
              <div className="flex flex-col gap-0.5">
                <h2 className="text-lg font-semibold">Latest result</h2>
                <p className="text-sm text-muted-foreground">
                  Half-yearly examination 2026, out of 5.00
                </p>
              </div>
              <ResultSummary />
              <div className="mt-auto">
                <MarksheetButton />
              </div>
            </div>
          </Card>
        </CardColumn>
      </CardRow>

      <StatGrid>
        <StatCard
          label="Classes this week"
          value="32"
          icon={CalendarClock}
          footer="Sunday to Thursday"
        />
        <StatCard
          label="Subjects"
          value="9"
          icon={BookOpen}
          footer="8 core, 1 optional"
        />
        <StatCard
          label="Attendance"
          value="96%"
          icon={CalendarCheck}
          footer="175 of 182 school days"
        />
        <StatCard
          label="Due fees"
          value="$120"
          icon={Wallet}
          footer={<Badge tone="warning">Pay by 15 Dec</Badge>}
        />
      </StatGrid>

      <CardRow>
        <CardColumn basis="flex-[5_1_300px]">
          <Card className="flex-1">
            <CardHeader
              title="Today's routine"
              description={`${formatLongDate(today)} · Class ${PROFILE.className} ${PROFILE.section}`}
              action={<CardAction>Class routine</CardAction>}
            />
            <DayTimeline entries={routine(false)} />
            <TimelineFooter>
              6 periods today · school ends at 13:10
            </TimelineFooter>
          </Card>
        </CardColumn>
        <CardColumn basis="flex-[7_1_420px]">
          <Card>
            <CardHeader
              title="Upcoming exams"
              description="Annual examination 2026"
              action={<CardAction>Exam routine</CardAction>}
            />
            <SummaryTable minWidth="min-w-[520px]">
              <thead>
                <tr>
                  <th scope="col" className={`${headCell(true)} w-[34%]`}>
                    Exam
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[26%]`}>
                    Date
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[20%]`}>
                    Time
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[20%]`}>
                    Room
                  </th>
                </tr>
              </thead>
              <tbody>
                {EXAMS.map((exam) => (
                  <tr key={exam.subject}>
                    <th scope="row" className={bodyCell(true)}>
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-heading">
                          {exam.subject}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Annual examination
                        </span>
                      </div>
                    </th>
                    <td className={bodyCell(true)}>
                      <span className="text-sm whitespace-nowrap text-foreground tabular-nums">
                        {exam.date}
                      </span>
                    </td>
                    <td className={bodyCell(true)}>
                      <span className="text-sm whitespace-nowrap text-foreground tabular-nums">
                        09:00–12:00
                      </span>
                    </td>
                    <td className={bodyCell(true)}>
                      <span className="text-sm whitespace-nowrap text-foreground">
                        Room 210
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SummaryTable>
          </Card>

          <Card className="flex-1">
            <CardHeader
              title="Pending homework"
              description="4 tasks not yet submitted"
              action={<CardAction>All homework</CardAction>}
            />
            <SummaryTable minWidth="min-w-[520px]">
              <thead>
                <tr>
                  <th scope="col" className={`${headCell(true)} w-[50%]`}>
                    Homework
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[24%]`}>
                    Due date
                  </th>
                  <th scope="col" className={`${headCell(true)} w-[26%]`}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {HOMEWORK.map((task) => (
                  <tr key={task.subject}>
                    <th scope="row" className={bodyCell(true)}>
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-heading">
                          {task.subject}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {task.task}
                        </span>
                      </div>
                    </th>
                    <td className={bodyCell(true)}>
                      <span className="text-sm whitespace-nowrap text-foreground tabular-nums">
                        {task.due}
                      </span>
                    </td>
                    <td className={bodyCell(true)}>
                      <Badge tone={task.tone}>{task.status}</Badge>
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

function StudentDashboardPhone({ name, today, year }: ViewProps) {
  return (
    <>
      <PageHeader
        compact
        title="Dashboard"
        description={`${formatWeekdayDate(today)} · Session ${year}`}
      />

      <Card>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-4">
            <PhotoPlaceholder size="size-16" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="text-lg font-semibold">{name}</h2>
              <p className="text-xs text-muted-foreground tabular-nums">
                Admission no {PROFILE.admissionNo}
              </p>
              <p className="text-xs text-foreground">
                Class {PROFILE.className} · Section {PROFILE.section} · Roll{" "}
                {PROFILE.roll}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <ProfileFact label="Father’s name" value={PROFILE.fatherName} />
            <ProfileFact label="Guardian phone" value={PROFILE.guardianPhone} />
          </dl>
        </div>
      </Card>

      <StatGrid compact>
        <StatCard
          compact
          label="Classes this week"
          value="32"
          footer="Sun to Thu"
        />
        <StatCard
          compact
          label="Subjects"
          value="9"
          footer="8 core, 1 optional"
        />
        <StatCard
          compact
          label="Attendance"
          value="96%"
          footer="175 of 182 days"
        />
        <StatCard
          compact
          label="Due fees"
          value="$120"
          footer={<Badge tone="warning">Pay by 15 Dec</Badge>}
        />
      </StatGrid>

      <Card className="flex-1">
        <CardHeader
          compact
          title="Today's routine"
          description={`${formatLongDate(today)} · Class ${PROFILE.className} ${PROFILE.section}`}
        />
        <DayTimeline compact entries={routine(true)} />
        <TimelineFooter compact>
          6 periods today · school ends at 13:10
        </TimelineFooter>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Pending homework"
          description="4 tasks not yet submitted"
        />
        <ul>
          {HOMEWORK.map((task) => (
            <li
              key={task.subject}
              className="flex flex-col gap-0.5 px-4 py-3 [&+&]:border-t [&+&]:border-border"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-heading">
                  {task.subject}
                </span>
                <Badge tone={task.tone}>{task.status}</Badge>
              </div>
              <span className="text-xs text-foreground">{task.task}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                Due {task.due}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Upcoming exams"
          description="Annual examination 2026"
        />
        <ul className="px-4 py-2">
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
                <span className="text-xs text-muted-foreground">
                  Annual examination
                </span>
                <span className="text-xs text-foreground tabular-nums">
                  09:00–12:00 · Room 210
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader
          compact
          title="Latest result"
          description="Half-yearly examination 2026"
        />
        <div className="flex flex-col gap-3 p-4">
          <ResultSummary />
          <MarksheetButton className="h-10 w-full" />
        </div>
      </Card>
    </>
  );
}
