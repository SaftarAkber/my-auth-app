import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { forbidden, notFound, serverError, teacherOwnsTestPackage, unauthorized } from "@/lib/guards";
import { ITEM_COMMENT_SELECT } from "@/lib/reviewComments";

/**
 * Qrupun "Aktiv baxılan suallar" paneli: dərs zamanı kimsə öz testindən (və ya müəllim istənilən tələbənin testindən)
 * sualı ortaq baxışa göndərir, qrupdakı hər kəs görür. Panel bir neçə saniyədən bir özü yenilənir.
 * Silmək: göndərən özü (öz göndərdiyini) və qrupun müəllimi (hamısını).
 */

type Me = { id: string; role: string };

async function access(me: Me, groupId: string) {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true, teacherId: true } });
  if (!g) return null;
  if (me.role === "ADMIN" || g.teacherId === me.id) return { group: g, moderator: true };
  if (me.role === "STUDENT") {
    const m = await prisma.groupMember.findFirst({ where: { groupId, studentId: me.id }, select: { id: true } });
    if (m) return { group: g, moderator: false };
  }
  return false;
}

/** GET ?groupId= – panel; GET ?targets=1 – göndərmək üçün istifadəçinin qrupları */
export async function GET(req: NextRequest) {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    const sp = req.nextUrl.searchParams;
    if (sp.get("targets")) {
      const groups =
        me.role === "STUDENT"
          ? (await prisma.groupMember.findMany({ where: { studentId: me.id }, select: { group: { select: { id: true, name: true } } } })).map((m) => m.group)
          : await prisma.group.findMany({ where: { teacherId: me.id }, select: { id: true, name: true }, orderBy: { createdAt: "asc" } });
      return NextResponse.json({ groups });
    }
    const groupId = sp.get("groupId") ?? "";
    const acc = await access(me, groupId);
    if (acc === null) return notFound();
    if (!acc) return forbidden();

    const rows = await prisma.sharedQuestion.findMany({
      where: { groupId, question: { package: { deletedAt: null } } },
      orderBy: { createdAt: "asc" },
      take: 300,
      select: {
        id: true, createdAt: true, attemptId: true, userId: true,
        user: { select: { id: true, name: true, photo: true, role: true } },
        question: {
          select: { id: true, text: true, type: true, options: true, imageUrl: true, correctAnswer: true, packageId: true, package: { select: { name: true } } },
        },
        comments: { orderBy: { createdAt: "asc" }, select: ITEM_COMMENT_SELECT },
      },
    });
    // Tələbə həmin paketin testini hələ bitirməyibsə, düzgün cavab (və göndərənin cavabı) ona göstərilmir:
    // sual test zamanı göndərilə bilər, cavab paneldən testə köçürülməsin.
    let finished: Set<string> | null = null;
    if (me.role === "STUDENT") {
      const pkgIds = [...new Set(rows.map((r) => r.question.packageId))];
      const done = pkgIds.length
        ? await prisma.studentAttempt.findMany({ where: { studentId: me.id, packageId: { in: pkgIds }, finishedAt: { not: null } }, select: { packageId: true }, distinct: ["packageId"] })
        : [];
      finished = new Set(done.map((d) => d.packageId));
    }
    const withAttempt = rows.filter((r) => r.attemptId);
    const answers = withAttempt.length
      ? await prisma.studentAnswer.findMany({
          where: { OR: withAttempt.map((r) => ({ attemptId: r.attemptId!, questionId: r.question.id })) },
          select: { attemptId: true, questionId: true, answer: true, isCorrect: true, overridden: true, attempt: { select: { student: { select: { name: true } } } } },
        })
      : [];
    const ans = new Map(answers.map((a) => [`${a.attemptId}:${a.questionId}`, a]));

    const senders: { user: { id: string; name: string; photo: string | null; teacher: boolean }; items: unknown[] }[] = [];
    for (const r of rows) {
      const locked = finished !== null && !finished.has(r.question.packageId);
      const a = !locked && r.attemptId ? ans.get(`${r.attemptId}:${r.question.id}`) : undefined;
      const item = {
        locked,
        comments: r.comments,
        id: r.id,
        createdAt: r.createdAt,
        canDelete: acc.moderator || r.userId === me.id,
        package: r.question.package.name,
        question: {
          id: r.question.id,
          text: r.question.text,
          type: r.question.type,
          options: Array.isArray(r.question.options) ? (r.question.options as string[]) : null,
          imageUrl: r.question.imageUrl,
          correctAnswer: locked ? null : r.question.correctAnswer,
        },
        answer: a?.answer ?? null,
        answerBy: a?.attempt.student.name ?? null,
        isCorrect: a ? (a.overridden ? true : a.isCorrect) : null,
      };
      const s = senders.find((x) => x.user.id === r.user.id);
      if (s) s.items.push(item);
      else senders.push({ user: { id: r.user.id, name: r.user.name, photo: r.user.photo, teacher: r.user.role !== "STUDENT" }, items: [item] });
    }
    return NextResponse.json({ me: me.id, moderator: acc.moderator, senders });
  } catch (error) {
    return serverError(error);
  }
}

