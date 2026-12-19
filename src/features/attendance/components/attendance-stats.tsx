import {
  CircleX,
  Clock,
  Hourglass,
  SquareCheckBig,
  SquareSplitHorizontal,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import type { AttendanceKind } from "../entities";
import type { AttendanceStats as Stats } from "../queries";
import type { AttendanceStatus } from "../rules";

// "Attendance Statistics" (Daily Attendance 2.png, Subject Attendance
// 2.png; BR-T4): the listed students and their saved records of each
// status on the searched date, 0 before a search. Subject Attendance adds
// Leave (students on approved leave saved as Leave, BR-T5).

const STATUS_CARDS: readonly {
  status: AttendanceStatus;
  label: string;
  footer: string;
  icon: LucideIcon;
}[] = [
  {
    status: "PRESENT",
    label: "Present",
    footer: "Present Today",
    icon: SquareCheckBig,
  },
  { status: "ABSENT", label: "Absent", footer: "Absent Today", icon: CircleX },
  { status: "LATE", label: "Late", footer: "Late Today", icon: Clock },
  {
    status: "HALF_DAY",
    label: "Half Day",
    footer: "Half Day Today",
    icon: SquareSplitHorizontal,
  },
];

const LEAVE_CARD = {
  status: "LEAVE",
  label: "Leave",
  footer: "Leave Today",
  icon: Hourglass,
} as const;

export function AttendanceStats({
  kind,
  stats,
}: {
  kind: AttendanceKind;
  /** null before a search. */
  stats: Stats | null;
}) {
  const cards =
    kind === "subject" ? [...STATUS_CARDS, LEAVE_CARD] : STATUS_CARDS;
  return (
    <section
      aria-labelledby="attendance-statistics"
      className="flex flex-col gap-3"
    >
      <h2
        id="attendance-statistics"
        className="text-lg font-semibold text-heading"
      >
        Attendance Statistics
      </h2>
      {/* Five to a row on a wide screen, as designed: Subject Attendance's
          Leave starts the second row. */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4 xl:grid-cols-5">
        <StatCard
          label="Total Students"
          value={String(stats?.total ?? 0)}
          icon={UserRound}
          footer="In Selected Class Section"
        />
        {cards.map((card) => (
          <StatCard
            key={card.status}
            label={card.label}
            value={String(stats?.counts[card.status] ?? 0)}
            icon={card.icon}
            footer={card.footer}
          />
        ))}
      </div>
    </section>
  );
}
