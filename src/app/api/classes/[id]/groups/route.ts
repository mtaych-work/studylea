import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import {
  MAX_STUDY_GROUPS_PER_CLASSROOM,
  canViewClassroomLeaderboard,
  computeMaxGroupSize,
} from "@/lib/leaderboard";

export async function POST(request: Request, { params }: { params: { id: string } }) {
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

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 300) : "";
    const requestedMemberIds: string[] = Array.isArray(body.memberUserIds)
      ? Array.from(new Set(body.memberUserIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)))
      : [];

    if (!name) {
      return NextResponse.json({ error: "Group name is required." }, { status: 400 });
    }

    const [groupCount, activeStudentsCount, existingName] = await Promise.all([
      prisma.studyGroup.count({ where: { classroomId: params.id } }),
      prisma.classroomMember.count({
        where: { classroomId: params.id, status: "ACTIVE", user: { role: "STUDENT" } },
      }),
      prisma.studyGroup.findFirst({
        where: {
          classroomId: params.id,
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      }),
    ]);

    if (groupCount >= MAX_STUDY_GROUPS_PER_CLASSROOM) {
      return NextResponse.json(
        { error: `Maximum of ${MAX_STUDY_GROUPS_PER_CLASSROOM} challenge groups have already been created for this classroom. No more groups can be created.` },
        { status: 400 },
      );
    }

    if (access.isStudent) {
      const createdByStudent = await prisma.studyGroup.findFirst({
        where: { classroomId: params.id, createdById: session.user.id },
        select: { id: true, name: true },
      });
      if (createdByStudent) {
        return NextResponse.json(
          { error: `You have already created a challenge group ("${createdByStudent.name}"). Delete your existing group first if you want to create a new one.` },
          { status: 409 },
        );
      }
    }

    if (existingName) {
      return NextResponse.json(
        { error: "A challenge group with that name already exists in this classroom." },
        { status: 409 },
      );
    }

    const maxGroupSize = computeMaxGroupSize(activeStudentsCount);

    // Build initial member list
    const memberIdsSet = new Set<string>(requestedMemberIds);
    if (access.isStudent) {
      memberIdsSet.add(session.user.id);
    }
    const candidateIds = Array.from(memberIdsSet);

    if (candidateIds.length > maxGroupSize) {
      return NextResponse.json(
        { error: `Group size cannot exceed ${maxGroupSize} member(s) for this classroom.` },
        { status: 400 },
      );
    }

    // Check student isn't already in a group in this classroom
    if (candidateIds.length > 0) {
      const validMembers = await prisma.classroomMember.findMany({
        where: {
          classroomId: params.id,
          userId: { in: candidateIds },
          status: "ACTIVE",
          user: { role: "STUDENT" },
        },
        select: { userId: true },
      });
      if (validMembers.length !== candidateIds.length) {
        return NextResponse.json(
          { error: "All members must be active students in this classroom." },
          { status: 400 },
        );
      }

      const alreadyGrouped = await prisma.studyGroupMember.findMany({
        where: { classroomId: params.id, userId: { in: candidateIds } },
        select: { userId: true, group: { select: { name: true } } },
      });
      if (alreadyGrouped.length > 0) {
        return NextResponse.json(
          {
            error: alreadyGrouped.some((g) => g.userId === session.user.id)
              ? "You are already in a challenge group in this classroom."
              : `One or more selected students already belong to another group (${alreadyGrouped[0].group.name}).`,
          },
          { status: 409 },
        );
      }
    }

    const created = await prisma.studyGroup.create({
      data: {
        classroomId: params.id,
        name,
        description: description || null,
        createdById: session.user.id,
        ...(candidateIds.length > 0
          ? {
              members: {
                create: candidateIds.map((userId, idx) => ({
                  classroomId: params.id,
                  userId,
                  role:
                    access.isStudent
                      ? userId === session.user.id
                        ? "LEADER"
                        : "MEMBER"
                      : idx === 0
                        ? "LEADER"
                        : "MEMBER",
                })),
              },
            }
          : {}),
      },
      include: {
        members: {
          include: { user: { select: { id: true, studentId: true, name: true } } },
        },
      },
    });

    return NextResponse.json({ group: created }, { status: 201 });
  } catch (err) {
    console.error("Create study group error:", err);
    return NextResponse.json({ error: "Could not create challenge group." }, { status: 500 });
  }
}
