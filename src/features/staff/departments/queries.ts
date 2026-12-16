// Reads for the Department page (A-49). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { STAFF_PATH } from "../entities";
import { MANAGER_ROLE, managerLabel } from "./rules";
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
 * The Select Manager options: every teacher account, by name, each with its
 * email so two teachers with the same name can be told apart.
 */
export async function managerChoices(): Promise<ManagerChoice[]> {
  const teachers = await prisma.user.findMany({
    where: { role: MANAGER_ROLE },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, email: true },
  });
  return teachers.map((teacher) => ({
    id: teacher.id,
    label: managerLabel(teacher),
  }));
}
