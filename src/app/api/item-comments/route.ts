import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forbidden, notFound, optionalUser, serverError, unauthorized } from "@/lib/guards";
import { cleanCommentInput, ITEM_COMMENT_SELECT } from "@/lib/reviewComments";
import { teacherReportsWhere } from "@/lib/reports";
import { sendPush } from "@/lib/push";

/**
 * Müəllim şərhi yazır:
 *  { sharedId } – qrupun "Aktiv suallar" panelindəki suala (qrupun hamısı görür), yalnız qrupun müəllimi;
 *  { reportId } – bildirilən suala (yalnız bildirən tələbə görür), yalnız paketin müəllimi.
 * Mətn, şəkil, saytdakı video və ya YouTube linki – kitabça şərhi ilə eyni.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await optionalUser();
    if (!user) return unauthorized();
    if (user.role !== "TEACHER" && user.role !== "ADMIN") return forbidden();
    const b = await req.json().catch(() => ({}));
    const sharedId = typeof b.sharedId === "string" ? b.sharedId : "";
    const reportId = typeof b.reportId === "string" ? b.reportId : "";
    if (!sharedId === !reportId) return NextResponse.json({ error: "Hədəf seçilməyib" }, { status: 400 });

    let notifyStudent: { id: string; pkg: string } | null = null;
    if (sharedId) {
      const s = await prisma.sharedQuestion.findUnique({ where: { id: sharedId }, select: { group: { select: { teacherId: true } } } });
      if (!s) return notFound();
      if (user.role !== "ADMIN" && s.group.teacherId !== user.id) return forbidden();
    } else {
      const r = await prisma.questionReport.findFirst({
        where: { id: reportId, ...(user.role === "ADMIN" ? {} : teacherReportsWhere(user.id)) },
        select: { studentId: true, question: { select: { package: { select: { name: true } } } } },
      });
      if (!r) return notFound();
      notifyStudent = { id: r.studentId, pkg: r.question.package.name };
    }

    const c = await cleanCommentInput(b, user.id);
    if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
    const { scope: _scope, ...data } = c.data;
    void _scope;
    const comment = await prisma.itemComment.create({
      data: { ...data, teacherId: user.id, sharedId: sharedId || null, reportId: reportId || null },
      select: ITEM_COMMENT_SELECT,
    });
    if (notifyStudent) {
      await sendPush([notifyStudent.id], { title: "Müəllim bildirdiyiniz suala cavab yazdı", body: notifyStudent.pkg, url: "/student/reports", tag: `rep-${reportId}` }).catch(() => {});
    }
    return NextResponse.json({ comment });
  } catch (error) {
    return serverError(error);
  }
}
