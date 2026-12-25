import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChapterEditor } from '@/components/admin/chapter-editor';

export const metadata: Metadata = { title: 'Soạn chương' };

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  return <ChapterEditor chapterId={Number(id)} />;
}
