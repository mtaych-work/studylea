import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorClassroomEditPage from "@/components/tutor/TutorClassroomEditPage";

export default async function TutorClassroomEditRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const { id } = await params;
  const isAdmin = role === "ADMIN";

  const [classroom, classes] = await Promise.all([
    prisma.classroom.findFirst({
      where: isAdmin ? { id } : { id, createdById: session.user.id },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, studentId: true },
            },
          },
          orderBy: { joinedAt: "asc" },
        },
      },
    }),
    prisma.class.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        members: {
          where: { role: "STUDENT", status: "ACTIVE" },
          select: { id: true },
        },
      },
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  if (!classroom) notFound();

  return (
    <TutorClassroomEditPage
      initialClassroom={{
        id: classroom.id,
        name: classroom.name,
        subject: classroom.subject,
        description: classroom.description ?? "",
        classId: classroom.classId ?? null,
        members: classroom.members.map((m) => ({
          id: m.id,
          role: m.role,
          status: m.status,
          joinedAt: m.joinedAt.toISOString(),
          user: m.user,
        })),
      }}
      availableClasses={classes.map((cls) => ({
        id: cls.id,
        name: cls.name,
        description: cls.description,
        studentCount: cls.members.length,
      }))}
    />
  );
}
