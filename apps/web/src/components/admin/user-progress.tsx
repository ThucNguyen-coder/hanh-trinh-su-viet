'use client';

import type { UserProgressView } from '@su-viet/shared';
import Link from 'next/link';
import { formatDate, LoadFailed } from './shared';
import { RequireUser } from '@/components/site/session';
import { api } from '@/lib/api';
import { ROLE_LABEL } from '@/lib/labels';
import { useLoad } from '@/lib/use-load';

export const UserProgress = ({ userId }: { userId: number }) => (
  <RequireUser roles={['admin']}>
    <Details userId={userId} />
  </RequireUser>
);

/** For support: everything here can only be read (US-54). */
function Details({ userId }: { userId: number }) {
  const { data, error, reload } = useLoad(
    () => api.get<UserProgressView>(`/admin/users/${userId}/progress`),
    [userId],
  );
  const back = (
    <Link href="/quan-tri/nguoi-dung" className="justify-self-start underline">
      Về danh sách người dùng
    </Link>
  );
  if (error?.status === 404) {
    return (
      <>
        {back}
        <p>Không tìm thấy người dùng này.</p>
      </>
    );
  }
  if (error) return <LoadFailed error={error} onRetry={reload} />;
  if (!data) return <p>Đang tải tiến trình…</p>;
  const { user, chapters, recentChoices } = data;
  return (
    <>
      {back}
      <div>
        <h1 className="text-3xl font-bold">Tiến trình của {user.displayName}</h1>
        <p className="break-all">
          {user.email}, {ROLE_LABEL[user.role]}
          {user.isLocked && ', đã khóa'}
        </p>
      </div>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Các chương</h2>
        {chapters.length === 0 && <p>Người này chưa chơi chương nào.</p>}
        <ul className="grid gap-3">
          {chapters.map((chapter) => (
            <li key={chapter.chapterId} className="rounded-lg bg-paper p-4">
              <h3 className="font-semibold">{chapter.title}</h3>
              <p>
                {chapter.status === 'completed' ? 'Đã hoàn thành' : 'Đang chơi'}, lượt chơi thứ{' '}
                {chapter.runNo}, cập nhật {formatDate(chapter.updatedAt)}.
              </p>
              <p>
                Điểm lưu:{' '}
                {chapter.sceneTitle === null
                  ? 'cảnh đã lưu không còn'
                  : `${chapter.atChoicePoint ? 'điểm chọn' : 'đầu cảnh'} “${chapter.sceneTitle}”`}
                .
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold">Lựa chọn gần đây</h2>
        {recentChoices.length === 0 ? (
          <p>Chưa có lựa chọn nào.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-paper">
            <table className="w-full min-w-2xl text-left">
              <thead>
                <tr className="border-b-2 border-line [&>th]:px-4 [&>th]:py-3">
                  <th scope="col">Lúc</th>
                  <th scope="col">Câu hỏi</th>
                  <th scope="col">Đã chọn</th>
                  <th scope="col">Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {recentChoices.map((choice, index) => (
                  <tr
                    key={index}
                    className="border-b border-line last:border-0 [&>td]:px-4 [&>td]:py-3"
                  >
                    <td className="whitespace-nowrap">{formatDate(choice.createdAt)}</td>
                    <td>{choice.question ?? 'Điểm chọn đã xóa'}</td>
                    <td>{choice.option ?? 'Phương án đã xóa'}</td>
                    <td>{choice.isCorrect ? 'Đúng' : 'Sai'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
