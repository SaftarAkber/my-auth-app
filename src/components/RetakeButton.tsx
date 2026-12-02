"use client";

import { useState } from "react";
import { api, errMsg } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon, Spinner, useConfirm, useToast } from "@/components/ui";

/**
 * Müəllim: tələbəyə bitirdiyi testi (bütün paketi) bir dəfə yenidən işləməyə icazə verir.
 * Sual bankında (bank=true) isə həmin cəhdin sualları davam etdirilir: cavablanmışlar kilidli, yalnız boşlar yazılır
 * (attemptId verilməyibsə – tələbənin son cəhdi). Tələbəyə bildiriş gedir, ana səhifəsində "Davam et" kartı çıxır.
 */
export default function RetakeButton({
  packageId, studentId, packageName, studentName, icon = false, className, bank = false, attemptId,
}: { packageId: string; studentId: string; packageName: string; studentName: string; icon?: boolean; className?: string; bank?: boolean; attemptId?: string }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function grant() {
    const ok = await confirm(
      bank
        ? {
            title: "Təkrar işləməyə icazə verilsin?",
            message: `${studentName} “${packageName}” bankındakı ${attemptId ? "bu" : "son"} cəhdinin suallarını davam etdirəcək: cavab verdiyi suallar və səhvləri görünəcək, amma dəyişdirə bilməyəcək, yalnız boş qalanları yazacaq. Bir dəfəlikdir, yenidən lazım olsa yenə icazə verərsiniz. Tələbəyə bildiriş gedəcək.`,
            confirmText: "İcazə ver",
          }
        : {
            title: "Yenidən işləməyə icazə verilsin?",
            message: `${studentName} “${packageName}” testini bir dəfə yenidən işləyə biləcək (testin vaxtı bitibsə belə). Əvvəlki nəticə silinmir. Tələbəyə bildiriş gedəcək.`,
            confirmText: "İcazə ver",
          },
    );
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api<{ already?: boolean }>("/api/retakes", { body: { packageId, studentId, ...(attemptId ? { attemptId } : {}) } });
      setDone(true);
      toast.success(r.already ? "İcazə artıq verilib, tələbə hələ istifadə etməyib" : "İcazə verildi, tələbəyə bildiriş göndərildi");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const label = done ? "İcazə verilib" : bank ? "Təkrar işləsin" : "Yenidən işləsin";
  if (icon) {
    return (
      <button
        type="button"
        className={cx("btn-icon shrink-0", done ? "text-ok" : "text-muted hover:!text-brand", className)}
        aria-label={label}
        title={done ? "Yenidən işləmə icazəsi verilib" : bank ? "Bu cəhdin boş qalan suallarını yazmağa icazə ver" : "Testi yenidən işləməyə icazə ver"}
        onClick={grant}
        disabled={busy || done}
      >
        {busy ? <Spinner /> : <Icon name={done ? "check" : "retry"} size={16} />}
      </button>
    );
  }
  return (
    <button type="button" className={cx("btn-secondary btn-sm", className)} onClick={grant} disabled={busy || done}>
      {busy ? <Spinner /> : <Icon name={done ? "check" : "retry"} size={14} />} {label}
    </button>
  );
}
