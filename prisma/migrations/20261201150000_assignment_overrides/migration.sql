-- Müəllimin "etdi / etmədi" əl ilə qeydi
CREATE TABLE "assignment_overrides" (
    "assignmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "assignment_overrides_pkey" PRIMARY KEY ("assignmentId","studentId")
);
CREATE INDEX "assignment_overrides_studentId_idx" ON "assignment_overrides"("studentId");
ALTER TABLE "assignment_overrides" ADD CONSTRAINT "assignment_overrides_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_overrides" ADD CONSTRAINT "assignment_overrides_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
