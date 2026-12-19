// Shown while the student's Leave pages load (PRD §8.4: skeletons for
// tables). The only loading boundary above /new and /[id].
import { ListSkeleton } from "@/components/shared/two-panel-skeleton";

export default function MyLeaveLoading() {
  return <ListSkeleton />;
}
