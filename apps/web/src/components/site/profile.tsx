'use client';

import {
  accountDeleteSchema,
  GAME_CONFIG,
  passwordChangeSchema,
  profileSchema,
  type SessionUser,
} from '@su-viet/shared';
import { useState } from 'react';
import { Form, useSubmit } from './form';
import { leaveTo, RequireUser, useSession } from './session';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';

export const Profile = () => (
  <RequireUser>
    <main className="mx-auto grid max-w-2xl gap-10 px-4 py-12">
      <h1 className="text-3xl font-bold">Hồ sơ</h1>
      <NameForm />
      <PasswordForm />
      <DeleteAccount />
    </main>
  </RequireUser>
);

function NameForm() {
  const { user, setUser } = useSession();
  const [displayName, setDisplayName] = useState(user!.displayName);
  const [saved, setSaved] = useState(false);
  const { submit, busy, fields, error } = useSubmit(profileSchema, async (data) => {
    setUser(await api.patch<SessionUser>('/me', data));
    setSaved(true);
  });
  return (
    <section className="grid gap-4">
      <h2 className="text-xl font-bold">Thông tin của bạn</h2>
      <p>
        Email đăng nhập: <strong className="break-all">{user!.email}</strong>
      </p>
      <Form
        onSubmit={() => {
          setSaved(false);
          void submit({ displayName });
        }}
      >
        {saved && <Notice kind="success">Đã đổi tên hiển thị.</Notice>}
        {error && !fields.displayName && <Notice kind="error">{error.message}</Notice>}
        <Field label="Tên hiển thị" error={fields.displayName}>
          <Input
            autoComplete="name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </Field>
        <Button type="submit" className="justify-self-start" disabled={busy}>
          Lưu tên
        </Button>
      </Form>
    </section>
  );
}

function PasswordForm() {
  const empty = { currentPassword: '', password: '' };
  const [form, setForm] = useState(empty);
  const [saved, setSaved] = useState(false);
  const { submit, busy, fields, error } = useSubmit(passwordChangeSchema, async (data) => {
    await api.post('/me/password', data);
    setForm(empty);
    setSaved(true);
  });
  return (
    <section className="grid gap-4">
      <h2 className="text-xl font-bold">Đổi mật khẩu</h2>
      <Form
        onSubmit={() => {
          setSaved(false);
          void submit(form);
        }}
      >
        {saved && (
          <Notice kind="success">Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.</Notice>
        )}
        {error && !Object.keys(fields).length && <Notice kind="error">{error.message}</Notice>}
        <Field label="Mật khẩu hiện tại" error={fields.currentPassword}>
          <Input
            type="password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
          />
        </Field>
        <Field
          label="Mật khẩu mới"
          error={fields.password}
          hint={`Ít nhất ${GAME_CONFIG.passwordMinLength} ký tự.`}
        >
          <Input
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </Field>
        <Button type="submit" className="justify-self-start" disabled={busy}>
          Đổi mật khẩu
        </Button>
      </Form>
    </section>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const { submit, busy, fields, error } = useSubmit(accountDeleteSchema, async (data) => {
    await api.delete('/me', data);
    leaveTo('/dang-nhap?da-xoa');
  });
  const close = () => {
    setPassword('');
    setOpen(false);
  };
  return (
    <section className="grid gap-4 border-t border-line pt-6">
      <h2 className="text-xl font-bold">Xóa tài khoản</h2>
      <p>Xóa thông tin cá nhân và toàn bộ tiến trình chơi của bạn.</p>
      <Button variant="danger" className="justify-self-start" onClick={() => setOpen(true)}>
        Xóa tài khoản
      </Button>
      <Dialog
        open={open}
        title="Xóa tài khoản vĩnh viễn?"
        description="Tên, email và tiến trình của bạn sẽ mất và không khôi phục được. Các lựa chọn đã chơi chỉ còn lại dạng số liệu ẩn danh."
        onClose={close}
      >
        <Form onSubmit={() => void submit({ password })}>
          {error && !fields.password && <Notice kind="error">{error.message}</Notice>}
          <Field label="Nhập mật khẩu để xác nhận" error={fields.password}>
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <DialogActions>
            <Button variant="outline" onClick={close}>
              Giữ tài khoản
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              Xóa vĩnh viễn
            </Button>
          </DialogActions>
        </Form>
      </Dialog>
    </section>
  );
}
