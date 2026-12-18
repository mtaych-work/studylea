// Change history
// - 2026-12-17: Created admin class edit page with class details and student management.

import { notFound } from "next/navigation";
import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
import AdminClassEditPage from "@/components/admin/AdminClassEditPage";

export default async function AdminClassEditPageRoute({ params }: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session || session.user.role?.toUpperCase() !== "ADMIN") {
    notFound();
  }

  const { id } = await params;

  const cls = await prisma.class.findUnique({
    where: { id },
    select: { id: true, name: true, description: true },
  });

  if (!cls) {
    notFound();
  }

  return <AdminClassEditPage initialClass={cls} />;
}