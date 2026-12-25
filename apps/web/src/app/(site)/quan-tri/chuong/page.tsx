import type { Metadata } from 'next';
import { ChapterTable } from '@/components/admin/chapter-table';

export const metadata: Metadata = { title: 'Quản trị chương' };

export default function Page() {
  return <ChapterTable />;
}
