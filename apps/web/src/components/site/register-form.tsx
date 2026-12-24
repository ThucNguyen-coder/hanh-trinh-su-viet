'use client';

import { GAME_CONFIG, registerFormSchema } from '@su-viet/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Form, useSubmit } from './form';
import { ResendButton } from './resend-button';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';

export function RegisterForm() {
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    password: '',
    passwordConfirm: '',
    consent: false,
  });
  const [sent, setSent] = useState<{ emailSent: boolean }>();
  const { submit, busy, fields, error } = useSubmit(
    registerFormSchema,
    async ({ passwordConfirm: _, ...data }) =>
      setSent(await api.post<{ emailSent: boolean }>('/auth/register', data)),
  );
  const text = (key: 'displayName' | 'email' | 'password' | 'passwordConfirm') => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });

  if (sent) {
    return (
      <div className="grid gap-4">
        <Notice kind={sent.emailSent ? 'success' : 'error'}>
          {sent.emailSent ? (
            <>
              Đã tạo tài khoản. Mở email <strong>{form.email}</strong> và bấm liên kết xác thực để
              đăng nhập được.
            </>
          ) : (
            'Đã tạo tài khoản nhưng chưa gửi được email xác thực. Bấm nút dưới để gửi lại.'
          )}
        </Notice>
        <ResendButton email={form.email} />
      </div>
    );
  }
  return (
    <Form onSubmit={() => void submit(form)}>
      {error && !Object.keys(fields).length && <Notice kind="error">{error.message}</Notice>}
      <Field label="Tên hiển thị" error={fields.displayName}>
        <Input autoComplete="nickname" {...text('displayName')} />
      </Field>
      <Field label="Email" error={fields.email}>
        <Input type="email" autoComplete="email" {...text('email')} />
      </Field>
      <Field
        label="Mật khẩu"
        error={fields.password}
        hint={`Ít nhất ${GAME_CONFIG.passwordMinLength} ký tự`}
      >
        <Input type="password" autoComplete="new-password" {...text('password')} />
      </Field>
      <Field label="Nhập lại mật khẩu" error={fields.passwordConfirm}>
        <Input type="password" autoComplete="new-password" {...text('passwordConfirm')} />
      </Field>
      <div className="grid gap-1">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-river"
            checked={form.consent}
            aria-invalid={fields.consent ? true : undefined}
            aria-describedby={fields.consent ? 'consent-error' : undefined}
            onChange={(e) => setForm({ ...form, consent: e.target.checked })}
          />
          <span>
            Tôi đồng ý với{' '}
            <Link href="/dieu-khoan" target="_blank" className="font-semibold underline">
              điều khoản và chính sách quyền riêng tư
            </Link>
          </span>
        </label>
        {fields.consent && (
          <p id="consent-error" className="text-sm font-medium text-danger">
            {fields.consent}
          </p>
        )}
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? 'Đang đăng ký…' : 'Đăng ký'}
      </Button>
      <p>
        Đã có tài khoản?{' '}
        <Link href="/dang-nhap" className="font-semibold underline">
          Đăng nhập
        </Link>
      </p>
    </Form>
  );
}
