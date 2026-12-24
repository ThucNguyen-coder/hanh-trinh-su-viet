'use client';

import {
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  type AdminFeedback,
  type FeedbackStatus,
} from '@su-viet/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ErrorNotice, formatDate, LoadFailed, Pager, useAction } from './shared';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';
import { FEEDBACK_LABEL, FEEDBACK_STATUS_LABEL } from '@/lib/labels';
import { useLoad } from '@/lib/use-load';

interface Page {
  feedbacks: AdminFeedback[];
  total: number;
  pageSize: number;
}

export function FeedbackList() {
  const router = useRouter();
  const [query, setQuery] = useState({ type: '', status: '', page: 1 });
  /** The feedback whose content was deleted, after trying to open it. */
  const [goneId, setGoneId] = useState<number>();
  const { run, busy, error } = useAction();
  const list = useLoad(
    () =>
      api.get<Page>(
        `/admin/feedbacks?type=${query.type}&status=${query.status}&page=${String(query.page)}`,
      ),
    [query],
  );
  const open = (item: AdminFeedback) => {
    if (!item.placeExists) return setGoneId(item.feedbackId);
    const place = item.sceneId === null ? `ending-${item.endingId}` : `scene-${item.sceneId}`;
    router.push(`/quan-tri/chuong/${item.chapterId}#${place}`);
  };
  const setStatus = async (item: AdminFeedback, status: FeedbackStatus) => {
    await run(() => api.patch(`/admin/feedbacks/${item.feedbackId}`, { status }));
    list.reload();
  };
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / (list.data?.pageSize ?? 1)));

  return (
    <>
      <h1 className="text-3xl font-bold">Phản hồi của người chơi</h1>
      <div className="flex flex-wrap gap-4">
        <Field label="Loại" className="min-w-52">
          <Select
            value={query.type}
            onChange={(e) => setQuery({ ...query, type: e.target.value, page: 1 })}
          >
            <option value="">Tất cả</option>
            {FEEDBACK_TYPES.map((type) => (
              <option key={type} value={type}>
                {FEEDBACK_LABEL[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Trạng thái" className="min-w-52">
          <Select
            value={query.status}
            onChange={(e) => setQuery({ ...query, status: e.target.value, page: 1 })}
          >
            <option value="">Tất cả</option>
            {FEEDBACK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {FEEDBACK_STATUS_LABEL[status]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <ErrorNotice error={error} />
      {list.error && <LoadFailed error={list.error} onRetry={list.reload} />}
      {list.data?.feedbacks.length === 0 && <p>Không có phản hồi nào khớp bộ lọc.</p>}
      <ul className="grid gap-4">
        {list.data?.feedbacks.map((item) => (
          <li key={item.feedbackId} className="grid gap-3 rounded-lg bg-paper p-5">
            <div className="flex flex-wrap items-baseline gap-x-4">
              <h2 className="font-bold">{FEEDBACK_LABEL[item.type]}</h2>
              <span>{item.placeLabel}</span>
              <span className="ml-auto text-sm">
                {formatDate(item.createdAt)}, {item.userName ?? 'tài khoản đã xóa'}
              </span>
            </div>
            <p className="whitespace-pre-line">{item.message}</p>
            {goneId === item.feedbackId && (
              <Notice kind="error">Nội dung này không còn: cảnh hoặc kết cục đã bị xóa.</Notice>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label={`Trạng thái của phản hồi ${item.feedbackId}`}
                className="w-auto"
                value={item.status}
                disabled={busy}
                onChange={(e) => void setStatus(item, e.target.value as FeedbackStatus)}
              >
                {FEEDBACK_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {FEEDBACK_STATUS_LABEL[status]}
                  </option>
                ))}
              </Select>
              <Button variant="outline" size="small" onClick={() => open(item)}>
                Mở vị trí
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Pager page={query.page} pages={pages} onChange={(page) => setQuery({ ...query, page })} />
    </>
  );
}
