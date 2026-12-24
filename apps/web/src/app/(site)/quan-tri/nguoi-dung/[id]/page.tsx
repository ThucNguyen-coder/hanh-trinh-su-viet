import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UserProgress } from '@/components/admin/user-progress';

export const metadata: Metadata = { title: 'Tiến trình người chơi' };

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  return <UserProgress userId={Number(id)} />;
}
