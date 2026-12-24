import type { Metadata } from 'next';
import { SourceManager } from '@/components/admin/source-manager';

export const metadata: Metadata = { title: 'Nguồn tư liệu' };

export default function Page() {
  return <SourceManager />;
}
