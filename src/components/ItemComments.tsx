"use client";

import { useState } from "react";
import { api, errMsg } from "@/lib/api";
import { cx, fmtDateTime } from "@/lib/format";
import { Icon, useConfirm, useToast } from "@/components/ui";
import { CommentView, Editor, emptyDraft, type Draft } from "@/components/ReviewComments";

export interface ItemComment {
  id: string;
  text: string;
  images: string[];
  youtubeUrl: string | null;
  createdAt: string;
  video: { id: string; title: string; url: string } | null;
  teacher: { id: string; name: string; photo: string | null };
}

/**
 * Müəllim şərhləri: "Aktiv suallar" panelindəki sual (target.sharedId – qrupun hamısı görür)
 * və ya bildirilən sual (target.reportId – yalnız bildirən tələbə görür).
 * canEdit – müəllim yazır, redaktə edir, silir; qalanlar yalnız oxuyur.
 */
export default function ItemComments({
  target, comments, canEdit, onChanged, hint,
}: { target: { sharedId: string } | { reportId: string }; comments: ItemComment[]; canEdit: boolean; onChanged: () => void; hint?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function create(d: Draft) {
    try {
      await api("/api/item-comments", { body: { ...target, ...d } });
      setAdding(false);
      onChanged();
      toast.success("Şərh göndərildi");
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function update(id: string, d: Draft) {
    try {
      await api(`/api/item-comments/${id}`, { method: "PATCH", body: d });
      setEditing(null);
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function remove(c: ItemComment) {
    if (!(await confirm({ title: "Şərh silinsin?", confirmText: "Sil", danger: true }))) return;
    try {
      await api(`/api/item-comments/${c.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (!canEdit && comments.length === 0) return null;

  return (
    <div className="mt-4 space-y-2">
      {comments.map((c) =>
        editing === c.id ? (
          <Editor key={c.id} scopes={false} wrong={false} initial={{ text: c.text, images: c.images, scope: "ATTEMPT", videoId: c.video?.id ?? "", youtubeUrl: c.youtubeUrl ?? "" }} onSave={(d) => update(c.id, d)} onCancel={() => setEditing(null)} />
        ) : (
          <div key={c.id} className="rounded-lg border border-brand/20 bg-brand/5 p-2.5">
            <p className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-muted">
              <Icon name="message" size={12} className="text-brand" />
              <span className="text-brand">Müəllim şərhi</span>
              <span className="ml-auto font-normal">{fmtDateTime(c.createdAt)}</span>
            </p>
            <CommentView c={c}>
              {canEdit && (
                <div className="mt-2 flex gap-3 text-xs font-semibold text-muted">
                  <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setEditing(c.id)}><Icon name="edit" size={12} /> Redaktə</button>
                  <button type="button" className="inline-flex items-center gap-1 hover:text-bad" onClick={() => remove(c)}><Icon name="trash" size={12} /> Sil</button>
                </div>
              )}
            </CommentView>
          </div>
        ),
      )}
      {canEdit && (adding ? (
        <Editor scopes={false} wrong={false} initial={emptyDraft(false)} onSave={create} onCancel={() => setAdding(false)} placeholder={hint} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={cx("flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2 text-sm font-semibold text-muted transition hover:bg-tint")}>
          <Icon name="plus" size={14} /> Şərh
        </button>
      ))}
    </div>
  );
}
