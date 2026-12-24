import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PreviewPage } from '@/components/admin/preview';

export const metadata: Metadata = { title: 'Xem trước' };

export default async function Page(props: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await props.params;
  if (!/^[1-9]\d{0,8}$/.test(chapterId)) notFound();
  return <PreviewPage chapterId={Number(chapterId)} />;
}
