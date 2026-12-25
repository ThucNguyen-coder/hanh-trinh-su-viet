import type { Metadata } from 'next';
import { FeedbackList } from '@/components/admin/feedback-list';

export const metadata: Metadata = { title: 'Phản hồi' };

export default function Page() {
  return <FeedbackList />;
}
