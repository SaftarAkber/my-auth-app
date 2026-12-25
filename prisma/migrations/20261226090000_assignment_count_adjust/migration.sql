-- Müəllim tapşırıqda tələbənin sayını əl ilə artırıb-azalda bilir (məs. 1/2 → 2/2).
-- Deploy-dan ƏVVƏL bazada işlədilir; köhnə kodla da uyğundur, təkrar işlətmək olar.
ALTER TABLE "assignment_overrides" ADD COLUMN IF NOT EXISTS "adjust" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "assignment_overrides" ALTER COLUMN "done" DROP NOT NULL;
