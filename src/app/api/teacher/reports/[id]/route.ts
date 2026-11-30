import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbidden, notFound, requireTeacher, serverError } from "@/lib/guards";
import { teacherReportsWhere } from "@/lib/reports";

type Ctx = { params: Promise<{ id: string }> };

async function own(teacherId: string, id: string) {
  const row = await prisma.questionReport.findFirst({ where: { id, ...teacherReportsWhere(teacherId) }, select: { id: true } });
  return !!row;
}

// Bildirişi həll olunmuş / açıq kimi qeyd et. Body: { resolved: boolean }
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const { id } = await params;
    if (!(await prisma.questionReport.findUnique({ where: { id }, select: { id: true } }))) return notFound();
    if (!(await own(auth.user.id, id))) return forbidden();
    const { resolved } = await req.json().catch(() => ({}));
    await prisma.questionReport.update({ where: { id }, data: { resolvedAt: resolved === false ? null : new Date() } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const { id } = await params;
    if (!(await own(auth.user.id, id))) return forbidden();
    await prisma.questionReport.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
