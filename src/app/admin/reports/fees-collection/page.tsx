// A-61 Fees Collection: PRD §4.3 Reports ▸ Report, Admin Dashboard/Fees
// Collection 2.png. Admin only. The active (not reverted) payments made
// from one date to another (default: the 1st of this month to today,
// school time), from any session, filtered by the Class and Section of the
// fee's fees assign, with the totals by payment method. Printed, only the
// report's sheet shows, on A4 landscape.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { FeesCollectionFilters } from "@/features/reports/fees-collection/components/fees-collection-filters";
import { FeesCollectionReport } from "@/features/reports/fees-collection/components/fees-collection-report";
import { getFeesCollectionReport } from "@/features/reports/fees-collection/queries";
import { feesCollectionPdfName } from "@/features/reports/fees-collection/rules";
import { parseCollectionSearch } from "@/features/reports/fees-collection/schemas";
import { studentListClasses } from "@/features/students/students/queries";
import { formatDateTime, todayAtSchool } from "@/lib/format";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Fees Collection" };

const PRINT_PAGE =
  "@media print { @page { size: A4 landscape; margin: 12mm; } }";

export default async function FeesCollectionPage({
  searchParams,
}: PageProps<"/admin/reports/fees-collection">) {
  await requireRole("admin");
  const today = todayAtSchool();
  const classes = await studentListClasses();
  const parsed = parseCollectionSearch(await searchParams, classes, today);
  const search = parsed.search;
  const report = search ? await getFeesCollectionReport(search) : null;
  // A new search (or an odd URL) mounts the cards again with its values.
  const searchKey = JSON.stringify([parsed.values, parsed.errors]);

  return (
    <>
      <style>{PRINT_PAGE}</style>
      <div className="print:hidden">
        <PageHeader
          title="Fees Collection"
          breadcrumb={[
            { label: "Home", href: DASHBOARD_PATH.admin },
            { label: "Fees Collection" },
          ]}
        />
      </div>
      <div className="flex flex-col gap-6">
        <Card className="print:hidden">
          <CardHeader title="Filtering" />
          <FeesCollectionFilters
            key={searchKey}
            classes={classes}
            values={parsed.values}
            errors={parsed.errors}
            today={today}
          />
        </Card>
        {report && search ? (
          <FeesCollectionReport
            key={searchKey}
            report={report}
            meta={parsed.meta}
            fileName={feesCollectionPdfName(search.from, search.to)}
            printedAt={formatDateTime(new Date())}
          />
        ) : null}
      </div>
    </>
  );
}
