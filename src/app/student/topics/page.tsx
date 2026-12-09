"use client";

import Link from "next/link";
import { useFetch } from "@/lib/api";
import { Empty, ErrorBox, PageHeader, SkeletonList } from "@/components/ui";
import TopicList from "@/components/topics/TopicList";

/** Tələbə: üzv olduğu bütün qrupların mövzuları bir yerdə (qısa yol). */
export default function StudentTopicsPage() {
  const { data, loading, error, reload } = useFetch<{ enrollments: { status: string; group: { id: string; name: string } }[] }>("/api/enrollment/my");
  const groups = (data?.enrollments ?? []).filter((e) => e.status === "ACCEPTED").map((e) => e.group);

  return (
    <div className="page">
      <PageHeader title="Mövzular" subtitle="Hər mövzuda müəllimin qeydləri, testləri və videoları bir yerdə" />
      {loading && !data ? (
        <SkeletonList rows={2} className="h-36" />
      ) : error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : groups.length === 0 ? (
        <Empty icon="book" title="Hələ qrupunuz yoxdur" text="Qrupa qoşulduqdan sonra mövzular burada görünəcək." action={<Link href="/student/teachers" className="btn-primary btn-sm">Qrup tap</Link>} />
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.id}>
              <h2 className="mb-3 text-base font-bold">
                <Link href={`/student/groups/${g.id}?tab=topics`} className="hover:text-brand">{g.name}</Link>
              </h2>
              <TopicList groupId={g.id} fromTopics />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
