import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbidden, notFound, requireTeacher, serverError } from "@/lib/guards";
import { ASSIGNMENT_SELECT, countedAttempts } from "@/lib/assignments";

type Ctx = { params: Promise<{ id: string; sid: string }> };

/** Müəllim: tələbənin bu tapşırığa sayılan cəhdləri (faiz, düz sayı, tarix) */
export async function GET(_: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const { id, sid } = await params;
    const a = await prisma.assignment.findUnique({ where: { id }, select: ASSIGNMENT_SELECT });
    if (!a) return notFound();
    if (a.teacherId !== auth.user.id && auth.user.role !== "ADMIN") return forbidden();
    const attempts = (await countedAttempts(a, [sid])).get(sid) ?? [];
    const [reward, student] = await Promise.all([
      prisma.assignmentReward.findUnique({ where: { assignmentId_studentId: { assignmentId: id, studentId: sid } }, select: { coins: true } }),
      prisma.user.findUnique({ where: { id: sid }, select: { id: true, name: true, photo: true } }),
    ]);
    return NextResponse.json({ attempts, minAttempts: a.minAttempts, coins: reward?.coins ?? 0, student, package: a.package, deadline: a.deadline, createdAt: a.createdAt });
  } catch (error) {
    return serverError(error);
  }
}

/**
 * Müəllim: tələbəni bu tapşırıqda əl ilə "etdi" (done: true) və ya "etmədi" (done: false) kimi qeyd edir;
 * done: null – qeyd silinir, status yenə cəhdlərə görə hesablanır. Coin avtomatik verilmir.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const { id, sid } = await params;
    const a = await prisma.assignment.findUnique({ where: { id }, select: { teacherId: true } });
    if (!a) return notFound();
    if (a.teacherId !== auth.user.id) return forbidden();
    const { done } = await req.json().catch(() => ({}));
    if (done === null) {
      await prisma.assignmentOverride.deleteMany({ where: { assignmentId: id, studentId: sid } });
    } else if (typeof done === "boolean") {
      await prisma.assignmentOverride.upsert({
        where: { assignmentId_studentId: { assignmentId: id, studentId: sid } },
        create: { assignmentId: id, studentId: sid, done },
        update: { done },
      });
    } else return NextResponse.json({ error: "done true/false/null olmalıdır" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
