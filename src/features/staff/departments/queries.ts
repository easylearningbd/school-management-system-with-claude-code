// Reads for the Department page (A-49). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { STAFF_PATH } from "../entities";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { offeredTeachers } from "@/features/staff/teachers";
import { managerLabel } from "./rules";
import type { DepartmentRow, ManagerChoice } from "./schemas";

/** One page of departments, sorted by name. */
export function listDepartments(
  searchParams: SearchParams,
): Promise<ListPage<DepartmentRow>> {
  return listPage(
    STAFF_PATH.departments,
    searchParams,
    () => prisma.department.count(),
    async ({ skip, take }) => {
      const departments = await prisma.department.findMany({
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip,
        take,
        select: {
          id: true,
          name: true,
          status: true,
          managerUserId: true,
          manager: { select: { name: true } },
        },
      });
      return departments.map((department) => ({
        id: department.id,
        name: department.name,
        status: department.status,
        managerUserId: department.managerUserId,
        managerName: department.manager?.name ?? null,
      }));
    },
  );
}

/**
 * The Select Manager options, by name, each with its email so two teachers
 * with the same name can be told apart: the teachers who aren't inactive
 * staff (BR-P6), and the inactive ones who manage a department now, which
 * the form offers to that department only.
 */
export async function managerChoices(): Promise<ManagerChoice[]> {
  const managers = await prisma.department.findMany({
    where: { managerUserId: { not: null } },
    select: { managerUserId: true },
    distinct: ["managerUserId"],
  });
  const kept = managers.flatMap((row) =>
    row.managerUserId === null ? [] : [row.managerUserId],
  );
  const teachers = await prisma.user.findMany({
    where: offeredTeachers(kept),
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      staff: { select: { status: true } },
    },
  });
  return teachers.map((teacher) => {
    const status = teacher.staff?.status ?? "ACTIVE";
    return {
      id: teacher.id,
      label: choiceLabel(managerLabel(teacher), status),
      inactive: status === "INACTIVE",
    };
  });
}
