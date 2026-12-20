import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { canViewClassroomLeaderboard, computeMaxGroupSize } from "@/lib/leaderboard";

type Context = { params: { id: string; groupId: string } };

export async function PATCH(request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const access = await canViewClassroomLeaderboard(
    params.id,
    session.user.id,
    session.user.role,
  );
  if (!access.allowed) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const group = await prisma.studyGroup.findFirst({
    where: { id: params.groupId, classroomId: params.id },
    include: { members: true },
  });
  if (!group) {
    return NextResponse.json({ error: "Challenge group not found." }, { status: 404 });
  }

  const isLeader =
    group.createdById === session.user.id ||
    group.members.some((m) => m.userId === session.user.id && m.role === "LEADER");
  const canManage = access.isAdmin || access.isTutor || isLeader;

  try {
    const body = await request.json();

    // Voluntary leave by a non-leader member
    if (body.action === "leave") {
      const membership = group.members.find((m) => m.userId === session.user.id);
      if (!membership) {
        return NextResponse.json({ error: "You are not a member of this group." }, { status: 400 });
      }
      if (membership.role === "LEADER" && group.members.length > 1) {
        // Transfer leadership to the next member
        const nextLeader = group.members.find((m) => m.userId !== session.user.id)!;
        await prisma.$transaction([
          prisma.studyGroupMember.delete({ where: { id: membership.id } }),
          prisma.studyGroupMember.update({ where: { id: nextLeader.id }, data: { role: "LEADER" } }),
          prisma.studyGroup.update({ where: { id: group.id }, data: { createdById: nextLeader.userId } }),
        ]);
      } else if (group.members.length <= 1) {
        await prisma.studyGroup.delete({ where: { id: group.id } });
      } else {
        await prisma.studyGroupMember.delete({ where: { id: membership.id } });
      }
      return NextResponse.json({ success: true });
    }

    if (!canManage) {
      return NextResponse.json(
        { error: "Only the group creator or the tutor can edit this group." },
        { status: 403 },
      );
    }

    const updateData: { name?: string; description?: string | null } = {};
    if (typeof body.name === "string") {
      const name = body.name.trim().slice(0, 80);
      if (!name) return NextResponse.json({ error: "Group name cannot be empty." }, { status: 400 });
      const duplicate = await prisma.studyGroup.findFirst({
        where: {
          classroomId: params.id,
          id: { not: group.id },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: "Another challenge group already uses that name." },
          { status: 409 },
        );
      }
      updateData.name = name;
    }
    if (typeof body.description === "string") {
      updateData.description = body.description.trim().slice(0, 300) || null;
    }

    // Add single member
    if (typeof body.addUserId === "string" && body.addUserId.trim()) {
      const addUserId = body.addUserId.trim();
      const activeStudentsCount = await prisma.classroomMember.count({
        where: { classroomId: params.id, status: "ACTIVE", user: { role: "STUDENT" } },
      });
      const maxGroupSize = computeMaxGroupSize(activeStudentsCount);
      if (group.members.length >= maxGroupSize) {
        return NextResponse.json(
          { error: `This group has reached the maximum size of ${maxGroupSize} member(s).` },
          { status: 400 },
        );
      }
      const isStudentInClass = await prisma.classroomMember.findFirst({
        where: { classroomId: params.id, userId: addUserId, status: "ACTIVE", user: { role: "STUDENT" } },
        select: { id: true },
      });
      if (!isStudentInClass) {
        return NextResponse.json({ error: "Student is not an active member of this classroom." }, { status: 400 });
      }
      const existing = await prisma.studyGroupMember.findFirst({
        where: { classroomId: params.id, userId: addUserId },
        include: { group: { select: { name: true } } },
      });
      if (existing) {
        return NextResponse.json(
          { error: `This student is already in group "${existing.group.name}".` },
          { status: 409 },
        );
      }
      await prisma.studyGroupMember.create({
        data: {
          groupId: group.id,
          classroomId: params.id,
          userId: addUserId,
          role: group.members.length === 0 ? "LEADER" : "MEMBER",
        },
      });
    }

    // Remove single member
    if (typeof body.removeUserId === "string" && body.removeUserId.trim()) {
      const removeUserId = body.removeUserId.trim();
      const target = group.members.find((m) => m.userId === removeUserId);
      if (target) {
        if (target.role === "LEADER" && !access.isTutor && !access.isAdmin) {
          return NextResponse.json(
            { error: "Group leader cannot remove themselves; delete the group or leave instead." },
            { status: 400 },
          );
        }
        await prisma.studyGroupMember.delete({ where: { id: target.id } });
        if (target.role === "LEADER") {
          const remaining = group.members.find((m) => m.userId !== removeUserId);
          if (remaining) {
            await prisma.$transaction([
              prisma.studyGroupMember.update({ where: { id: remaining.id }, data: { role: "LEADER" } }),
              prisma.studyGroup.update({ where: { id: group.id }, data: { createdById: remaining.userId } }),
            ]);
          }
        }
      }
    }

    const updated =
      Object.keys(updateData).length > 0
        ? await prisma.studyGroup.update({ where: { id: group.id }, data: updateData })
        : group;

    return NextResponse.json({ group: updated });
  } catch (err) {
    console.error("Update study group error:", err);
    return NextResponse.json({ error: "Could not update challenge group." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const access = await canViewClassroomLeaderboard(
    params.id,
    session.user.id,
    session.user.role,
  );
  if (!access.allowed) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const group = await prisma.studyGroup.findFirst({
    where: { id: params.groupId, classroomId: params.id },
    include: { members: true },
  });
  if (!group) {
    return NextResponse.json({ error: "Challenge group not found." }, { status: 404 });
  }

  const isLeader =
    group.createdById === session.user.id ||
    group.members.some((m) => m.userId === session.user.id && m.role === "LEADER");
  if (!access.isAdmin && !access.isTutor && !isLeader) {
    return NextResponse.json(
      { error: "Only the group creator or the tutor can delete this group." },
      { status: 403 },
    );
  }

  await prisma.studyGroup.delete({ where: { id: group.id } });
  return NextResponse.json({ success: true });
}
