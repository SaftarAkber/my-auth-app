"use client";

import { PageHeader } from "@/components/ui";
import PinnedList from "@/components/PinnedList";

/** Müəllim: tələbələrin test işləyərkən "Yadda saxla" etdikləri suallar (sual üzrə, kim saxlayıb, nə cavab verib) */
export default function TeacherPinnedPage() {
  return (
    <div className="page-narrow">
      <PageHeader title="Saxlanmış suallar" subtitle="Tələbələrin test işləyərkən yadda saxladıqları suallar" />
      <PinnedList viewer="teacher" />
    </div>
  );
}
