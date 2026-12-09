import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTeacher, serverError } from "@/lib/guards";
import { teacherReportsWhere } from "@/lib/reports";
import { dayRange } from "@/lib/dateRange";
import { ITEM_COMMENT_SELECT } from "@/lib/reviewComments";

/**
 * Müəllim: tələbələrin bildirdiyi suallar.
 * ?status=open|resolved|all &packageId= &q= (tələbə adı) &from=&to= (YYYY-MM-DD) &sort=new|old &count=1 (yalnız açıq say)
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireTeacher();
    if ("response" in auth) return auth.response;
    const sp = req.nextUrl.searchParams;
    const base = teacherReportsWhere(auth.user.id);

    if (sp.get("count") === "1") {
      const open = await prisma.questionReport.count({ where: { ...base, resolvedAt: null } });
      return NextResponse.json({ open });
    }

    const status = sp.get("status") ?? "open";
    const q = (sp.get("q") ?? "").trim();
    const from = sp.get("from");
    const to = sp.get("to");
    const packageId = sp.get("packageId") ?? "";
    const created: Prisma.DateTimeFilter = dayRange(from, to, sp.get("tz"));

    const where: Prisma.QuestionReportWhereInput = {
      AND: [
        base,
        status === "open" ? { resolvedAt: null } : status === "resolved" ? { resolvedAt: { not: null } } : {},
        packageId ? { packageId } : {},
        q ? { student: { name: { contains: q, mode: "insensitive" } } } : {},
        Object.keys(created).length ? { createdAt: created } : {},
      ],
    };

    const [rows, packages, open] = await Promise.all([
      prisma.questionReport.findMany({
        where,
        orderBy: { createdAt: sp.get("sort") === "old" ? "asc" : "desc" },
        take: 300,
        select: {
          id: true, text: true, createdAt: true, resolvedAt: true, attemptId: true,
          student: { select: { id: true, name: true, photo: true } },
          comments: { orderBy: { createdAt: "asc" }, select: ITEM_COMMENT_SELECT },
          question: {
            select: {
              id: true, text: true, order: true, isActive: true,
              package: { select: { id: true, name: true, collectionId: true } },
            },
          },
        },
      }),
      prisma.questionReport.findMany({
        where: base,
        distinct: ["packageId"],
        select: { question: { select: { package: { select: { id: true, name: true } } } } },
      }),
      prisma.questionReport.count({ where: { ...base, resolvedAt: null } }),
    ]);

    // Sualın paketdəki nömrəsi (aktiv suallar arasında sıra ilə)
    const pkgIds = [...new Set(rows.map((r) => r.question.package.id))];
    const ordered = pkgIds.length
      ? await prisma.question.findMany({ where: { packageId: { in: pkgIds }, archivedAt: null }, orderBy: { order: "asc" }, select: { id: true, packageId: true } })
      : [];
    const num = new Map<string, number>();
    const seen = new Map<string, number>();
    for (const x of ordered) {
      const n = (seen.get(x.packageId) ?? 0) + 1;
      seen.set(x.packageId, n);
      num.set(x.id, n);
    }

    return NextResponse.json({
      open,
      packages: packages.map((p) => p.question.package).sort((a, b) => a.name.localeCompare(b.name)),
      items: rows.map((r) => ({ ...r, number: num.get(r.question.id) ?? null })),
    });
  } catch (error) {
    return serverError(error);
  }
}
