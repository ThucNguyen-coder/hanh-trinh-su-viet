import type { Metadata } from 'next';
import { Stats } from '@/components/admin/stats';

export const metadata: Metadata = { title: 'Thống kê' };

export default function Page() {
  return <Stats />;
}
