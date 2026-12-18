// The Marks Register pages, shared by A-23/A-24 (admin) and T-08/T-09
// (teacher): the same list, grid and rights (OQ-3). The page that renders
// one checks the role first. Everything is the working session's (BR-G4).
import { Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { SearchParams } from "@/lib/pagination";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { marksRegisterNewPath, type MarksEditorRole } from "../../entities";
import { createMarksRegister, updateMarksRegister } from "../actions";
import {
  getMarksRegisterForEdit,
  listMarksRegisters,
  marksRegisterFilterOptions,
  marksRegisterFormOptions,
} from "../queries";
import { MarksRegisterEditForm } from "./marks-register-edit-form";
import { MarksRegisterForm } from "./marks-register-form";
import { MarksRegisterList } from "./marks-register-list";

export async function MarksRegisterListPage({
  role,
  searchParams,
}: {
  role: MarksEditorRole;
  searchParams: SearchParams;
}) {
  const session = await getWorkingSession();
  const sessionId = session?.id ?? null;
  const filterOptions = await marksRegisterFilterOptions(role, sessionId);
  const list = await listMarksRegisters(
    role,
    searchParams,
    sessionId,
    filterOptions,
  );
  return (
    <>
      <PageHeader
        title="Marks Register"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Marks Register" },
        ]}
        actions={
          <ButtonLink
            href={marksRegisterNewPath(role)}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Marks Register
          </ButtonLink>
        }
      />
      <MarksRegisterList
        role={role}
        list={list}
        filterOptions={filterOptions}
      />
    </>
  );
}

export async function MarksRegisterAddPage({
  role,
}: {
  role: MarksEditorRole;
}) {
  const classes = await marksRegisterFormOptions();
  return (
    <MarksRegisterForm
      role={role}
      classes={classes}
      save={createMarksRegister}
    />
  );
}

/** An id that is not a register of the working session shows 404. */
export async function MarksRegisterEditPage({
  role,
  id,
}: {
  role: MarksEditorRole;
  id: string;
}) {
  const registerId = parseRecordId(id);
  if (registerId === null) notFound();
  const session = await getWorkingSession();
  const register = await getMarksRegisterForEdit(
    role,
    session?.id ?? null,
    registerId,
  );
  if (!register) notFound();
  return (
    <MarksRegisterEditForm
      role={role}
      register={register}
      save={updateMarksRegister.bind(null, register.id)}
    />
  );
}
