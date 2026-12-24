'use client';

import { loginSchema, type SessionUser } from '@su-viet/shared';
import { useState } from 'react';
import { Form, useSubmit } from './form';
import { ResendButton } from './resend-button';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';

/** Used by the login page and by the "session expired" box inside the game. */
export function LoginForm(props: { onLoggedIn: (user: SessionUser) => void; email?: string }) {
  const [email, setEmail] = useState(props.email ?? '');
  const [password, setPassword] = useState('');
  const { submit, busy, fields, error } = useSubmit(loginSchema, async (data) =>
    props.onLoggedIn(await api.post<SessionUser>('/auth/login', data)),
  );
  return (
    <Form onSubmit={() => void submit({ email, password })}>
      {error && <Notice kind="error">{error.message}</Notice>}
      {error?.code === 'EMAIL_NOT_VERIFIED' && <ResendButton email={email} />}
      <Field label="Email" error={fields.email}>
        <Input
          type="email"
          autoComplete="email"
          value={email}
          readOnly={props.email !== undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label="Mật khẩu" error={fields.password}>
        <Input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={busy}>
        {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
      </Button>
    </Form>
  );
}
