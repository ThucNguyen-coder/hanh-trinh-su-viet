import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-8">
      <span className="mr-auto">Sử Việt Hành, đồ án môn Lập trình ứng dụng web</span>
      <Link href="/gioi-thieu" className="underline">
        Giới thiệu và nguồn tư liệu
      </Link>
      <Link href="/dieu-khoan" className="underline">
        Điều khoản và quyền riêng tư
      </Link>
    </footer>
  );
}
