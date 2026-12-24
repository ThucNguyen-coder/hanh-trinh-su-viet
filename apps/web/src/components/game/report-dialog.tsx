'use client';

import { FEEDBACK_TYPES, feedbackFormSchema, type FeedbackType } from '@su-viet/shared';
import { useState } from 'react';
import type { Report } from './backend';
import { Form, useSubmit } from '@/components/site/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { FEEDBACK_LABEL } from '@/lib/labels';

/** The place is added by the game; the player only says what is wrong (US-46). */
export function ReportDialog(props: {
  open: boolean;
  onSend: (report: Report) => Promise<void>;
  onClose: () => void;
}) {
  const [type, setType] = useState<FeedbackType>('history');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const { submit, busy, fields, error } = useSubmit(feedbackFormSchema, async (data) => {
    await props.onSend(data);
    setMessage('');
    setSent(true);
  });
  const close = () => {
    setSent(false);
    props.onClose();
  };
  return (
    <Dialog open={props.open} title="Báo lỗi" onClose={close}>
      {sent ? (
        <>
          <Notice kind="success">Đã gửi phản hồi. Cảm ơn bạn đã giúp nhóm sửa game.</Notice>
          <DialogActions>
            <Button onClick={close}>Chơi tiếp</Button>
          </DialogActions>
        </>
      ) : (
        <Form onSubmit={() => void submit({ type, message })}>
          {error && !Object.keys(fields).length && <Notice kind="error">{error.message}</Notice>}
          <Field label="Loại lỗi" error={fields.type}>
            <Select value={type} onChange={(e) => setType(e.target.value as FeedbackType)}>
              {FEEDBACK_TYPES.map((value) => (
                <option key={value} value={value}>
                  {FEEDBACK_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Mô tả"
            error={fields.message}
            hint="Vị trí trong game được gửi kèm, bạn chỉ cần nói điều gì chưa đúng."
          >
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <DialogActions>
            <Button variant="outline" onClick={close}>
              Hủy
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang gửi…' : 'Gửi phản hồi'}
            </Button>
          </DialogActions>
        </Form>
      )}
    </Dialog>
  );
}
