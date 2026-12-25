-- Test paketinə bağlı tətbiq (məs. "word"): tələbə testi işləyərkən sualların yanında açılır.
-- Deploy-dan ƏVVƏL bazada işlədilir; köhnə kodla da uyğundur, təkrar işlətmək olar.
ALTER TABLE "test_packages" ADD COLUMN IF NOT EXISTS "app" TEXT;
