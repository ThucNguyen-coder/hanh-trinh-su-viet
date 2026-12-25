import type { Metadata } from 'next';
import { UserManager } from '@/components/admin/user-manager';

export const metadata: Metadata = { title: 'Người dùng' };

export default function Page() {
  return <UserManager />;
}
