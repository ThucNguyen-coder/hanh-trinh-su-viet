'use client';

import { chapterCreateSchema, type AdminChapterRow, type Visibility } from '@su-viet/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ErrorNotice,
  LoadFailed,
  MoveButtons,
  moved,
  STATUS_LABEL,
  useAction,
  VISIBILITY_LABEL,
} from './shared';
import { Form, useSubmit } from '@/components/site/form';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

export function ChapterTable() {
  const chapters = useLoad(() => api.get<AdminChapterRow[]>('/admin/chapters'), []);
  const [creating, setCreating] = useState(false);
  const { run, busy, error } = useAction();
  const act = async (action: () => Promise<unknown>) => {
    await run(action);
    chapters.reload(); // also after a refusal, so the screen shows what is really saved
  };

  if (chapters.error) return <LoadFailed error={chapters.error} onRetry={chapters.reload} />;
  if (!chapters.data) return <p>Đang tải danh sách chương…</p>;
  const rows = chapters.data;
  const pending = rows.filter((chapter) => chapter.status === 'pending');
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Chương</h1>
        {!creating && <Button onClick={() => setCreating(true)}>Tạo chương</Button>}
      </div>
      {creating && <CreateChapter onCancel={() => setCreating(false)} />}
      <ErrorNotice error={error} />
      {pending.length > 0 && (
        <section className="grid gap-2 rounded-lg border-l-4 border-marigold bg-paper p-4">
          <h2 className="text-lg font-bold">Chờ duyệt ({pending.length})</h2>
          <ul className="list-disc pl-5">
            {pending.map((chapter) => (
              <li key={chapter.chapterId}>
                <Link href={`/quan-tri/chuong/${chapter.chapterId}`} className="underline">
                  Xem {chapter.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {rows.length === 0 ? (
        <p>Chưa có chương nào. Bấm Tạo chương để bắt đầu.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg bg-paper">
          <table className="w-full min-w-3xl text-left">
            <thead>
              <tr className="border-b-2 border-line [&>th]:px-4 [&>th]:py-3">
                <th scope="col">Thứ tự</th>
                <th scope="col">Chương</th>
                <th scope="col">Số cảnh</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Người chơi thấy</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((chapter, index) => (
                <tr
                  key={chapter.chapterId}
                  className="border-b border-line last:border-0 [&>td]:px-4 [&>td]:py-3"
                >
                  <td>
                    <MoveButtons
                      name={chapter.title}
                      index={index}
                      count={rows.length}
                      disabled={busy}
                      onMove={(to) =>
                        void act(() =>
                          api.put('/admin/chapters/order', {
                            ids: moved(rows, index, to).map((r) => r.chapterId),
                          }),
                        )
                      }
                    />
                  </td>
                  <td>
                    <Link
                      href={`/quan-tri/chuong/${chapter.chapterId}`}
                      className="font-semibold underline"
                    >
                      {chapter.title}
                    </Link>
                    <p className="text-sm">{chapter.era}</p>
                  </td>
                  <td>{chapter.sceneCount}</td>
                  <td>{STATUS_LABEL[chapter.status]}</td>
                  <td>
                    <Select
                      aria-label={`Hiển thị của ${chapter.title}`}
                      value={chapter.visibility}
                      disabled={busy}
                      onChange={(e) =>
                        void act(() =>
                          api.put(`/admin/chapters/${chapter.chapterId}/visibility`, {
                            visibility: e.target.value as Visibility,
                          }),
                        )
                      }
                    >
                      {Object.entries(VISIBILITY_LABEL).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function CreateChapter({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({ title: '', era: '', description: '' });
  const { submit, busy, fields, error } = useSubmit(chapterCreateSchema, async (data) => {
    const { chapterId } = await api.post<{ chapterId: number }>('/admin/chapters', data);
    router.push(`/quan-tri/chuong/${chapterId}`);
  });
  return (
    <Form
      className="grid gap-4 rounded-lg bg-paper p-5 md:grid-cols-2"
      onSubmit={() => void submit(form)}
    >
      <Field label="Tên chương" error={fields.title}>
        <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </Field>
      <Field label="Thời kỳ" error={fields.era}>
        <Input value={form.era} onChange={(e) => setForm({ ...form, era: e.target.value })} />
      </Field>
      <Field label="Mô tả" error={fields.description} className="md:col-span-2">
        <Textarea
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>
      <div className="grid gap-3 md:col-span-2">
        {!Object.keys(fields).length && <ErrorNotice error={error} />}
        <div className="flex gap-3">
          <Button type="submit" disabled={busy}>
            Tạo bản nháp
          </Button>
          <Button variant="outline" onClick={onCancel}>
            Hủy
          </Button>
        </div>
      </div>
    </Form>
  );
}
