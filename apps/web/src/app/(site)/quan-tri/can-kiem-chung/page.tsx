import type { Metadata } from 'next';
import { NeedsCheckList } from '@/components/admin/needs-check-list';

export const metadata: Metadata = { title: 'Cần kiểm chứng' };

export default function Page() {
  return <NeedsCheckList />;
}
