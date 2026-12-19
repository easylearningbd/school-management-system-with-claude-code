// Shown while an Online Admission page loads (PRD §8.4: skeletons for
// tables). The only loading boundary above the View page.
import { ListSkeleton } from "@/components/shared/two-panel-skeleton";

export default function OnlineAdmissionLoading() {
  return <ListSkeleton />;
}