/** POST { groupId, questionId, attemptId? } – sualı ortaq baxışa göndər */
export async function POST(req: NextRequest) {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    const { groupId, questionId, attemptId } = await req.json().catch(() => ({}));
    if (typeof groupId !== "string" || typeof questionId !== "string") {
      return NextResponse.json({ error: "Qrup və sual seçilməyib" }, { status: 400 });
    }
    const acc = await access(me, groupId);
    if (acc === null) return notFound();
    if (!acc) return forbidden();
    const q = await prisma.question.findUnique({ where: { id: questionId }, select: { id: true, packageId: true } });
    if (!q) return notFound();

    let att: string | null = null;
    if (typeof attemptId === "string") {
      const a = await prisma.studentAttempt.findUnique({ where: { id: attemptId }, select: { id: true, studentId: true, packageId: true, finishedAt: true, questionIds: true } });
      const hasQ = a && a.packageId === q.packageId && (a.questionIds.length ? a.questionIds.includes(q.id) : true);
      if (!a || !hasQ) return NextResponse.json({ error: "Sual bu cəhddə deyil" }, { status: 400 });
      // Tələbə öz cəhdindən göndərir – test hələ davam edirsə də olar (sualı soruşmaq üçün)
      if (me.role === "STUDENT" && a.studentId !== me.id) return forbidden();
      if (me.role === "TEACHER" && !(await teacherOwnsTestPackage(me.id, q.packageId))) return forbidden();
      att = a.id;
    } else if (me.role === "STUDENT") {
      return NextResponse.json({ error: "Yalnız öz testinizdəki sualı göndərə bilərsiniz" }, { status: 400 });
    } else if (me.role === "TEACHER" && !(await teacherOwnsTestPackage(me.id, q.packageId))) {
      return forbidden();
    }

    const exists = await prisma.sharedQuestion.findUnique({ where: { groupId_questionId_userId: { groupId, questionId, userId: me.id } }, select: { id: true } });
    if (exists) return NextResponse.json({ ok: true, already: true });
    await prisma.sharedQuestion.create({ data: { groupId, questionId, userId: me.id, attemptId: att } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}

/** DELETE ?id= – bir sual; DELETE ?groupId=&all=1 – müəllim paneli təmizləyir */
export async function DELETE(req: NextRequest) {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    const sp = req.nextUrl.searchParams;
    if (sp.get("all")) {
      const groupId = sp.get("groupId") ?? "";
      const acc = await access(me, groupId);
      if (acc === null) return notFound();
      if (!acc || !acc.moderator) return forbidden();
      await prisma.sharedQuestion.deleteMany({ where: { groupId } });
      return NextResponse.json({ ok: true });
    }
    const row = await prisma.sharedQuestion.findUnique({ where: { id: sp.get("id") ?? "" }, select: { id: true, groupId: true, userId: true } });
    if (!row) return NextResponse.json({ ok: true });
    if (row.userId !== me.id) {
      const acc = await access(me, row.groupId);
      if (!acc || !acc.moderator) return forbidden();
    }
    await prisma.sharedQuestion.delete({ where: { id: row.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
