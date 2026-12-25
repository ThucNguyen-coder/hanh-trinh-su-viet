import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/admin-nav';
import { RequireUser } from '@/components/site/session';

export const metadata: Metadata = { title: 'Quản trị' };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequireUser roles={['editor', 'admin']}>
      <AdminNav />
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8">{children}</main>
    </RequireUser>
  );
}
