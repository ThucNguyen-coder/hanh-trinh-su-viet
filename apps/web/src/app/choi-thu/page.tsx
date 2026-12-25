import type { Metadata } from 'next';
import { TrialPage } from '@/components/game/trial-page';

export const metadata: Metadata = { title: 'Chơi thử' };

export default function Page() {
  return <TrialPage />;
}
