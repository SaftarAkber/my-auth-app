import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudent, serverError } from "@/lib/guards";
import { ITEM_COMMENT_SELECT } from "@/lib/reviewComments";

/** Tələbə: öz bildirdiyi suallar və müəllimin onlara yazdığı cavablar (yalnız özü görür) */
export async function GET() {
  try {
    const auth = await requireStudent();
    if ("response" in auth) return auth.response;
    const rows = await prisma.questionReport.findMany({
      where: { studentId: auth.user.id, question: { package: { deletedAt: null } } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, text: true, createdAt: true, resolvedAt: true, attemptId: true,
        question: { select: { id: true, text: true, imageUrl: true, package: { select: { name: true } } } },
        comments: { orderBy: { createdAt: "asc" }, select: ITEM_COMMENT_SELECT },
      },
    });
    return NextResponse.json({ items: rows });
  } catch (error) {
    return serverError(error);
  }
}
