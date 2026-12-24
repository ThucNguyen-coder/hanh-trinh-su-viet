'use client';

import type { AdminSource, ChapterStatus, ContentRef } from '@su-viet/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { toApiError, type ApiError } from '@/lib/api';

export const STATUS_LABEL: Record<ChapterStatus, string> = {
  draft: 'Nháp',
  pending: 'Chờ duyệt',
  published: 'Đã xuất bản',
};
export const VISIBILITY_LABEL = {
  open: 'Mở chơi',
  soon: 'Sắp ra mắt',
  hidden: 'Ẩn',
} as const;
export const CONTENT_LABEL = {
  chapter: 'Chương',
  scene: 'Cảnh',
  line: 'Lời thoại',
  option: 'Phương án',
  ending: 'Kết cục',
} as const;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export function LoadFailed({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <Notice
      kind="error"
      action={
        <Button size="small" onClick={onRetry}>
          Thử lại
        </Button>
      }
    >
      {error.message}
    </Notice>
  );
}

const isRefs = (value: unknown): value is ContentRef[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'object' && v !== null && 'label' in v);

/** An API error, with the list of affected content when the server sent one. */
export function ErrorNotice({ error }: { error: ApiError | undefined }) {
  if (!error) return null;
  const { details } = error.body;
  return (
    <Notice kind="error">
      <p>{error.message}</p>
      {isRefs(details) && (
        <ul className="mt-1 list-disc pl-5">
          {details.map((ref) => (
            <li key={`${ref.contentType}-${ref.contentId}`}>
              {CONTENT_LABEL[ref.contentType]}: {ref.label}
            </li>
          ))}
        </ul>
      )}
    </Notice>
  );
}

/** One button press = one request, with its error shown nearby. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (reason) {
      setError(toApiError(reason));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error, clear: () => setError(undefined) };
}

/**
 * Edits on top of what the server has. `value` follows the server until the
 * first change; `reset` drops the changes after saving.
 */
export function useDraft<T>(saved: T) {
  const [draft, setDraft] = useState<T>();
  const dirty = draft !== undefined;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return {
    value: draft ?? saved,
    dirty,
    set: (change: Partial<T>) => setDraft((d) => ({ ...(d ?? saved), ...change })),
    reset: () => setDraft(undefined),
  };
}

export function SaveBar(props: {
  dirty: boolean;
  busy: boolean;
  label: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={props.busy}>
        {props.busy ? 'Đang lưu…' : props.label}
      </Button>
      {props.dirty && <span className="text-sm font-medium">Có thay đổi chưa lưu</span>}
      {props.children}
    </div>
  );
}

export interface Evidence {
  sourceIds: number[];
  needsCheck: boolean;
}

/** Sources of a piece of content, and the "needs checking" flag. */
export function EvidenceFields(props: {
  value: Evidence;
  sources: AdminSource[];
  onChange: (value: Evidence) => void;
}) {
  const { value, sources, onChange } = props;
  const toggle = (id: number) =>
    onChange({
      ...value,
      sourceIds: value.sourceIds.includes(id)
        ? value.sourceIds.filter((s) => s !== id)
        : [...value.sourceIds, id],
    });
  return (
    <fieldset className="grid gap-2 rounded-md border border-line p-3">
      <legend className="px-1 text-sm font-medium">Kiểm chứng</legend>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-5 accent-river"
          checked={value.needsCheck}
          onChange={(e) => onChange({ ...value, needsCheck: e.target.checked })}
        />
        Cần kiểm chứng
      </label>
      <details>
        <summary>Nguồn đã gắn: {value.sourceIds.length}</summary>
        {sources.length ? (
          <ul className="mt-2 grid gap-1">
            {sources.map((source) => (
              <li key={source.sourceId}>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-river"
                    checked={value.sourceIds.includes(source.sourceId)}
                    onChange={() => toggle(source.sourceId)}
                  />
                  {source.title}
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">Chưa có nguồn nào. Thêm ở trang Nguồn tư liệu trước.</p>
        )}
      </details>
    </fieldset>
  );
}

/**
 * Asks before deleting. A refusal (content still in use, chapter published)
 * stays in the box together with the list of affected places (US-51).
 */
export function DeleteButton(props: {
  label: string;
  /** What exactly disappears. */
  question: ReactNode;
  onDelete: () => Promise<unknown>;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const { run, busy, error, clear } = useAction();
  const start = () => {
    clear();
    setOpen(true);
  };
  return (
    <>
      <Button variant="outline" size="small" aria-label={props.ariaLabel} onClick={start}>
        {props.label}
      </Button>
      <Dialog
        open={open}
        title={`${props.label}?`}
        description={props.question}
        onClose={() => setOpen(false)}
      >
        <ErrorNotice error={error} />
        <DialogActions>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {error ? 'Đóng' : 'Hủy'}
          </Button>
          {!error && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={async () => {
                if (await run(props.onDelete)) setOpen(false);
              }}
            >
              Xóa
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}

/** Previous and next page, shown only when there is more than one. */
export function Pager(props: { page: number; pages: number; onChange: (page: number) => void }) {
  const { page, pages, onChange } = props;
  if (pages <= 1) return null;
  return (
    <nav aria-label="Trang" className="flex items-center gap-3">
      <Button
        variant="outline"
        size="small"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        Trang trước
      </Button>
      Trang {page}/{pages}
      <Button
        variant="outline"
        size="small"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        Trang sau
      </Button>
    </nav>
  );
}

/** Up and down buttons; they work with the keyboard, unlike dragging. */
export function MoveButtons(props: {
  name: string;
  index: number;
  count: number;
  disabled?: boolean;
  onMove: (to: number) => void;
}) {
  return (
    <span className="flex gap-1">
      <Button
        variant="outline"
        size="small"
        aria-label={`Đưa ${props.name} lên`}
        disabled={props.disabled || props.index === 0}
        onClick={() => props.onMove(props.index - 1)}
      >
        ↑
      </Button>
      <Button
        variant="outline"
        size="small"
        aria-label={`Đưa ${props.name} xuống`}
        disabled={props.disabled || props.index === props.count - 1}
        onClick={() => props.onMove(props.index + 1)}
      >
        ↓
      </Button>
    </span>
  );
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list];
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}
