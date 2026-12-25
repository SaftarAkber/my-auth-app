import { prisma } from "@/lib/prisma";
import { countsForRanking } from "@/lib/attempts";
import { InsufficientCoins, transferCoins } from "@/lib/coins";

/**
 * Ev tapşırıqları: kimə aiddir, hansı cəhdlər sayılır, coin.
 * Sayılan cəhd: tapşırıq verildikdən SONRA başlanıb, son tarixə qədər bitib, sualların ən azı yarısı cavablanıb.
 * Son tarixdən sonrakı cəhdlər tapşırıqda heç görünmür (say dondurulur).
 */

export const ASSIGNMENT_SELECT = {
  id: true, teacherId: true, packageId: true, minAttempts: true, deadline: true, coinReward: true, note: true, createdAt: true,
  package: { select: { id: true, name: true, isBank: true, isMonthly: true, deletedAt: true } },
  groups: { select: { groupId: true, group: { select: { id: true, name: true } } } },
  exempts: { select: { studentId: true } },
  individual: true,
  students: { select: { studentId: true } },
  overrides: { select: { studentId: true, done: true, adjust: true } },
} as const;

type Override = { studentId: string; done: boolean | null; adjust: number };

export type AssignmentRow = {
  id: string; teacherId: string; packageId: string; minAttempts: number; deadline: Date; coinReward: number | null; createdAt: Date;
  groups: { groupId: string }[]; exempts: { studentId: string }[];
  individual: boolean; students: { studentId: string }[];
  overrides?: Override[];
};

/** Tapşırığın tələbələri: qrup üzvləri − azad edilənlər; tək-tək tapşırıqda yalnız seçilənlər (silinmiş hesablar yox) */
export async function assignmentStudents(a: AssignmentRow) {
  const members = await prisma.groupMember.findMany({
    where: { groupId: { in: a.groups.map((g) => g.groupId) }, student: { deletedAt: null } },
    select: { groupId: true, student: { select: { id: true, name: true, photo: true } } },
  });
  const exempt = new Set(a.exempts.map((e) => e.studentId));
  const chosen = new Set(a.students.map((s) => s.studentId));
  const map = new Map<string, { id: string; name: string; photo: string | null; groupIds: string[] }>();
  for (const m of members) {
    if (a.individual ? !chosen.has(m.student.id) : exempt.has(m.student.id)) continue;
    const s = map.get(m.student.id) ?? { ...m.student, groupIds: [] };
    s.groupIds.push(m.groupId);
    map.set(m.student.id, s);
  }
  return [...map.values()];
}

type Counted = { id: string; score: number | null; totalScore: number | null; finishedAt: Date };

/**
 * Tapşırığa sayılan cəhdlər (tələbə üzrə).
 * Tələbənin eyni paketdən bir neçə açıq tapşırığı varsa, hər cəhd son tarixi ən yaxın olan, hələ bitməmiş tapşırığa yazılır
 * (bir test iki tapşırığa birdən sayılmır). O tapşırıq dolubsa və ya vaxtı keçibsə – növbətiyə keçir.
 */
