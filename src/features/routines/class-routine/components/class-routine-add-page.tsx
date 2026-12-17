// The Class Routine Add page, shared by A-15 (admin) and T-05 (teacher):
// the same form and rights (OQ-3). The page that renders it checks the
// role first. Choices come from the working session (BR-G4); the class,
// section and shift from the calendar's filters, when they are real ones.
import { todayAtSchool } from "@/lib/format";
import { getWorkingSession } from "@/lib/session";
import type { RoutineEditorRole } from "../../entities";
import { parseRoutineFilters } from "../calendar";
import { classRoutineAddOptions } from "../queries";
import { ClassRoutineAddForm } from "./class-routine-add-form";

type ClassRoutineAddPageProps = {
  role: RoutineEditorRole;
  searchParams: Record<string, string | string[] | undefined>;
};

export async function ClassRoutineAddPage({
  role,
  searchParams,
}: ClassRoutineAddPageProps) {
  const session = await getWorkingSession();
  const options = await classRoutineAddOptions(session?.id ?? null);
  const { classId, sectionId, shiftId } = parseRoutineFilters(
    searchParams,
    options.classes,
    options.shifts.map((shift) => shift.id),
    todayAtSchool(),
  );
  return (
    <ClassRoutineAddForm
      role={role}
      classes={options.classes}
      shifts={options.shifts}
      slots={options.slots}
      rooms={options.rooms}
      subjects={options.subjects}
      busy={options.busy}
      initial={{ classId, sectionId, shiftId }}
    />
  );
}
