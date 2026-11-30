import type { Prisma } from "@prisma/client";

/** Müəllimin öz paketlərinə gələn sual bildirişləri */
export const teacherReportsWhere = (teacherId: string): Prisma.QuestionReportWhereInput => ({
  question: {
    package: {
      deletedAt: null,
      OR: [
        { collection: { teacherId } },
        { group: { teacherId } },
        { testPackageGroups: { some: { group: { teacherId } } } },
      ],
    },
  },
});
