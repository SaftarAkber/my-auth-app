import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbidden, notFound, requireTeacher, serverError } from "@/lib/guards";
import { ASSIGNMENT_SELECT, assignmentStudents, countedAttempts } from "@/lib/assignments";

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
 * Müəllimin əl ilə qeydi (coin avtomatik verilmir):
 *  { count: N } – say N olsun (0…minAttempts): cəhdlərdən fərq saxlanır, sonrakı cəhdlər üstünə gəlir;
 *  { done: true/false } – "etdi" / "etmədi" sayılsın, say cəhdlərə görə qalır;
 *  { done: null } – qeyd silinir, hər şey yenə cəhdlərə görə hesablanır.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const { id, sid } = await params;
    const a = await prisma.assignment.findUnique({ where: { id }, select: ASSIGNMENT_SELECT });
    if (!a) return notFound();
    if (a.teacherId !== auth.user.id) return forbidden();
    const { done, count } = await req.json().catch(() => ({}));
    if (count !== undefined) {
      if (!Number.isInteger(count) || count < 0 || count > a.minAttempts) {
        return NextResponse.json({ error: `Say 0 ilə ${a.minAttempts} arasında olmalıdır` }, { status: 400 });
      }
      if (!(await assignmentStudents(a)).some((s) => s.id === sid)) return notFound();
      const real = (await countedAttempts(a, [sid])).get(sid)?.length ?? 0;
      // Göstərilən say minAttempts-dən çox olmur: cəhdlər onsuz da çatırsa, "tam" üçün düzəliş lazım deyil
      const adjust = Math.min(real, a.minAttempts) === count ? 0 : count - real;
      if (adjust === 0) {
        await prisma.assignmentOverride.deleteMany({ where: { assignmentId: id, studentId: sid } });
      } else {
        await prisma.assignmentOverride.upsert({
          where: { assignmentId_studentId: { assignmentId: id, studentId: sid } },
          create: { assignmentId: id, studentId: sid, adjust },
          update: { adjust, done: null },
        });
      }
    } else if (done === null) {
      await prisma.assignmentOverride.deleteMany({ where: { assignmentId: id, studentId: sid } });
    } else if (typeof done === "boolean") {
      await prisma.assignmentOverride.upsert({
        where: { assignmentId_studentId: { assignmentId: id, studentId: sid } },
        create: { assignmentId: id, studentId: sid, done },
        update: { done, adjust: 0 },
      });
    } else return NextResponse.json({ error: "count və ya done (true/false/null) olmalıdır" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
