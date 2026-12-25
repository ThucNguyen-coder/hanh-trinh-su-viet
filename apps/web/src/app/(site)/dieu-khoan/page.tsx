import { GAME_CONFIG } from '@su-viet/shared';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Điều khoản và quyền riêng tư' };

const DATA = [
  ['Tên hiển thị', 'Để gọi bạn trong game và trên trang hồ sơ.'],
  ['Email', 'Để đăng nhập, xác thực tài khoản và gửi liên kết đặt lại mật khẩu.'],
  ['Mật khẩu', 'Để đăng nhập. Máy chủ chỉ giữ bản mã hóa một chiều, không ai đọc lại được.'],
  [
    'Tiến trình và các lựa chọn',
    'Để bạn chơi tiếp, xem lại kết cục, và để nhóm cải thiện nội dung.',
  ],
  ['Phản hồi bạn gửi', 'Để sửa nội dung sai và lỗi của game.'],
] as const;

export default function Page() {
  return (
    <main className="mx-auto grid max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-3xl font-bold">Điều khoản và quyền riêng tư</h1>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Chúng tôi lưu gì và để làm gì</h2>
        <dl className="grid gap-3">
          {DATA.map(([what, why]) => (
            <div key={what} className="rounded-lg bg-paper p-4">
              <dt className="font-semibold">{what}</dt>
              <dd>{why}</dd>
            </div>
          ))}
        </dl>
        <p>
          Dữ liệu chỉ dùng cho đồ án này, không bán và không chia sẻ cho bên thứ ba. Trang không có
          quảng cáo hay công cụ theo dõi.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Lưu trên máy của bạn</h2>
        <p>
          Một cookie giữ phiên đăng nhập, hết hạn sau {GAME_CONFIG.sessionHours} giờ. Trình duyệt
          còn nhớ cài đặt âm thanh, đồ họa và những lời thoại bạn đã xem.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Quyền của bạn</h2>
        <p>
          Bạn sửa được tên, đổi mật khẩu hoặc xóa tài khoản trong{' '}
          <Link href="/ho-so" className="font-semibold underline">
            Hồ sơ
          </Link>
          . Khi xóa, thông tin cá nhân và tiến trình mất hẳn. Các lựa chọn đã chơi và phản hồi đã
          gửi được giữ lại nhưng không còn gắn với bạn.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Khi sử dụng</h2>
        <p>
          Dùng email của chính bạn và giữ mật khẩu cho riêng mình. Quản trị viên có thể khóa tài
          khoản phá hoại trang. Đây là sản phẩm học tập nên có thể tạm dừng hoặc thay đổi mà không
          báo trước.
        </p>
      </section>
    </main>
  );
}
