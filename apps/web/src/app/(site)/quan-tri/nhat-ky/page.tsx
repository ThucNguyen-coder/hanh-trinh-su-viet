import type { Metadata } from 'next';
import { ErrorLogs } from '@/components/admin/error-logs';

export const metadata: Metadata = { title: 'Nhật ký lỗi' };

export default function Page() {
  return <ErrorLogs />;
}
