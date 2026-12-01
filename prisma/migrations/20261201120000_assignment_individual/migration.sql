-- Tək-tək seçilmiş tələbələrə verilən tapşırıqlar
ALTER TABLE "assignments" ADD COLUMN "individual" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "assignment_students" (
    "assignmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    CONSTRAINT "assignment_students_pkey" PRIMARY KEY ("assignmentId","studentId")
);
CREATE INDEX "assignment_students_studentId_idx" ON "assignment_students"("studentId");
ALTER TABLE "assignment_students" ADD CONSTRAINT "assignment_students_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_students" ADD CONSTRAINT "assignment_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Köhnə tapşırıqlar: azad edilənlər tapşırıq verilənlərdən çoxdursa – bu "tək-tək seç" idi
UPDATE "assignments" a SET "individual" = true
WHERE (SELECT count(*) FROM "assignment_exempts" e WHERE e."assignmentId" = a."id") >
      (SELECT count(DISTINCT m."studentId") FROM "group_members" m
         JOIN "assignment_groups" g ON g."groupId" = m."groupId"
        WHERE g."assignmentId" = a."id"
          AND m."studentId" NOT IN (SELECT e2."studentId" FROM "assignment_exempts" e2 WHERE e2."assignmentId" = a."id"));

INSERT INTO "assignment_students" ("assignmentId", "studentId")
SELECT DISTINCT a."id", m."studentId"
  FROM "assignments" a
  JOIN "assignment_groups" g ON g."assignmentId" = a."id"
  JOIN "group_members" m ON m."groupId" = g."groupId"
 WHERE a."individual" = true
   AND m."studentId" NOT IN (SELECT e."studentId" FROM "assignment_exempts" e WHERE e."assignmentId" = a."id")
ON CONFLICT DO NOTHING;