export async function countedAttempts(a: AssignmentRow, studentIds: string[]) {
  const out = new Map<string, Counted[]>();
  if (!studentIds.length) return out;
  const ids = [...new Set(studentIds)];

  // Eyni paketin bu tələbələrə aid ola biləcək bütün tapşırıqları
  const siblings = await prisma.assignment.findMany({
    where: {
      packageId: a.packageId,
      OR: [
        { individual: false, groups: { some: { group: { members: { some: { studentId: { in: ids } } } } } } },
        { individual: true, students: { some: { studentId: { in: ids } } } },
      ],
    },
    select: {
      id: true, createdAt: true, deadline: true, minAttempts: true, individual: true,
      groups: { select: { groupId: true } }, exempts: { select: { studentId: true } },
      students: { select: { studentId: true } },
    },
  });
  const all = siblings.some((x) => x.id === a.id) ? siblings : [...siblings, a];
  const groupIds = [...new Set(all.flatMap((x) => x.groups.map((g) => g.groupId)))];
  const members = await prisma.groupMember.findMany({ where: { studentId: { in: ids }, groupId: { in: groupIds } }, select: { studentId: true, groupId: true } });
  const inGroup = new Set(members.map((m) => `${m.groupId}:${m.studentId}`));
  const belongs = (x: (typeof all)[number], sid: string) =>
    x.id === a.id ||
    (x.individual
      ? x.students.some((s) => s.studentId === sid)
      : !x.exempts.some((e) => e.studentId === sid) && x.groups.some((g) => inGroup.has(`${g.groupId}:${sid}`)));

  const from = new Date(Math.min(...all.map((x) => x.createdAt.getTime())));
  const to = new Date(Math.max(...all.map((x) => x.deadline.getTime())));
  const rows = await prisma.studentAttempt.findMany({
    where: { packageId: a.packageId, studentId: { in: ids }, startedAt: { gte: from }, finishedAt: { not: null, lte: to } },
    select: { id: true, studentId: true, score: true, totalScore: true, startedAt: true, finishedAt: true, _count: { select: { answers: true } } },
    orderBy: { finishedAt: "asc" },
  });

  for (const sid of ids) {
    const mine = all
      .filter((x) => belongs(x, sid))
      .sort((p, q) => p.deadline.getTime() - q.deadline.getTime() || p.createdAt.getTime() - q.createdAt.getTime());
    const got = new Map<string, Counted[]>(mine.map((x) => [x.id, []]));
    // Müəllimin əl ilə qeydi (status və ya say düzəlişi) cəhdlərin hansı tapşırığa yazılmasına təsir etmir
    const full = (x: (typeof mine)[number]) => got.get(x.id)!.length >= x.minAttempts;
    for (const r of rows) {
      if (r.studentId !== sid || !countsForRanking(r._count.answers, r.totalScore)) continue;
      const ok = mine.filter((x) => x.createdAt <= r.startedAt && r.finishedAt! <= x.deadline);
      const target = ok.find((x) => !full(x)) ?? ok[0];
      if (target) got.get(target.id)!.push({ id: r.id, score: r.score, totalScore: r.totalScore, finishedAt: r.finishedAt! });
    }
    const list = got.get(a.id) ?? [];
    if (list.length) out.set(sid, list);
  }
  return out;
}

export type Status = "done" | "pending" | "overdue";
export const statusOf = (count: number, min: number, deadline: Date, now = Date.now()): Status =>
  count >= min ? "done" : deadline.getTime() < now ? "overdue" : "pending";

/**
 * Tələbənin irəliləyişi müəllimin əl ilə qeydi nəzərə alınmaqla (real – sayılan cəhdlər):
 * count – göstərilən say (real + düzəliş), status – "etdi/etmədi" qeydi varsa o, yoxsa count-a görə, manual – əl ilə qeyd var.
 */
export function progressFor(
  a: { minAttempts: number; deadline: Date; overrides?: Override[] },
  studentId: string, real: number, now = Date.now(),
): { count: number; status: Status; manual: boolean } {
  const o = a.overrides?.find((x) => x.studentId === studentId);
  const count = Math.max(0, real + (o?.adjust ?? 0));
  const done = o?.done ?? null;
  const status: Status =
    done === null ? statusOf(count, a.minAttempts, a.deadline, now) : done ? "done" : a.deadline.getTime() < now ? "overdue" : "pending";
  return { count, status, manual: !!o };
}

/**
 * Tələbə bu paketdə test bitirəndə çağırılır: vaxtı bitməmiş tapşırığı indi tamamlayıbsa və coin təyin olunubsa,
 * müəllimin balansından bir dəfə verilir (balans çatmasa – verilmir, sonrakı yoxlamada yenə cəhd olunur).
 */
export async function settleAssignments(studentId: string, packageId: string) {
  const now = new Date();
  const list = await prisma.assignment.findMany({
    where: {
      packageId,
      coinReward: { gt: 0 },
      deadline: { gte: now },
      OR: [
        { individual: false, groups: { some: { group: { members: { some: { studentId } } } } }, exempts: { none: { studentId } } },
        { individual: true, students: { some: { studentId } } },
      ],
      rewards: { none: { studentId } },
    },
    select: { ...ASSIGNMENT_SELECT },
  });
  for (const a of list) {
    const real = (await countedAttempts(a, [studentId])).get(studentId)?.length ?? 0;
    const n = progressFor(a, studentId, real).count;
    if (n < a.minAttempts || !a.coinReward) continue;
    try {
      await prisma.$transaction(async (tx) => {
        // Əvvəl qeyd: paralel çağırışda iki dəfə verilməsin
        await tx.assignmentReward.create({ data: { assignmentId: a.id, studentId, coins: a.coinReward! } });
        await transferCoins({ fromId: a.teacherId, toId: studentId, amount: a.coinReward!, reason: `Tapşırıq: ${a.package.name}`, tx });
      });
    } catch (e) {
      if (!(e instanceof InsufficientCoins) && !(e as { code?: string }).code?.startsWith("P2002")) console.error("Tapşırıq coin xətası:", e);
    }
  }
}
