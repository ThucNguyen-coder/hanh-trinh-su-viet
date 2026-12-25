'use client';

import type { ChapterStats } from '@su-viet/shared';
import { LoadFailed } from './shared';
import { RequireUser } from '@/components/site/session';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

/** "chưa có dữ liệu" instead of dividing by zero (US-35 AC2). */
export const percent = (part: number, whole: number): string =>
  whole === 0
    ? 'chưa có dữ liệu'
    : `${((part / whole) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

export const Stats = () => (
  <RequireUser roles={['admin']}>
    <Chapters />
  </RequireUser>
);

function Chapters() {
  const { data, error, reload } = useLoad(() => api.get<ChapterStats[]>('/admin/stats'), []);
  return (
    <>
      <h1 className="text-3xl font-bold">Thống kê người chơi</h1>
      {error && <LoadFailed error={error} onRetry={reload} />}
      {!data && !error && <p>Đang tải thống kê…</p>}
      {data?.length === 0 && <p>Chưa có chương nào.</p>}
      {data?.map((chapter) => (
        <section key={chapter.chapterId} className="grid gap-4 rounded-lg bg-paper p-5">
          <h2 className="text-xl font-bold">{chapter.title}</h2>
          {chapter.players === 0 ? (
            <p>Chương này chưa có dữ liệu: chưa có ai chơi.</p>
          ) : (
            <p>
              Số người chơi: <strong>{chapter.players}</strong>. Tỉ lệ hoàn thành:{' '}
              <strong>{percent(chapter.completed, chapter.players)}</strong> ({chapter.completed}{' '}
              người).
            </p>
          )}
          {chapter.choicePoints.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-xl text-left">
                <thead>
                  <tr className="border-b-2 border-line [&>th]:py-2 [&>th]:pr-4">
                    <th scope="col">Cảnh</th>
                    <th scope="col">Câu hỏi</th>
                    <th scope="col" className="text-right">
                      Số lần chọn
                    </th>
                    <th scope="col" className="text-right">
                      Tỉ lệ chọn sai
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {chapter.choicePoints.map((point) => (
                    <tr
                      key={point.choicePointId}
                      className="border-b border-line last:border-0 [&>td]:py-2 [&>td]:pr-4"
                    >
                      <td>{point.sceneTitle}</td>
                      <td>{point.question}</td>
                      <td className="text-right tabular-nums">{point.answers}</td>
                      <td className="text-right tabular-nums">
                        {percent(point.wrong, point.answers)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
