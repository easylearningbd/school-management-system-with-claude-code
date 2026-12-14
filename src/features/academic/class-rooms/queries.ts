// Reads for the Class Room page (A-13). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { ACADEMIC_PATH } from "../entities";
import type { ClassRoomRow } from "./schemas";

/** One page of rooms, oldest first (as the Class page lists its rows). */
export function listClassRooms(
  searchParams: SearchParams,
): Promise<ListPage<ClassRoomRow>> {
  return listPage(
    ACADEMIC_PATH.classRooms,
    searchParams,
    () => prisma.classRoom.count(),
    ({ skip, take }) =>
      prisma.classRoom.findMany({
        orderBy: { id: "asc" },
        skip,
        take,
        select: { id: true, roomNo: true, capacity: true, status: true },
      }),
  );
}
