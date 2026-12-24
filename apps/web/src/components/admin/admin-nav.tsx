'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from '@/components/site/session';
import { cn } from '@/lib/utils';

const PAGES = [
  { href: '/quan-tri/chuong', label: 'Chương' },
  { href: '/quan-tri/nguon', label: 'Nguồn tư liệu' },
  { href: '/quan-tri/can-kiem-chung', label: 'Cần kiểm chứng' },
  { href: '/quan-tri/tai-nguyen', label: 'Tài nguyên 3D' },
  { href: '/quan-tri/phan-hoi', label: 'Phản hồi' },
  { href: '/quan-tri/thong-ke', label: 'Thống kê', adminOnly: true },
  { href: '/quan-tri/nguoi-dung', label: 'Người dùng', adminOnly: true },
  { href: '/quan-tri/nhat-ky', label: 'Nhật ký lỗi', adminOnly: true },
];

export function AdminNav() {
  const { user } = useSession();
  const pathname = usePathname();
  return (
    <nav aria-label="Quản trị" className="border-b border-line bg-paper">
      <ul className="mx-auto flex max-w-6xl flex-wrap px-4">
        {PAGES.filter((page) => !page.adminOnly || user?.role === 'admin').map((page) => {
          const active = pathname.startsWith(page.href);
          return (
            <li key={page.href}>
              <Link
                href={page.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'block border-b-4 border-transparent px-4 py-3 font-medium hover:border-line',
                  active && 'border-marigold font-bold hover:border-marigold',
                )}
              >
                {page.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
