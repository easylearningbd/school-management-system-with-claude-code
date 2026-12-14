// A-12 Time Schedule: PRD §4.3, docs/reference/screenshots/Time Schedule.png.
// Two panels, as A-13 Class Room, without row checkboxes or bulk delete.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import {
  createTimeSchedule,
  deleteTimeSchedule,
  updateTimeSchedule,
} from "@/features/academic/time-schedules/actions";
import { TimeScheduleManager } from "@/features/academic/time-schedules/components/time-schedule-manager";
import { listTimeSchedules } from "@/features/academic/time-schedules/queries";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Time Schedule" };

export default async function TimeSchedulesPage({
  searchParams,
}: PageProps<"/admin/academic/time-schedules">) {
  await requireRole("admin");
  const list = await listTimeSchedules(await searchParams);
  return (
    <>
      <PageHeader
        title="Time Schedule"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Time Schedule" },
        ]}
      />
      <TimeScheduleManager
        list={list}
        actions={{
          create: createTimeSchedule,
          update: updateTimeSchedule,
          remove: deleteTimeSchedule,
        }}
      />
    </>
  );
}
