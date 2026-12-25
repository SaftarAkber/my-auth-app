import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { forbidden, notFound, serverError, unauthorized } from "@/lib/guards";
import { ASSIGNMENT_SELECT, countedAttempts, progressFor } from "@/lib/assignments";
import { percent } from "@/lib/format";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Tələbənin tapşırıq keçmişi (təqvim üçün), il üzrə: GET /api/users/[id]/assignments?year=2026
 * Görə bilənlər: tələbənin özü (hamısı), müəllim (yalnız öz verdiyi tapşırıqlar), admin. Digər tələbələr – yox.
 * İllər: qeydiyyat ilindən bu ildən 2 il sonrayadək.
 */
export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const me = await getCurrentUser();
    if (!me) return unauthorized();
    const { id } = await params;
    const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, createdAt: true, deletedAt: true } });
    if (!target || target.role !== "STUDENT") return notFound();
    const isSelf = me.id === id;
    if (!isSelf && me.role !== "TEACHER" && me.role !== "ADMIN") return forbidden();

    const nowYear = new Date().getFullYear();
    const minYear = Math.min(target.createdAt.getFullYear(), nowYear);
    const maxYear = nowYear + 2;
    const want = Number(req.nextUrl.searchParams.get("year")) || nowYear;
    const year = Math.max(minYear, Math.min(maxYear, want));
    // Bir az geniş aralıq: il sərhədini keçən tapşırıqlar da düşsün
    const start = new Date(Date.UTC(year, 0, 1) - 2 * 86400e3);
    const end = new Date(Date.UTC(year + 1, 0, 1) + 2 * 86400e3);

    const myGroups = (await prisma.groupMember.findMany({ where: { studentId: id }, select: { groupId: true } })).map((g) => g.groupId);
    const where: Prisma.AssignmentWhereInput = {
      package: { deletedAt: null },
      createdAt: { lt: end },
      deadline: { gte: start },
      ...(me.role === "TEACHER" ? { teacherId: me.id } : {}),
      OR: [
        { individual: false, groups: { some: { groupId: { in: myGroups } } }, exempts: { none: { studentId: id } } },
        { individual: true, students: { some: { studentId: id } } },
      ],
    };
    const list = await prisma.assignment.findMany({
      where,
      select: { ...ASSIGNMENT_SELECT, teacher: { select: { name: true } } },
      orderBy: { deadline: "asc" },
    });
    const now = Date.now();
    const items = [];
    for (const a of list) {
      const attempts = (await countedAttempts(a, [id])).get(id) ?? [];
      const n = attempts.length;
      const avg = n ? Math.round(attempts.reduce((s, t) => s + percent(t.score, t.totalScore), 0) / n) : null;
      const o = a.overrides.find((x) => x.studentId === id);
      const p = progressFor(a, id, n, now);
      const groupId = a.groups.find((g) => myGroups.includes(g.groupId))?.groupId ?? null;
      items.push({
        id: a.id,
        package: { id: a.package.id, name: a.package.name, isBank: a.package.isBank },
        teacher: a.teacher.name,
        teacherId: a.teacherId,
        minAttempts: a.minAttempts,
        createdAt: a.createdAt,
        deadline: a.deadline,
        note: a.note,
        coinReward: a.coinReward,
        count: p.count,
        avg,
        status: p.status,
        override: o ? o.done : null,
        manual: p.manual,
        href: groupId ? `/student/groups/${groupId}?tab=tests&pkg=${a.package.id}` : "/student/my-tests",
        attempts: attempts.map((t) => ({ id: t.id, score: t.score, totalScore: t.totalScore, finishedAt: t.finishedAt })),
      });
    }
    return NextResponse.json({
      year, minYear, maxYear,
      canEdit: me.role === "TEACHER",
      viewer: isSelf ? "student" : "teacher",
      items,
    });
  } catch (error) {
    return serverError(error);
  }
}
