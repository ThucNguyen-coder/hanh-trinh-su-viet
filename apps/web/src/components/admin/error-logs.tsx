'use client';

import type { ErrorLogEntry } from '@su-viet/shared';
import { formatDate, LoadFailed } from './shared';
import { RequireUser } from '@/components/site/session';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

export const ErrorLogs = () => (
  <RequireUser roles={['admin']}>
    <Entries />
  </RequireUser>
);

function Entries() {
  const { data, error, reload } = useLoad(() => api.get<ErrorLogEntry[]>('/admin/logs'), []);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Nhật ký lỗi</h1>
        <Button variant="outline" onClick={reload}>
          Tải lại
        </Button>
      </div>
      <p>200 lỗi mới nhất của máy chủ và trình duyệt. Mật khẩu không bao giờ được ghi vào đây.</p>
      {error && <LoadFailed error={error} onRetry={reload} />}
      {data?.length === 0 && <p>Chưa có lỗi nào được ghi.</p>}
      <ul className="grid gap-3">
        {data?.map((entry, index) => (
          <li key={index} className="grid gap-1 rounded-lg bg-paper p-4">
            <p className="text-sm">
              {formatDate(entry.time)}, {entry.source === 'web' ? 'trình duyệt' : 'máy chủ'}
              {entry.path && `, ${entry.method ?? ''} ${entry.path}`}
            </p>
            <p className="font-semibold break-words">{entry.message}</p>
            {entry.stack && (
              <details>
                <summary>Chi tiết kỹ thuật</summary>
                <pre className="mt-2 overflow-x-auto text-sm">{entry.stack}</pre>
              </details>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
