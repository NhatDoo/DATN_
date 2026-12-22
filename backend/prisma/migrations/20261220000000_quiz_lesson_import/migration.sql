ALTER TABLE "CourseQuiz"
ADD COLUMN "lessonId" UUID;

CREATE INDEX "CourseQuiz_lessonId_idx" ON "CourseQuiz"("lessonId");

ALTER TABLE "CourseQuiz"
ADD CONSTRAINT "CourseQuiz_lessonId_fkey"
FOREIGN KEY ("lessonId") REFERENCES "CourseLesson"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
