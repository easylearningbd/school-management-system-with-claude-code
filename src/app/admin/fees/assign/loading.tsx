// Shown while a Fees Assign page loads (PRD §8.4: skeletons for tables).
// The only loading boundary above /new and /[id]/edit.
import { ListSkeleton } from "@/components/shared/two-panel-skeleton";

export default function FeesAssignLoading() {
  return <ListSkeleton />;
}
