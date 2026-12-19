import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { LEAVE_PATH } from "../../entities";
import {
  LeaveAttachmentLink,
  LeaveStatusBadge,
} from "../../components/leave-cells";
import { dayCount, formatLeaveDates } from "../../rules";
import type { MyLeaveRequest } from "../queries";

// S-07's eye: a decided request, read-only (no design; the fields of the
// form, its status and who decided it). A Pending one opens in the form.

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium wrap-anywhere text-heading">
        {children}
      </dd>
    </div>
  );
}

export function MyLeaveView({ request }: { request: MyLeaveRequest }) {
  const list = LEAVE_PATH.student.list;
  return (
    <>
      <PageHeader
        title="Leave Request"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.student },
          { label: "Leave Request", href: list },
          { label: "View" },
        ]}
      />
      <Card>
        <CardHeader title="Leave Request Details" />
        <div className="flex flex-col gap-6 p-6">
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <Item label="Leave Type">{request.leaveType}</Item>
            <Item label="Leave Date">
              {formatLeaveDates(request.startDate, request.endDate)}
            </Item>
            <Item label="Days">{dayCount(request.days)}</Item>
            <Item label="Status">
              <LeaveStatusBadge status={request.status} />
            </Item>
            <Item label="Approved By">{request.approvedBy ?? "—"}</Item>
            <Item label="Attachment">
              <LeaveAttachmentLink
                attachment={request.attachment}
                name="this leave request"
              />
            </Item>
            <div className="sm:col-span-2 lg:col-span-3">
              <Item label="Description">
                {request.description === "" ? (
                  "—"
                ) : (
                  <span className="whitespace-pre-line">
                    {request.description}
                  </span>
                )}
              </Item>
            </div>
          </dl>
          <div className="flex justify-end">
            <ButtonLink
              href={list}
              variant="outline"
              icon={<Icon icon={ArrowLeft} size={16} />}
            >
              Back
            </ButtonLink>
          </div>
        </div>
      </Card>
    </>
  );
}
