import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notFound, requireStudent, serverError } from "@/lib/guards";

type Ctx = { params: Promise<{ id: string }> };

/** Tələbə: sualı "Yadda saxla" (test işləyərkən) – yalnız öz cəhdində olan sual */
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireStudent();
    if ("response" in auth) return auth.response;
    const { id } = await params;
    const { attemptId } = await req.json().catch(() => ({}));
    const [q, attempt] = await Promise.all([
      prisma.question.findUnique({ where: { id }, select: { id: true, packageId: true } }),
      typeof attemptId === "string"
        ? prisma.studentAttempt.findUnique({ where: { id: attemptId }, select: { studentId: true, packageId: true, questionIds: true } })
        : null,
    ]);
    if (!q || !attempt || attempt.studentId !== auth.user.id) return notFound();
    const inAttempt = attempt.questionIds.length ? attempt.questionIds.includes(q.id) : attempt.packageId === q.packageId;
    if (!inAttempt) return notFound();
    await prisma.pinnedQuestion.upsert({
      where: { studentId_questionId: { studentId: auth.user.id, questionId: id } },
      create: { studentId: auth.user.id, questionId: id },
      update: {},
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}

/** Tələbə: sualı yadda saxlanılanlardan çıxar */
export async function DELETE(_: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireStudent();
    if ("response" in auth) return auth.response;
    const { id } = await params;
    await prisma.pinnedQuestion.deleteMany({ where: { studentId: auth.user.id, questionId: id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
