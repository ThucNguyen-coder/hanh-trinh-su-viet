'use client';

import { emailOnlySchema } from '@su-viet/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Form, useSubmit } from './form';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, toApiError } from '@/lib/api';

/**
 * Verification needs a click: mail programs open links in advance to scan them,
 * which would use up a one-time link before the person sees it.
 */
export function VerifyEmail({ token }: { token: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'invalid'>(
    token ? 'idle' : 'invalid',
  );
  const [error, setError] = useState<string>();

  const verify = async () => {
    setState('busy');
    setError(undefined);
    try {
      await api.post('/auth/verify-email', { token });
      setState('done');
    } catch (reason) {
      const failure = toApiError(reason);
      setState(failure.status === 400 ? 'invalid' : 'idle');
      if (failure.status !== 400) setError(failure.message);
    }
  };

  if (state === 'done') {
    return (
      <div className="grid gap-4">
        <Notice kind="success">Email đã được xác thực. Bạn đăng nhập được rồi.</Notice>
        <Button asChild className="justify-self-start">
          <Link href="/dang-nhap">Đăng nhập</Link>
        </Button>
      </div>
    );
  }
  if (state === 'invalid') {
    return (
      <div className="grid gap-4">
        <Notice kind="error">Liên kết không hợp lệ, đã hết hạn hoặc đã được dùng.</Notice>
        <ResendForm />
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {error && <Notice kind="error">{error}</Notice>}
      <p>Bấm nút dưới đây để xác nhận email này là của bạn.</p>
      <Button
        className="justify-self-start"
        disabled={state === 'busy'}
        onClick={() => void verify()}
      >
        Xác thực email
      </Button>
    </div>
  );
}

function ResendForm() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { submit, busy, fields, error } = useSubmit(emailOnlySchema, async (data) => {
    await api.post('/auth/resend-verification', data);
    setSent(true);
  });
  if (sent) {
    return <Notice kind="success">Nếu email này cần xác thực, liên kết mới đã được gửi.</Notice>;
  }
  return (
    <Form onSubmit={() => void submit({ email })}>
      {error && <Notice kind="error">{error.message}</Notice>}
      <Field label="Email đã đăng ký" error={fields.email}>
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={busy} className="justify-self-start">
        Gửi lại email xác thực
      </Button>
    </Form>
  );
}
