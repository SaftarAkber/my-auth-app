import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { forbidden, notFound, requireTeacher, serverError, teacherOwnsTestPackage, unauthorized } from "@/lib/guards";
import { later, sendPush } from "@/lib/push";

/** Tələbə: istifadə olunmamış "yenidən işlə" icazələri (ana səhifə, testlər) */
export async function GET() {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    if (me.role !== "STUDENT") return NextResponse.json({ retakes: [] });
    const rows = await prisma.testRetake.findMany({
      where: { studentId: me.id, usedAt: null, package: { deletedAt: null, isPublished: true } },
      select: { id: true, createdAt: true, teacherId: true, package: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });
    const teachers = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.teacherId))] } }, select: { id: true, name: true } });
    const name = new Map(teachers.map((t) => [t.id, t.name]));
    return NextResponse.json({
      retakes: rows.map((r) => ({ id: r.id, createdAt: r.createdAt, teacher: name.get(r.teacherId) ?? "Müəllim", package: r.package })),
    });
  } catch (error) {
    return serverError(error);
  }
}

/**
 * Müəllim: tələbəyə bitirdiyi testi yenidən işləməyə icazə verir (bütün paket, bir dəfəlik).
 * Tələbəyə telefon bildirişi gedir, ana səhifədə "Yenidən işlə" kartı görünür.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const { packageId, studentId } = await req.json().catch(() => ({}));
    if (typeof packageId !== "string" || typeof studentId !== "string") {
      return NextResponse.json({ error: "Test və tələbə seçilməyib" }, { status: 400 });
    }
    if (!(await teacherOwnsTestPackage(auth.user.id, packageId))) return forbidden();
    const [pkg, student] = await Promise.all([
      prisma.testPackage.findUnique({ where: { id: packageId }, select: { name: true, isBank: true, deletedAt: true } }),
      prisma.user.findUnique({ where: { id: studentId }, select: { role: true, deletedAt: true } }),
    ]);
    if (!pkg || pkg.deletedAt || !student || student.role !== "STUDENT" || student.deletedAt) return notFound();
    if (pkg.isBank) return NextResponse.json({ error: "Sual bankını tələbə onsuz da istədiyi qədər işləyə bilər" }, { status: 400 });

    const open = await prisma.testRetake.findFirst({ where: { packageId, studentId, usedAt: null }, select: { id: true } });
    if (open) return NextResponse.json({ ok: true, already: true });
    await prisma.testRetake.create({ data: { packageId, studentId, teacherId: auth.user.id } });
    const teacher = auth.user.name;
    later(() =>
      sendPush([studentId], {
        title: "Testi yenidən işləyə bilərsiniz",
        body: `${teacher} “${pkg.name}” testini yenidən işləməyə icazə verdi`,
        url: "/student",
        tag: `retake-${packageId}`,
      }),
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
