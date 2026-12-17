// The Class Routine calendar page, shared by A-14 (admin) and T-04
// (teacher): teachers have the admin's rights on it (OQ-3, decided Dec
// 2026). The page that renders it checks the role first. The routine is
// the working session's (BR-G4); the filters come from the URL and only
// real choices count.
import { Download, Plus, SquarePen } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { todayAtSchool } from "@/lib/format";
import { getWorkingSession } from "@/lib/session";
import { classRoutineNewPath, type RoutineEditorRole } from "../../entities";
import { parseRoutineFilters, routineHref } from "../calendar";
import { classRoutineCalendar, classRoutineFilterChoices } from "../queries";
import { CLASS_ROUTINE_MESSAGES as M, classSectionName } from "../rules";
import { RoutineCalendar } from "./routine-calendar";
import { RoutineFilters } from "./routine-filters";

type ClassRoutinePageProps = {
  role: RoutineEditorRole;
  searchParams: Record<string, string | string[] | undefined>;
};

export async function ClassRoutinePage({
  role,
  searchParams,
}: ClassRoutinePageProps) {
  const [session, choices] = await Promise.all([
    getWorkingSession(),
    classRoutineFilterChoices(),
  ]);
  const today = todayAtSchool();
  const filters = parseRoutineFilters(
    searchParams,
    choices.classes,
    choices.shifts.map((shift) => shift.id),
    today,
  );
  const chosenClass = choices.classes.find((c) => c.id === filters.classId);
  const chosenSection = chosenClass?.sections.find(
    (section) => section.id === filters.sectionId,
  );
  const picked =
    chosenClass && chosenSection
      ? {
          classId: chosenClass.id,
          sectionId: chosenSection.id,
          name: classSectionName(chosenClass.label, chosenSection.label),
        }
      : null;
  const data =
    session && picked
      ? await classRoutineCalendar(
          role,
          session.id,
          picked.classId,
          picked.sectionId,
          filters.shiftId,
        )
      : null;

  return (
    <>
      <PageHeader
        title="Class Routine"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Class Routine" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink
              href={routineHref(classRoutineNewPath(role), {
                classId: filters.classId,
                sectionId: filters.sectionId,
                shiftId: filters.shiftId,
              })}
              size="lg"
              icon={<Icon icon={Plus} size={16} />}
            >
              Add
            </ButtonLink>
            {/* OQ-28: not designed yet. */}
            <Button
              variant="outline"
              size="lg"
              unavailable
              icon={<Icon icon={SquarePen} size={16} />}
            >
              Bulk Update
            </Button>
            <Button
              variant="outline"
              size="lg"
              unavailable
              icon={<Icon icon={Download} size={16} />}
            >
              Export
            </Button>
          </div>
        }
      />
      <Card>
        <RoutineFilters
          classes={choices.classes}
          shifts={choices.shifts}
          filters={filters}
        />
        {!session ? (
          <EmptyState title={SESSION_MESSAGES.none} message="" />
        ) : !picked || !data ? (
          <EmptyState title={M.chooseClassSection} message="" />
        ) : data.slots.length === 0 ? (
          <EmptyState title={M.noSlots} message="" />
        ) : (
          <>
            {data.subjects.length === 0 ? (
              <div className="px-6 pt-4">
                <Alert tone="info" title={M.noSubjectAssign(picked.name)} />
              </div>
            ) : null}
            <RoutineCalendar
              classId={picked.classId}
              sectionId={picked.sectionId}
              shiftId={filters.shiftId}
              classSection={picked.name}
              week={filters.week}
              today={today}
              data={data}
            />
          </>
        )}
      </Card>
    </>
  );
}
