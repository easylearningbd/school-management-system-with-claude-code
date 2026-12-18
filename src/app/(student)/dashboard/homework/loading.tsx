// Shown while the student's Homework pages load (PRD §8.4: skeletons for
// tables). The only loading boundary above /dashboard/homework/[id].
import { ListSkeleton } from "@/components/shared/two-panel-skeleton";

export default function StudentHomeworkLoading() {
  return <ListSkeleton />;
}
