// Shown while a Homework page loads (PRD §8.4: skeletons for tables). It
// lives in the (homework) route group so it does not also wrap the question
// pages, which have their own: with two nested loading boundaries, notFound()
// on /questions/[id]/edit sometimes left the response unfinished (a React
// streaming error in Next 16.5.1).
import { ListSkeleton } from "@/components/shared/two-panel-skeleton";

export default function TeacherHomeworkLoading() {
  return <ListSkeleton />;
}
