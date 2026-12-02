"use client";

import { PageHeader } from "@/components/ui";
import PinnedList from "@/components/PinnedList";

/** Tələbə: test işləyərkən "Yadda saxla" etdiyi suallar. Cavab yalnız həmin testi bitirdikdən sonra görünür. */
export default function PinnedPage() {
  return (
    <div className="page-narrow">
      <PageHeader title="Saxlanmış suallar" subtitle="Test işləyərkən “Yadda saxla” etdiyiniz suallar" back="/student/my-tests" />
      <PinnedList viewer="student" />
    </div>
  );
}
