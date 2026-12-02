"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { Icon, PageHeader } from "@/components/ui";
import StudentAssignments from "@/components/StudentAssignments";

export default function StudentAssignmentsPage() {
  const { user } = useAuth();
  return (
    <div className="page-narrow">
      <PageHeader
        title="Tapşırıqlar"
        subtitle="Müəllimlərin verdiyi ev tapşırıqları"
        actions={user ? <Link href={`/u/${user.id}?tab=tasks`} className="btn-secondary btn-sm"><Icon name="calendar" size={14} /> Təqvim</Link> : undefined}
      />
      <StudentAssignments />
    </div>
  );
}
