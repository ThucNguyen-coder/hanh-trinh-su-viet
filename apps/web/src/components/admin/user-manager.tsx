'use client';

import { ROLES, type AdminUser, type Role } from '@su-viet/shared';
import { useState } from 'react';
import { ErrorNotice, formatDate, LoadFailed, useAction } from './shared';
import { Form } from '@/components/site/form';
import { RequireUser, useSession } from '@/components/site/session';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

const ROLE_LABEL: Record<Role, string> = {
  player: 'Người chơi',
  editor: 'Biên tập viên',
  admin: 'Quản trị viên',
};
interface Page {
  users: AdminUser[];
  total: number;
  pageSize: number;
}
interface Change {
  user: AdminUser;
  body: { isLocked: boolean } | { role: Role };
  question: string;
}

export const UserManager = () => (
  <RequireUser roles={['admin']}>
    <Users />
  </RequireUser>
);

function Users() {
  const session = useSession();
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState({ search: '', page: 1 });
  const [change, setChange] = useState<Change>();
  const { run, busy, error } = useAction();
  const list = useLoad(
    () =>
      api.get<Page>(
        `/admin/users?search=${encodeURIComponent(query.search)}&page=${String(query.page)}`,
      ),
    [query],
  );
  const apply = async () => {
    if (!change) return;
    setChange(undefined);
    await run(() => api.patch(`/admin/users/${change.user.userId}`, change.body));
    list.reload();
    if (change.user.userId === session.user?.userId) await session.refresh();
  };

  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / (list.data?.pageSize ?? 1)));
  return (
    <>
      <h1 className="text-3xl font-bold">Người dùng</h1>
      <Form
        className="flex flex-wrap items-end gap-3"
        onSubmit={() => setQuery({ search: typed.trim(), page: 1 })}
      >
        <Field label="Tìm theo tên hoặc email" className="min-w-64 flex-1">
          <Input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </Field>
        <Button type="submit">Tìm</Button>
      </Form>
      <ErrorNotice error={error} />
      {list.error && <LoadFailed error={list.error} onRetry={list.reload} />}
      {list.data?.users.length === 0 && <p>Không có tài khoản nào khớp.</p>}
      {list.data && list.data.users.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-paper">
          <table className="w-full min-w-3xl text-left">
            <thead>
              <tr className="border-b-2 border-line [&>th]:px-4 [&>th]:py-3">
                <th scope="col">Người dùng</th>
                <th scope="col">Ngày tạo</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Vai trò</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.data.users.map((user) => (
                <tr
                  key={user.userId}
                  className="border-b border-line last:border-0 [&>td]:px-4 [&>td]:py-3"
                >
                  <td>
                    <p className="font-semibold">{user.displayName}</p>
                    <p className="text-sm break-all">{user.email}</p>
                  </td>
                  <td>{formatDate(user.createdAt)}</td>
                  <td>
                    {user.isLocked
                      ? 'Đã khóa'
                      : user.isEmailVerified
                        ? 'Đang hoạt động'
                        : 'Chưa xác thực email'}
                  </td>
                  <td>
                    <Select
                      aria-label={`Vai trò của ${user.email}`}
                      value={user.role}
                      disabled={busy}
                      onChange={(e) => {
                        const role = e.target.value as Role;
                        setChange({
                          user,
                          body: { role },
                          question: `Đổi vai trò của ${user.displayName} thành ${ROLE_LABEL[role]}?`,
                        });
                      }}
                    >
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABEL[role]}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td>
                    <Button
                      variant="outline"
                      size="small"
                      disabled={busy}
                      aria-label={`${user.isLocked ? 'Mở khóa' : 'Khóa'} ${user.email}`}
                      onClick={() =>
                        setChange({
                          user,
                          body: { isLocked: !user.isLocked },
                          question: user.isLocked
                            ? `Mở khóa tài khoản ${user.displayName}?`
                            : `Khóa tài khoản ${user.displayName}? Người này sẽ bị đăng xuất ngay.`,
                        })
                      }
                    >
                      {user.isLocked ? 'Mở khóa' : 'Khóa'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Trang" className="flex items-center gap-3">
          <Button
            variant="outline"
            size="small"
            disabled={query.page === 1}
            onClick={() => setQuery({ ...query, page: query.page - 1 })}
          >
            Trang trước
          </Button>
          Trang {query.page}/{pages}
          <Button
            variant="outline"
            size="small"
            disabled={query.page >= pages}
            onClick={() => setQuery({ ...query, page: query.page + 1 })}
          >
            Trang sau
          </Button>
        </nav>
      )}
      <Dialog
        open={change !== undefined}
        title="Xác nhận thay đổi"
        description={change?.question}
        onClose={() => setChange(undefined)}
      >
        <DialogActions>
          <Button variant="outline" onClick={() => setChange(undefined)}>
            Hủy
          </Button>
          <Button onClick={() => void apply()}>Xác nhận</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
