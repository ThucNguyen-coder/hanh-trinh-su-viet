'use client';

import type { EndingCollection as Chapter, EndingView } from '@su-viet/shared';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { RequireUser } from './session';
import { Paragraphs, SourceList } from '@/components/game/sources';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { api, toApiError } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

export const EndingCollection = () => (
  <RequireUser>
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-12">
      <h1 className="text-3xl font-bold">Kết cục đã mở</h1>
      <Chapters />
    </main>
  </RequireUser>
);

function Chapters() {
  const { data, error, reload } = useLoad(() => api.get<Chapter[]>('/me/endings'), []);
  const [ending, setEnding] = useState<EndingView>();
  const [failure, setFailure] = useState<string>();
  const open = async (id: number) => {
    setFailure(undefined);
    try {
      setEnding(await api.get<EndingView>(`/me/endings/${id}`));
    } catch (reason) {
      setFailure(toApiError(reason).message);
    }
  };

  if (error) {
    return (
      <Notice
        kind="error"
        action={
          <Button size="small" onClick={reload}>
            Thử lại
          </Button>
        }
      >
        {error.message}
      </Notice>
    );
  }
  if (!data) return <p>Đang tải các kết cục…</p>;
  if (!data.length) return <p>Chưa có chương nào mở nên chưa có kết cục để xem.</p>;
  return (
    <>
      {failure && <Notice kind="error">{failure}</Notice>}
      {data.map((chapter) => (
        <section key={chapter.chapterId} className="grid gap-4">
          <h2 className="text-xl font-bold">{chapter.title}</h2>
          <p>
            Đã mở {chapter.endings.filter(Boolean).length}/{chapter.endings.length} kết cục.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {chapter.endings.map((item, index) =>
              item ? (
                <li key={index}>
                  <button
                    type="button"
                    className="h-full min-h-20 w-full rounded-lg border-l-4 border-marigold bg-paper p-4 text-left font-semibold hover:bg-white"
                    onClick={() => void open(item.endingId)}
                  >
                    {item.title}
                  </button>
                </li>
              ) : (
                <li
                  key={index}
                  className="flex min-h-20 items-center gap-3 rounded-lg border-2 border-dashed border-silt p-4"
                >
                  <Lock aria-hidden className="size-5 shrink-0" />
                  Kết cục chưa mở
                </li>
              ),
            )}
          </ul>
        </section>
      ))}
      <Dialog
        open={ending !== undefined}
        title={ending?.title ?? ''}
        className="w-[min(92vw,44rem)]"
        onClose={() => setEnding(undefined)}
      >
        {ending && (
          <>
            <h3 className="font-bold">Hệ quả lựa chọn của bạn</h3>
            <Paragraphs text={ending.consequence} />
            <h3 className="font-bold">Lịch sử đã diễn ra thế nào</h3>
            <Paragraphs text={ending.explanation} />
            <h3 className="font-bold">Nguồn tư liệu</h3>
            <SourceList sources={ending.sources} />
          </>
        )}
        <DialogActions>
          <Button onClick={() => setEnding(undefined)}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
