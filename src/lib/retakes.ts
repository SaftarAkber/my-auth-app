import { prisma } from "@/lib/prisma";

/** Tələbənin hələ istifadə olunmamış "yenidən işlə" icazələri (paket id-ləri) */
export async function openRetakes(studentId: string) {
  const rows = await prisma.testRetake.findMany({
    where: { studentId, usedAt: null, package: { deletedAt: null } },
    select: { packageId: true },
  });
  return new Set(rows.map((r) => r.packageId));
}
