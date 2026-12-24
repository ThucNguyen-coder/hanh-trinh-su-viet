'use client';

import type { AdminChapterRow, NeedsCheckItem } from '@su-viet/shared';
import Link from 'next/link';
import { useState } from 'react';
import { CONTENT_LABEL, LoadFailed } from './shared';
import { Field, Select } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

export function NeedsCheckList() {
  const [chapterId, setChapterId] = useState('');
  const chapters = useLoad(() => api.get<AdminChapterRow[]>('/admin/chapters'), []);
  const items = useLoad(
    () => api.get<NeedsCheckItem[]>(`/admin/needs-check${chapterId && `?chapterId=${chapterId}`}`),
    [chapterId],
  );
  return (
    <>
      <h1 className="text-3xl font-bold">Nội dung cần kiểm chứng</h1>
      <p className="max-w-prose">
        Nội dung trong danh sách này chưa có nguồn chắc chắn. Chương còn mục nào ở đây thì chưa xuất
        bản được.
      </p>
      <Field label="Chương" className="max-w-md">
        <Select value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
          <option value="">Tất cả các chương</option>
          {chapters.data?.map((chapter) => (
            <option key={chapter.chapterId} value={chapter.chapterId}>
              {chapter.title}
            </option>
          ))}
        </Select>
      </Field>
      {items.error && <LoadFailed error={items.error} onRetry={items.reload} />}
      {items.data?.length === 0 && <p>Không còn nội dung nào cần kiểm chứng.</p>}
      <ul className="grid gap-2">
        {items.data?.map((item) => (
          <li
            key={`${item.contentType}-${item.contentId}`}
            className="rounded-md bg-paper px-4 py-3"
          >
            <Link href={`/quan-tri/chuong/${item.chapterId}`} className="font-semibold underline">
              {CONTENT_LABEL[item.contentType]}: {item.label}
            </Link>
            <p className="text-sm">{item.chapterTitle}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
