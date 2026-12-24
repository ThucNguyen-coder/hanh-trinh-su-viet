import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlayPage } from '@/components/game/play-page';

export const metadata: Metadata = { title: 'Chơi' };

export default async function Page(props: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await props.params;
  if (!/^[1-9]\d{0,8}$/.test(chapterId)) notFound();
  return <PlayPage chapterId={Number(chapterId)} />;
}
