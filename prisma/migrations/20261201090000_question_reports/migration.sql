-- Sualın redaktədən əvvəlki köhnə nüsxəsi (keçmiş nəticələr üçün)
ALTER TABLE "questions" ADD COLUMN "sourceId" TEXT;

-- Müəllim yanlış cavabı düzgün sayıb
ALTER TABLE "student_answers" ADD COLUMN "overridden" BOOLEAN NOT NULL DEFAULT false;

-- Tələbələrin testdəki səhv barədə bildirişləri
CREATE TABLE "question_reports" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "attemptId" TEXT,
    "studentId" TEXT NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "question_reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "question_reports_packageId_idx" ON "question_reports"("packageId");
CREATE INDEX "question_reports_questionId_idx" ON "question_reports"("questionId");
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "student_attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
