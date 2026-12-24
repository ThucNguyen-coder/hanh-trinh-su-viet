import type { Metadata } from 'next';
import { PublicSources } from '@/components/site/public-sources';

export const metadata: Metadata = { title: 'Giới thiệu' };

const MEMBERS = [
  { name: 'Nguyễn Diệu Hữu', work: 'Lối chơi và cảnh 3D' },
  { name: 'Nguyễn Huỳnh Duy Thức', work: 'Máy chủ và cơ sở dữ liệu' },
  { name: 'Trần Lê Thiện Trung', work: 'Giao diện, nội dung và nguồn sử' },
];

export default function Page() {
  return (
    <main className="mx-auto grid max-w-3xl gap-10 px-4 py-12">
      <h1 className="text-3xl font-bold">Giới thiệu Sử Việt Hành</h1>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Mục tiêu</h2>
        <p>
          Giúp học sinh hiểu vì sao người xưa quyết định như vậy, bằng cách tự đứng vào tình huống
          và tự chọn. Chọn sai không phải là thua: mỗi kết cục đều giải thích điều đã thật sự xảy ra
          và dẫn nguồn để bạn kiểm tra lại.
        </p>
        <p>
          Hệ quả của lựa chọn sai là giả định của trò chơi. Phần “Lịch sử đã diễn ra thế nào” dựa
          trên các nguồn ở cuối trang này.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Nhóm thực hiện</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          {MEMBERS.map((member) => (
            <div key={member.name} className="rounded-lg bg-paper p-4">
              <dt className="font-semibold">{member.name}</dt>
              <dd>{member.work}</dd>
            </div>
          ))}
        </dl>
        <p>Đồ án môn Lập trình ứng dụng web, Trường Đại học Lạc Hồng.</p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Chơi trên thiết bị nào</h2>
        <p>
          Máy tính có chuột và bàn phím, dùng Chrome hoặc Edge bản mới, bật tăng tốc phần cứng
          (WebGL). Game chưa hỗ trợ điện thoại.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Hình ảnh và âm thanh</h2>
        <p>
          Nhân vật, thuyền, nhà cửa được nhóm dựng bằng Blender. Thân người lấy từ MakeHuman, một
          phần ảnh bề mặt và bầu trời lấy từ Poly Haven, đều theo giấy phép CC0. Tiếng gió, nước,
          trống và nhạc do trình duyệt tự tạo ra khi chơi, không dùng bản ghi âm nào.
        </p>
        <p>
          Trang phục, giáp trụ, thuyền bè và kiến trúc chỉ để minh họa. Tư liệu về thế kỷ 10 còn lại
          rất ít, nên đây không phải là hình phục dựng.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Nguồn tư liệu của các chương</h2>
        <PublicSources />
      </section>
    </main>
  );
}
