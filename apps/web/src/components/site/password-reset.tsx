'use client';

import { emailOnlySchema, resetPasswordSchema } from '@su-viet/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Form, useSubmit } from './form';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, toApiError } from '@/lib/api';

/** The answer is the same whether or not the email has an account (US-04 AC3). */
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { submit, busy, fields, error } = useSubmit(emailOnlySchema, async (data) => {
    await api.post('/auth/forgot-password', data);
    setSent(true);
  });
  if (sent) {
    return (
      <Notice kind="success">
        Nếu email này có tài khoản, liên kết đặt lại mật khẩu đã được gửi. Kiểm tra cả hộp thư rác.
      </Notice>
    );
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
      <Button type="submit" disabled={busy}>
        {busy ? 'Đang gửi…' : 'Gửi liên kết đặt lại mật khẩu'}
      </Button>
    </Form>
  );
}

export function ResetPassword({ token }: { token: string }) {
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'done'>(
    token ? 'checking' : 'invalid',
  );
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const { submit, busy, fields, error } = useSubmit(resetPasswordSchema, async (data) => {
    await api.post('/auth/reset-password', data);
    setState('done');
  });

  useEffect(() => {
    if (!token) return;
    // When the server cannot answer now, the form stays usable and reports its own error.
    api.post('/auth/check-reset-token', { token }).then(
      () => setState('ready'),
      (reason: unknown) => setState(toApiError(reason).status === 400 ? 'invalid' : 'ready'),
    );
  }, [token]);

  if (state === 'checking') return <p>Đang kiểm tra liên kết…</p>;
  if (state === 'invalid' || error?.code === 'TOKEN_INVALID') {
    return (
      <div className="grid gap-4">
        <Notice kind="error">Liên kết không còn hiệu lực: đã hết hạn hoặc đã được dùng.</Notice>
        <Button asChild className="justify-self-start">
          <Link href="/quen-mat-khau">Yêu cầu liên kết mới</Link>
        </Button>
      </div>
    );
  }
  if (state === 'done') {
    return (
      <div className="grid gap-4">
        <Notice kind="success">Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.</Notice>
        <Button asChild className="justify-self-start">
          <Link href="/dang-nhap">Đăng nhập</Link>
        </Button>
      </div>
    );
  }
  return (
    <Form
      onSubmit={() => {
        const different = password !== repeated;
        setMismatch(different);
        if (!different) void submit({ token, password });
      }}
    >
      {error && !fields.password && <Notice kind="error">{error.message}</Notice>}
      <Field label="Mật khẩu mới" error={fields.password}>
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field
        label="Nhập lại mật khẩu mới"
        error={mismatch ? 'Hai lần nhập chưa giống nhau' : undefined}
      >
        <Input
          type="password"
          autoComplete="new-password"
          value={repeated}
          onChange={(e) => setRepeated(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={busy}>
        {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
      </Button>
    </Form>
  );
}
