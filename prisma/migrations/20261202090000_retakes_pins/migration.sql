-- Müəllimin yenidən işləmə icazəsi və tələbənin yadda saxladığı suallar
CREATE TABLE "test_retakes" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),
    "attemptId" TEXT,
    CONSTRAINT "test_retakes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "test_retakes_studentId_usedAt_idx" ON "test_retakes"("studentId", "usedAt");
CREATE INDEX "test_retakes_packageId_idx" ON "test_retakes"("packageId");
ALTER TABLE "test_retakes" ADD CONSTRAINT "test_retakes_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "test_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "test_retakes" ADD CONSTRAINT "test_retakes_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "pinned_questions" (
    "studentId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pinned_questions_pkey" PRIMARY KEY ("studentId","questionId")
);
CREATE INDEX "pinned_questions_studentId_createdAt_idx" ON "pinned_questions"("studentId", "createdAt");
ALTER TABLE "pinned_questions" ADD CONSTRAINT "pinned_questions_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pinned_questions" ADD CONSTRAINT "pinned_questions_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
