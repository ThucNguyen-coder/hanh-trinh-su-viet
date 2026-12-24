'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/report-error';

/** What people see when a page breaks: no technical details, those go to the log. */
export function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => reportError(`Trang bị lỗi: ${error.message}`), [error]);
  return (
    <main className="mx-auto grid max-w-2xl gap-5 px-4 py-16">
      <h1 className="text-3xl font-bold">Trang này đang gặp sự cố</h1>
      <p>Lỗi đã được ghi lại để nhóm kiểm tra. Bạn thử tải lại trang, hoặc quay về trang chủ.</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-md bg-river px-5 py-2.5 font-semibold text-white"
          onClick={() => window.location.reload()}
        >
          Tải lại trang
        </button>
        {/* A full load on purpose: the app on this page is broken. */}
        <button
          type="button"
          className="rounded-md border-2 border-river px-5 py-2.5 font-semibold"
          onClick={() => window.location.assign('/')}
        >
          Về trang chủ
        </button>
      </div>
    </main>
  );
}
