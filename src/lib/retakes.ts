import { prisma } from "@/lib/prisma";

/** Tələbənin hələ istifadə olunmamış "yenidən işlə" icazələri (paket id-ləri) */
export async function openRetakes(studentId: string) {
  const rows = await prisma.testRetake.findMany({
    where: { studentId, usedAt: null, package: { deletedAt: null } },
    select: { packageId: true },
  });
  return new Set(rows.map((r) => r.packageId));
}

export interface LockedAnswer { answer: string; isCorrect: boolean | null; correctAnswer: string | null }

/**
 * Sual bankında "təkrar işlə" ilə davam etdirilən cəhd: əvvəlki cəhddə cavablanmış suallar kilidlidir
 * (cavab, düz/səhv və düzgün cavab görünür, dəyişdirilə bilməz). Adi cəhd üçün null.
 */
export async function lockedAnswers(attemptId: string): Promise<Record<string, LockedAnswer> | null> {
  const grant = await prisma.testRetake.findFirst({ where: { attemptId, sourceAttemptId: { not: null } }, select: { sourceAttemptId: true } });
  if (!grant?.sourceAttemptId) return null;
  const rows = await prisma.studentAnswer.findMany({
    where: { attemptId: grant.sourceAttemptId },
    select: { questionId: true, answer: true, isCorrect: true, overridden: true, question: { select: { correctAnswer: true } } },
  });
  const out: Record<string, LockedAnswer> = {};
  for (const r of rows) {
    if (!r.answer?.trim()) continue;
    out[r.questionId] = { answer: r.answer, isCorrect: r.overridden ? true : r.isCorrect, correctAnswer: r.question.correctAnswer };
  }
  return out;
}
