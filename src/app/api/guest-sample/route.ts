import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const refresh = url.searchParams.has("refresh");
  if (!refresh && cookies().has("mindvault-guest-lessons")) {
    return NextResponse.redirect(new URL("/try", request.url));
  }
  const lessons = await prisma.lesson.findMany({ where: { isPublished: true }, select: { id: true } });
  for (let i = lessons.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lessons[i], lessons[j]] = [lessons[j], lessons[i]];
  }
  const response = NextResponse.redirect(new URL(refresh ? "/try?fresh=1" : "/try", request.url));
  response.cookies.set("mindvault-guest-lessons", JSON.stringify(lessons.slice(0, 10).map((lesson) => lesson.id)), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
  return response;
}
