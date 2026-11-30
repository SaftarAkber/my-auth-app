import { Prisma, type Question } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Sual redaktəsi keçmiş nəticələri dəyişməsin:
 * sualın məzmunu (mətn, variantlar, düzgün cavab, şəkil, növ) dəyişəndə və bu sual artıq bitmiş cəhdlərdə
 * istifadə olunubsa, köhnə məzmun arxivlənmiş nüsxəyə (sourceId = canlı sual) köçürülür və bitmiş cəhdlərin
 * cavabları, bank seçimləri və cəhd şərhləri həmin nüsxəyə bağlanır. Canlı sual (eyni ID) yenilənir –
 * davam edən testlər, bildirişlər və yeni cəhdlər yeni məzmunu görür.
 */
export async function snapshotBeforeEdit(
  cur: Question,
  next: { text?: unknown; type?: unknown; options?: unknown; correctAnswer?: unknown; imageUrl?: unknown },
) {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const changed =
    (next.text !== undefined && !same(next.text, cur.text)) ||
    (next.type !== undefined && !same(next.type, cur.type)) ||
    (next.options !== undefined && !same(next.options, cur.options)) ||
    (next.correctAnswer !== undefined && !same(next.correctAnswer, cur.correctAnswer)) ||
    (next.imageUrl !== undefined && !same(next.imageUrl || null, cur.imageUrl));
  if (!changed) return null;

  const finished = { finishedAt: { not: null } } as const;
  const [answers, drawn] = await Promise.all([
    prisma.studentAnswer.count({ where: { questionId: cur.id, attempt: finished } }),
    prisma.studentAttempt.count({ where: { ...finished, questionIds: { has: cur.id } } }),
  ]);
  if (!answers && !drawn) return null;

  return prisma.$transaction(async (tx) => {
    const copy = await tx.question.create({
      data: {
        text: cur.text,
        type: cur.type,
        options: cur.options ?? Prisma.JsonNull,
        correctAnswer: cur.correctAnswer,
        imageUrl: cur.imageUrl,
        difficulty: cur.difficulty,
        order: cur.order,
        packageId: cur.packageId,
        isActive: false,
        archivedAt: new Date(),
        sourceId: cur.id,
      },
      select: { id: true },
    });
    await tx.studentAnswer.updateMany({ where: { questionId: cur.id, attempt: finished }, data: { questionId: copy.id } });
    await tx.$executeRaw`UPDATE "student_attempts" SET "questionIds" = array_replace("questionIds", ${cur.id}, ${copy.id}) WHERE "finishedAt" IS NOT NULL AND ${cur.id} = ANY("questionIds")`;
    await tx.reviewComment.updateMany({ where: { questionId: cur.id, scope: "ATTEMPT", attempt: finished }, data: { questionId: copy.id } });
    return copy.id;
  });
}

/** Arxiv nüsxəsini canlı suala bağlayır (cədvəllərdə eyni sütuna düşsün): { nüsxə ID: canlı ID } */
export async function sourceMap(packageId: string) {
  const rows = await prisma.question.findMany({ where: { packageId, sourceId: { not: null } }, select: { id: true, sourceId: true } });
  return new Map(rows.map((r) => [r.id, r.sourceId!]));
}
