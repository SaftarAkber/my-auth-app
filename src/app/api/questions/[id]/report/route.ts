import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notFound, requireStudent, serverError } from "@/lib/guards";
import { rateLimit } from "@/lib/rateLimit";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Tələbə testdəki sualda səhv olduğunu müəllimə bildirir (test zamanı və ya nəticədə).
 * Body: { attemptId, text }. Eyni sual üçün açıq bildiriş varsa, mətni yenilənir.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireStudent();
    if ("response" in auth) return auth.response;
    const me = auth.user;
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const attemptId = typeof body.attemptId === "string" ? body.attemptId : "";
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 1000) : "";

    const rl = await rateLimit(`qreport:${me.id}`, { windowMs: 60 * 60 * 1000, maxRequests: 30 });
    if (!rl.allowed) return NextResponse.json({ error: "Çox bildiriş göndərdiniz, bir az sonra yenə cəhd edin" }, { status: 429 });

    const [question, attempt] = await Promise.all([
      prisma.question.findUnique({ where: { id }, select: { id: true, packageId: true, sourceId: true } }),
      attemptId ? prisma.studentAttempt.findUnique({ where: { id: attemptId }, select: { id: true, studentId: true, packageId: true } }) : null,
    ]);
    if (!question || !attempt || attempt.studentId !== me.id || attempt.packageId !== question.packageId) return notFound();

    // Köhnə nüsxədən (nəticə kitabçası) gələn bildiriş canlı suala yazılır
    const questionId = question.sourceId ?? question.id;
    const open = await prisma.questionReport.findFirst({ where: { questionId, studentId: me.id, resolvedAt: null }, select: { id: true } });
    if (open) {
      await prisma.questionReport.update({ where: { id: open.id }, data: { text, attemptId, createdAt: new Date() } });
    } else {
      await prisma.questionReport.create({ data: { questionId, packageId: question.packageId, attemptId, studentId: me.id, text } });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
