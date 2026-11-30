"use client";

import { useRouter } from "next/navigation";
import { AssignmentEditor } from "@/components/GroupAssignments";
import { PageHeader } from "@/components/ui";

/** Müəllim: yeni tapşırıq (qrupdakı pəncərənin eynisi, ayrıca səhifədə) */
export default function NewAssignmentPage() {
  const router = useRouter();
  return (
    <div className="page mx-auto max-w-[820px]">
      <PageHeader title="Yeni tapşırıq" back="/teacher/assignments" />
      <AssignmentEditor asPage initial={null} onClose={() => router.back()} onSaved={() => router.push("/teacher/assignments")} />
    </div>
  );
}
