// Change history
// - 2026-12-17: Created the admin class student management route that renders the student list for one class.

import AdminClassStudentsManager from "@/components/admin/AdminClassStudentsManager";

export default function AdminClassStudentsPage({ params }: { params: { id: string } }) {
  return <AdminClassStudentsManager classroomId={params.id} />;
}
