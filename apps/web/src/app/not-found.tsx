import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@/components/site/header';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Không tìm thấy trang' };

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-2xl gap-5 px-4 py-16">
        <h1 className="text-3xl font-bold">Không tìm thấy trang này</h1>
        <p>Đường dẫn có thể đã gõ sai hoặc trang đã bị xóa.</p>
        <Button asChild className="justify-self-start">
          <Link href="/">Về trang chủ</Link>
        </Button>
      </main>
    </>
  );
}
