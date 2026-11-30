"use client";

import GroupAssignments from "@/components/GroupAssignments";
import { PageHeader } from "@/components/ui";

/** Müəllim: bütün qrupların tapşırıqları bir yerdə */
export default function TeacherAssignmentsPage() {
  return (
    <div className="page mx-auto max-w-[1000px]">
      <PageHeader title="Tapşırıqlar" subtitle="Bütün qruplara verdiyiniz tapşırıqlar və tələbələrin irəliləyişi" />
      <GroupAssignments newHref="/teacher/assignments/new" />
    </div>
  );
}
