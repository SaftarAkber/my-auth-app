import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { serverError, unauthorized } from "@/lib/guards";

const PAGE = 16;

/**
 * Cari istifadəçinin balansı və coin əməliyyatları – səhifə ilə (16 sətir).
 * Filtrlər: q (ad / səbəb), min–max (miqdar, mütləq qiymət), from–to (tarix, YYYY-MM-DD, Bakı vaxtı).
 */
export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return unauthorized();
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const q = (sp.get("q") ?? "").trim().slice(0, 80);
    const min = sp.get("min") ? Math.max(0, Math.floor(Number(sp.get("min")))) : null;
    const max = sp.get("max") ? Math.max(0, Math.floor(Number(sp.get("max")))) : null;
    const day = (v: string | null, end = false) => {
      if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
      // Bakı (UTC+4) gününün əvvəli / sonu
      const t = Date.parse(`${v}T00:00:00+04:00`);
      return Number.isNaN(t) ? null : new Date(end ? t + 86400e3 : t);
    };
    const from = day(sp.get("from"));
    const to = day(sp.get("to"), true);

    const and: Prisma.CoinTransactionWhereInput[] = [{ userId: currentUser.id }];
    if (q) and.push({ OR: [{ counterpartyName: { contains: q, mode: "insensitive" } }, { reason: { contains: q, mode: "insensitive" } }] });
    if ((min !== null && !Number.isNaN(min)) || (max !== null && !Number.isNaN(max))) {
      const lo = min ?? 0;
      const hi = max ?? 1e9;
      and.push({ OR: [{ amount: { gte: lo, lte: hi } }, { amount: { gte: -hi, lte: -lo } }] });
    }
    if (from || to) and.push({ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } });
    const where: Prisma.CoinTransactionWhereInput = { AND: and };

    const [user, total, transactions] = await Promise.all([
      prisma.user.findUnique({ where: { id: currentUser.id }, select: { coinBalance: true } }),
      prisma.coinTransaction.count({ where }),
      prisma.coinTransaction.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    ]);

    return NextResponse.json({ balance: user?.coinBalance ?? 0, transactions, total, page, pages: Math.max(1, Math.ceil(total / PAGE)), pageSize: PAGE });
  } catch (error) {
    return serverError(error);
  }
}
