import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbidden, notFound, requireStudent, serverError, teacherOwnsTestPackage, unauthorized } from "@/lib/guards";
import { getCurrentUser } from "@/lib/auth";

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

/**
 * Sualı yadda saxlanılanlardan çıxar.
 * Tələbə: yalnız özününkünü. Müəllim (öz paketi): ?studentId= – həmin tələbənin, ?studentIds=a,b – siyahıdakıların
 * (yalnız öz qruplarındakı tələbələr).
 */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    const { id } = await params;
    if (me.role === "STUDENT") {
      await prisma.pinnedQuestion.deleteMany({ where: { studentId: me.id, questionId: id } });
      return NextResponse.json({ ok: true });
    }
    if (me.role !== "TEACHER" && me.role !== "ADMIN") return forbidden();
    const q = await prisma.question.findUnique({ where: { id }, select: { packageId: true } });
    if (!q) return notFound();
    if (me.role === "TEACHER" && !(await teacherOwnsTestPackage(me.id, q.packageId))) return forbidden();
    const sp = req.nextUrl.searchParams;
    const ids = (sp.get("studentIds") ?? sp.get("studentId") ?? "").split(",").filter(Boolean).slice(0, 500);
    if (!ids.length) return NextResponse.json({ error: "Tələbə seçilməyib" }, { status: 400 });
    await prisma.pinnedQuestion.deleteMany({
      where: {
        questionId: id,
        studentId: { in: ids },
        ...(me.role === "TEACHER" ? { student: { groupMembers: { some: { group: { teacherId: me.id } } } } } : {}),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
