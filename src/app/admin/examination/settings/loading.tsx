// Shown while Examination Settings loads: the card with its one field.
import { Card } from "@/components/shared/card";
import {
  SkeletonBar,
  SkeletonPage,
} from "@/components/shared/two-panel-skeleton";

export default function ExamSettingsLoading() {
  return (
    <SkeletonPage>
      <Card>
        <div className="border-b border-border px-6 py-5">
          <SkeletonBar className="h-5 w-44" />
        </div>
        <div className="flex flex-col gap-6 p-6">
          <div className="flex flex-col gap-2 md:w-1/2 md:pr-3">
            <SkeletonBar className="h-4 w-56" />
            <SkeletonBar className="h-10 w-full rounded-lg" />
          </div>
          <SkeletonBar className="ml-auto h-10 w-24 rounded-lg" />
        </div>
      </Card>
    </SkeletonPage>
  );
}
