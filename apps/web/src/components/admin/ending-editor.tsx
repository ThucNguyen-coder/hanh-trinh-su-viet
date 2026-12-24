'use client';

import { endingSchema, type AdminEnding } from '@su-viet/shared';
import type { EditorContext } from './chapter-editor';
import { DeleteButton, ErrorNotice, EvidenceFields, SaveBar, useDraft } from './shared';
import { Form, useSubmit } from '@/components/site/form';
import { Field, Input, Textarea } from '@/components/ui/field';
import { api } from '@/lib/api';

const EMPTY = { title: '', consequence: '', explanation: '', sourceIds: [], needsCheck: false };

/** Edits an ending, or creates one when `ending` is absent. */
export function EndingEditor(props: EditorContext & { ending?: AdminEnding }) {
  const { chapter, sources, ending, reload } = props;
  const draft = useDraft<Omit<AdminEnding, 'endingId'>>(ending ?? EMPTY);
  const { submit, busy, fields, error } = useSubmit(endingSchema, async (data) => {
    if (ending) await api.put(`/admin/endings/${ending.endingId}`, data);
    else await api.post(`/admin/chapters/${chapter.chapterId}/endings`, data);
    await reload();
    draft.reset();
  });
  const form = draft.value;
  return (
    <Form onSubmit={() => void submit(form)}>
      <Field label="Tiêu đề kết cục" error={fields.title}>
        <Input value={form.title} onChange={(e) => draft.set({ title: e.target.value })} />
      </Field>
      <Field label="Hệ quả của lựa chọn" error={fields.consequence}>
        <Textarea
          value={form.consequence}
          onChange={(e) => draft.set({ consequence: e.target.value })}
        />
      </Field>
      <Field label="Giải thích lịch sử" error={fields.explanation}>
        <Textarea
          rows={5}
          value={form.explanation}
          onChange={(e) => draft.set({ explanation: e.target.value })}
        />
      </Field>
      <EvidenceFields value={form} sources={sources} onChange={draft.set} />
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
      <SaveBar dirty={draft.dirty} busy={busy} label={ending ? 'Lưu kết cục' : 'Thêm kết cục'}>
        {ending && (
          <DeleteButton
            label="Xóa kết cục"
            question={`Kết cục “${ending.title}” sẽ mất.`}
            onDelete={async () => {
              await api.delete(`/admin/endings/${ending.endingId}`);
              await reload();
            }}
          />
        )}
      </SaveBar>
    </Form>
  );
}
