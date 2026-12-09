import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { forbidden, serverError, unauthorized } from "@/lib/guards";

const Q_SELECT = {
  id: true, text: true, type: true, options: true, imageUrl: true, correctAnswer: true, packageId: true,
  package: { select: { id: true, name: true, deletedAt: true } },
} as const;

/**
 * Yadda saxlanmış suallar.
 * Tələbə: öz sualları. Sual istənilən vaxt görünür; düzgün cavab və tələbənin cavabı yalnız o sualın olduğu cəhdi
 * bitirdikdən (və həmin sual indi işlənən cəhddə olmadıqda) göstərilir.
 * Müəllim: öz qruplarındakı tələbələrin, öz paketlərindəki saxladıqları suallar (?studentId= – bir tələbə).
 * Sual üzrə qruplaşdırılır: kim saxlayıb, nə cavab verib. Düzgün cavab müəllimə həmişə görünür.
 */
export async function GET(req: NextRequest) {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    if (me.role === "STUDENT") return studentPins(me.id);
    if (me.role !== "TEACHER" && me.role !== "ADMIN") return forbidden();

    const studentId = req.nextUrl.searchParams.get("studentId");
    const nameQ = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
    const where: Prisma.PinnedQuestionWhereInput = {
      question: { package: { deletedAt: null } },
      student: { deletedAt: null, ...(nameQ ? { name: { contains: nameQ, mode: "insensitive" as const } } : {}) },
      ...(studentId ? { studentId } : {}),
    };
    if (me.role === "TEACHER") {
      where.student = { deletedAt: null, groupMembers: { some: { group: { teacherId: me.id } } }, ...(nameQ ? { name: { contains: nameQ, mode: "insensitive" } } : {}) };
      where.question = {
        package: {
          deletedAt: null,
          OR: [{ collection: { teacherId: me.id } }, { group: { teacherId: me.id } }, { testPackageGroups: { some: { group: { teacherId: me.id } } } }],
        },
      };
    }
    const pins = await prisma.pinnedQuestion.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { createdAt: true, student: { select: { id: true, name: true, photo: true } }, question: { select: Q_SELECT } },
    });
    const qids = [...new Set(pins.map((p) => p.question.id))];
    const sids = [...new Set(pins.map((p) => p.student.id))];
    const answers = await prisma.studentAnswer.findMany({
      where: { questionId: { in: qids }, attempt: { studentId: { in: sids }, finishedAt: { not: null } } },
      select: { questionId: true, answer: true, isCorrect: true, overridden: true, attempt: { select: { id: true, studentId: true } } },
      orderBy: { attempt: { finishedAt: "desc" } },
    });
    const last = new Map<string, (typeof answers)[number]>();
    for (const a of answers) {
      const k = `${a.attempt.studentId}:${a.questionId}`;
      if (!last.has(k)) last.set(k, a);
    }
    const byQ = new Map<string, { q: (typeof pins)[number]["question"]; at: Date; students: unknown[] }>();
    for (const p of pins) {
      const a = last.get(`${p.student.id}:${p.question.id}`);
      const s = {
        id: p.student.id, name: p.student.name, photo: p.student.photo, pinnedAt: p.createdAt,
        answer: a?.answer ?? null, isCorrect: a ? (a.overridden ? true : a.isCorrect) : null, attemptId: a?.attempt.id ?? null,
      };
      const cur = byQ.get(p.question.id);
      if (cur) cur.students.push(s);
      else byQ.set(p.question.id, { q: p.question, at: p.createdAt, students: [s] });
    }
    const items = [...byQ.values()].map(({ q, at, students }) => ({
      id: q.id,
      pinnedAt: at,
      text: q.text,
      type: q.type,
      options: Array.isArray(q.options) ? (q.options as string[]) : null,
      imageUrl: q.imageUrl,
      package: { id: q.package.id, name: q.package.name },
      open: true,
      correctAnswer: q.correctAnswer,
      myAnswer: null,
      isCorrect: null,
      attemptId: null,
      students,
    }));
    return NextResponse.json({ items });
  } catch (error) {
    return serverError(error);
  }
}

async function studentPins(me: string) {
  const pins = await prisma.pinnedQuestion.findMany({
    where: { studentId: me },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, question: { select: Q_SELECT } },
  });
  const qids = pins.map((p) => p.question.id);
  const pkgIds = [...new Set(pins.map((p) => p.question.packageId))];
  // Bitmiş cəhdlər: sual hansı cəhddə olubsa, o bitibsə cavab açıqdır
  const finished = await prisma.studentAttempt.findMany({
    where: { studentId: me, packageId: { in: pkgIds }, finishedAt: { not: null } },
    select: { id: true, packageId: true, questionIds: true, finishedAt: true },
    orderBy: { finishedAt: "desc" },
  });
  // Hazırda işlənən (bitməmiş) cəhddə olan sualın cavabı gizlənir
  const running = await prisma.studentAttempt.findMany({
    where: { studentId: me, packageId: { in: pkgIds }, finishedAt: null },
    select: { packageId: true, questionIds: true },
  });
  const answers = await prisma.studentAnswer.findMany({
    where: { questionId: { in: qids }, attempt: { studentId: me, finishedAt: { not: null } } },
    select: { questionId: true, answer: true, isCorrect: true, overridden: true, attempt: { select: { id: true, finishedAt: true } } },
    orderBy: { attempt: { finishedAt: "desc" } },
  });
  const lastAnswer = new Map<string, (typeof answers)[number]>();
  for (const a of answers) if (!lastAnswer.has(a.questionId)) lastAnswer.set(a.questionId, a);

  const items = pins
    .filter((p) => !p.question.package.deletedAt)
    .map(({ createdAt, question: q }) => {
      const seenIn = finished.find((f) => f.packageId === q.packageId && (f.questionIds.length ? f.questionIds.includes(q.id) : true));
      const ans = lastAnswer.get(q.id);
      const busy = running.some((r) => r.packageId === q.packageId && (r.questionIds.length ? r.questionIds.includes(q.id) : true));
      const open = !!seenIn && !busy;
      return {
        id: q.id,
        pinnedAt: createdAt,
        text: q.text,
        type: q.type,
        options: Array.isArray(q.options) ? (q.options as string[]) : null,
        imageUrl: q.imageUrl,
        package: { id: q.package.id, name: q.package.name },
        open,
        correctAnswer: open ? q.correctAnswer : null,
        myAnswer: open ? (ans?.answer ?? null) : null,
        isCorrect: open && ans ? (ans.overridden ? true : ans.isCorrect) : null,
        attemptId: open ? (ans?.attempt.id ?? seenIn!.id) : null,
      };
    });
  return NextResponse.json({ items });
}
