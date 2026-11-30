import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { forbidden, notFound, serverError, teacherOwnsTestPackage, unauthorized } from "@/lib/guards";
import { grantTestReward } from "@/lib/rewards";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Müəllim bitmiş cəhddə sualı əl ilə "düzgün" sayır və ya bunu geri alır.
 * Bal (score) yenidən hesablanır – nəticə, reytinq və aylıq cədvəl buna görə dəyişir.
 * Body: { questionId, correct: boolean }
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const body = await req.json().catch(() => ({}));
    const questionId = typeof body.questionId === "string" ? body.questionId : "";
    const correct = body.correct === true;
    if (!questionId) return NextResponse.json({ error: "Sual seçilməyib" }, { status: 400 });

    const attempt = await prisma.studentAttempt.findUnique({
      where: { id },
      select: {
        id: true, packageId: true, finishedAt: true, questionIds: true,
        package: { select: { rewardEnabled: true, rewardAuto: true, group: { select: { teacherId: true } } } },
      },
    });
    if (!attempt) return notFound();
    const allowed =
      user.role === "ADMIN" ||
      (user.role === "TEACHER" && (attempt.package.group?.teacherId === user.id || (await teacherOwnsTestPackage(user.id, attempt.packageId))));
    if (!allowed) return forbidden();
    if (!attempt.finishedAt) return NextResponse.json({ error: "Test hələ bitməyib" }, { status: 400 });

    const row = await prisma.studentAnswer.findUnique({ where: { attemptId_questionId: { attemptId: id, questionId } } });

    if (correct) {
      if (row?.isCorrect) return NextResponse.json({ ok: true });
      if (row) {
        await prisma.studentAnswer.update({ where: { id: row.id }, data: { isCorrect: true, status: "APPROVED", overridden: true } });
      } else {
        // Cavabsız sual: yalnız bu cəhdin sualıdırsa
        const belongs = attempt.questionIds.length
          ? attempt.questionIds.includes(questionId)
          : !!(await prisma.question.findFirst({ where: { id: questionId, packageId: attempt.packageId }, select: { id: true } }));
        if (!belongs) return NextResponse.json({ error: "Sual bu testə aid deyil" }, { status: 400 });
        await prisma.studentAnswer.create({ data: { attemptId: id, questionId, answer: "", isCorrect: true, status: "APPROVED", overridden: true } });
      }
    } else {
      if (!row?.overridden) return NextResponse.json({ ok: true });
      if (!row.answer) await prisma.studentAnswer.delete({ where: { id: row.id } });
      else await prisma.studentAnswer.update({ where: { id: row.id }, data: { isCorrect: false, overridden: false } });
    }

    const score = await prisma.studentAnswer.count({ where: { attemptId: id, isCorrect: true } });
    await prisma.studentAttempt.update({ where: { id }, data: { score } });

    // Nəticə həddi keçdisə avtomatik mükafat (əvvəl verilməyibsə)
    if (correct && attempt.package.rewardEnabled && attempt.package.rewardAuto) {
      try { await grantTestReward(id); } catch (e) { console.error("Mükafat xətası:", e); }
    }
    return NextResponse.json({ ok: true, score });
  } catch (error) {
    return serverError(error);
  }
}
