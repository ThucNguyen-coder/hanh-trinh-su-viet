import type { Metadata } from 'next';
import { EndingCollection } from '@/components/site/ending-collection';

export const metadata: Metadata = { title: 'Kết cục đã mở' };

export default function Page() {
  return <EndingCollection />;
}
