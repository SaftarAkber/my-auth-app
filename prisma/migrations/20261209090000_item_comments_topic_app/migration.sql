-- AlterTable
ALTER TABLE "topics" ADD COLUMN     "app" TEXT;

-- CreateTable
CREATE TABLE "item_comments" (
    "id" TEXT NOT NULL,
    "sharedId" TEXT,
    "reportId" TEXT,
    "teacherId" TEXT NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "videoId" TEXT,
    "youtubeUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "item_comments_sharedId_idx" ON "item_comments"("sharedId");

-- CreateIndex
CREATE INDEX "item_comments_reportId_idx" ON "item_comments"("reportId");

-- AddForeignKey
ALTER TABLE "item_comments" ADD CONSTRAINT "item_comments_sharedId_fkey" FOREIGN KEY ("sharedId") REFERENCES "shared_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comments" ADD CONSTRAINT "item_comments_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "question_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comments" ADD CONSTRAINT "item_comments_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comments" ADD CONSTRAINT "item_comments_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "videos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

