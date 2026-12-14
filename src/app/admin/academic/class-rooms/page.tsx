// A-13 Class Room: PRD §4.3, docs/reference/screenshots/Class Room.png.
// Two panels, as A-02 Class, without row checkboxes or bulk delete.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import {
  createClassRoom,
  deleteClassRoom,
  updateClassRoom,
} from "@/features/academic/class-rooms/actions";
import { ClassRoomManager } from "@/features/academic/class-rooms/components/class-room-manager";
import { listClassRooms } from "@/features/academic/class-rooms/queries";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Room" };

export default async function ClassRoomsPage({
  searchParams,
}: PageProps<"/admin/academic/class-rooms">) {
  await requireRole("admin");
  const list = await listClassRooms(await searchParams);
  return (
    <>
      <PageHeader
        title="Class Room"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Class Room" },
        ]}
      />
      <ClassRoomManager
        list={list}
        actions={{
          create: createClassRoom,
          update: updateClassRoom,
          remove: deleteClassRoom,
        }}
      />
    </>
  );
}
