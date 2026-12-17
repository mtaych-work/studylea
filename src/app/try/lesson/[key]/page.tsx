import LessonView from "@/components/LessonView";

export default function GuestLessonPage({ params }: { params: { key: string } }) {
  return <LessonView params={params} guestMode />;
}
