'use client';

import { sourceSchema, type AdminSource } from '@su-viet/shared';
import { useState } from 'react';
import { ErrorNotice, LoadFailed, useAction } from './shared';
import { Form, useSubmit } from '@/components/site/form';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

export function SourceManager() {
  const sources = useLoad(() => api.get<AdminSource[]>('/admin/sources'), []);
  const [editing, setEditing] = useState<number | 'new'>();
  const { run, busy, error } = useAction();
  const saved = () => {
    setEditing(undefined);
    sources.reload();
  };
  const remove = async (source: AdminSource) => {
    // A source in use is refused by the server, which lists where it is used.
    if (source.usageCount === 0 && !window.confirm(`Xóa nguồn “${source.title}”?`)) return;
    if (await run(() => api.delete(`/admin/sources/${source.sourceId}`))) sources.reload();
  };

  if (sources.error) return <LoadFailed error={sources.error} onRetry={sources.reload} />;
  if (!sources.data) return <p>Đang tải nguồn…</p>;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Nguồn tư liệu</h1>
        {editing !== 'new' && <Button onClick={() => setEditing('new')}>Thêm nguồn</Button>}
      </div>
      {editing === 'new' && <SourceForm onSaved={saved} onCancel={() => setEditing(undefined)} />}
      <ErrorNotice error={error} />
      {sources.data.length === 0 && <p>Chưa có nguồn nào. Bấm Thêm nguồn để ghi nguồn đầu tiên.</p>}
      <ul className="grid gap-3">
        {sources.data.map((source) =>
          editing === source.sourceId ? (
            <li key={source.sourceId}>
              <SourceForm source={source} onSaved={saved} onCancel={() => setEditing(undefined)} />
            </li>
          ) : (
            <li
              key={source.sourceId}
              className="flex flex-wrap items-center gap-3 rounded-lg bg-paper p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{source.title}</p>
                <p>{[source.author, source.year].filter(Boolean).join(', ')}</p>
                <p className="text-sm break-all">{source.pageOrUrl}</p>
                <p className="text-sm">Đang dùng ở {source.usageCount} nội dung</p>
              </div>
              <Button
                variant="outline"
                size="small"
                aria-label={`Sửa ${source.title}`}
                onClick={() => setEditing(source.sourceId)}
              >
                Sửa
              </Button>
              <Button
                variant="outline"
                size="small"
                disabled={busy}
                aria-label={`Xóa ${source.title}`}
                onClick={() => void remove(source)}
              >
                Xóa
              </Button>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

function SourceForm(props: { source?: AdminSource; onSaved: () => void; onCancel: () => void }) {
  const { source } = props;
  const [form, setForm] = useState({
    title: source?.title ?? '',
    author: source?.author ?? '',
    year: source?.year ?? '',
    pageOrUrl: source?.pageOrUrl ?? '',
  });
  const { submit, busy, fields, error } = useSubmit(sourceSchema, async (data) => {
    if (source) await api.put(`/admin/sources/${source.sourceId}`, data);
    else await api.post('/admin/sources', data);
    props.onSaved();
  });
  const input = (key: keyof typeof form) => (
    <Input value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );
  return (
    <Form className="grid gap-4 rounded-lg bg-paper p-5" onSubmit={() => void submit(form)}>
      <Field label="Tên tài liệu" error={fields.title}>
        {input('title')}
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Tác giả" error={fields.author}>
          {input('author')}
        </Field>
        <Field label="Năm" error={fields.year}>
          {input('year')}
        </Field>
      </div>
      <Field label="Trang hoặc đường dẫn" error={fields.pageOrUrl}>
        {input('pageOrUrl')}
      </Field>
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
      <div className="flex gap-3">
        <Button type="submit" disabled={busy}>
          Lưu nguồn
        </Button>
        <Button variant="outline" onClick={props.onCancel}>
          Hủy
        </Button>
      </div>
    </Form>
  );
}
