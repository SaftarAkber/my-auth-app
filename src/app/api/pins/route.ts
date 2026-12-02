import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudent, serverError } from "@/lib/guards";

/**
 * Tələbənin yadda saxladığı suallar. Sual istənilən vaxt görünür;
 * düzgün cavab və tələbənin cavabı yalnız o sualın olduğu cəhdi bitirdikdən sonra göstərilir.
 */
export async function GET() {
  try {
    const auth = await requireStudent();
    if ("response" in auth) return auth.response;
    const me = auth.user.id;
    const pins = await prisma.pinnedQuestion.findMany({
      where: { studentId: me },
      orderBy: { createdAt: "desc" },
      select: {
        createdAt: true,
        question: {
          select: {
            id: true, text: true, type: true, options: true, imageUrl: true, correctAnswer: true, packageId: true,
            package: { select: { id: true, name: true, deletedAt: true } },
          },
        },
      },
    });
    const qids = pins.map((p) => p.question.id);
    const pkgIds = [...new Set(pins.map((p) => p.question.packageId))];
    // Bitmiş cəhdlər: sual hansı cəhddə olubsa, o bitibsə cavab açıqdır
    const finished = await prisma.studentAttempt.findMany({
      where: { studentId: me, packageId: { in: pkgIds }, finishedAt: { not: null } },
      select: { id: true, packageId: true, questionIds: true, finishedAt: true },
      orderBy: { finishedAt: "desc" },
    });
    // Hazırda işlənən (bitməmiş) cəhddə olan sualın cavabı gizlənir
    const running = await prisma.studentAttempt.findMany({
      where: { studentId: me, packageId: { in: pkgIds }, finishedAt: null },
      select: { packageId: true, questionIds: true },
    });
    const answers = await prisma.studentAnswer.findMany({
      where: { questionId: { in: qids }, attempt: { studentId: me, finishedAt: { not: null } } },
      select: { questionId: true, answer: true, isCorrect: true, overridden: true, attempt: { select: { id: true, finishedAt: true } } },
      orderBy: { attempt: { finishedAt: "desc" } },
    });
    const lastAnswer = new Map<string, (typeof answers)[number]>();
    for (const a of answers) if (!lastAnswer.has(a.questionId)) lastAnswer.set(a.questionId, a);

    const items = pins
      .filter((p) => !p.question.package.deletedAt)
      .map(({ createdAt, question: q }) => {
        const seenIn = finished.find((f) => f.packageId === q.packageId && (f.questionIds.length ? f.questionIds.includes(q.id) : true));
        const ans = lastAnswer.get(q.id);
        const busy = running.some((r) => r.packageId === q.packageId && (r.questionIds.length ? r.questionIds.includes(q.id) : true));
        const open = !!seenIn && !busy;
        return {
          id: q.id,
          pinnedAt: createdAt,
          text: q.text,
          type: q.type,
          options: Array.isArray(q.options) ? (q.options as string[]) : null,
          imageUrl: q.imageUrl,
          package: { id: q.package.id, name: q.package.name },
          open,
          correctAnswer: open ? q.correctAnswer : null,
          myAnswer: open ? (ans?.answer ?? null) : null,
          isCorrect: open && ans ? (ans.overridden ? true : ans.isCorrect) : null,
          attemptId: open ? (ans?.attempt.id ?? seenIn!.id) : null,
        };
      });
    return NextResponse.json({ items });
  } catch (error) {
    return serverError(error);
  }
}
