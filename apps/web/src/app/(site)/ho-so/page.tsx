import type { Metadata } from 'next';
import { Profile } from '@/components/site/profile';

export const metadata: Metadata = { title: 'Hồ sơ' };

export default function Page() {
  return <Profile />;
}
