-- AlterTable
ALTER TABLE "test_retakes" ADD COLUMN "sourceAttemptId" TEXT;

-- CreateTable
CREATE TABLE "shared_questions" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shared_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shared_questions_groupId_questionId_userId_key" ON "shared_questions"("groupId", "questionId", "userId");

-- CreateIndex
CREATE INDEX "shared_questions_groupId_createdAt_idx" ON "shared_questions"("groupId", "createdAt");

-- AddForeignKey
ALTER TABLE "shared_questions" ADD CONSTRAINT "shared_questions_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_questions" ADD CONSTRAINT "shared_questions_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_questions" ADD CONSTRAINT "shared_questions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
