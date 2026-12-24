'use client';

import type { ChapterListItem, ChapterProgress } from '@su-viet/shared';
import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useSession } from './session';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { api, toApiError } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

const STATUS = { none: 'Chưa chơi', playing: 'Đang chơi', completed: 'Hoàn thành' } as const;

export function ChapterList() {
  const { user, failed: sessionFailed, refresh } = useSession();
  const chapters = useLoad(() => api.get<ChapterListItem[]>('/chapters'), []);
  const progress = useLoad<ChapterProgress[] | null>(
    async () => (user ? api.get<ChapterProgress[]>('/me/progress') : null),
    [user?.userId],
  );
  const [lockedTitle, setLockedTitle] = useState<string>();
  const [restarting, setRestarting] = useState<ChapterListItem>();

  if (chapters.error) {
    return (
      <Notice
        kind="error"
        action={
          <Button size="small" onClick={chapters.reload}>
            Thử lại
          </Button>
        }
      >
        Không tải được danh sách chương.
      </Notice>
    );
  }
  if (!chapters.data) return <p>Đang tải danh sách chương…</p>;
  if (!chapters.data.length) return <p>Chưa có chương nào mở. Bạn quay lại sau nhé.</p>;

  // While the status is unknown, say so instead of showing a wrong one (US-08 AC2).
  const statusFailed = Boolean(user && progress.error) || sessionFailed;
  const statusReady = Boolean(user && progress.data) && !statusFailed;
  const statusOf = (id: number) =>
    progress.data?.find((p) => p.chapterId === id)?.status ?? ('none' as const);

  return (
    <div className="grid gap-4">
      {statusFailed && (
        <Notice
          kind="error"
          action={
            <Button
              size="small"
              onClick={() => {
                void refresh();
                progress.reload();
              }}
            >
              Thử lại
            </Button>
          }
        >
          Không tải được tiến trình của bạn.
        </Notice>
      )}
      <ul className="grid gap-4">
        {chapters.data.map((chapter) =>
          chapter.visibility === 'open' ? (
            <li
              key={chapter.chapterId}
              className="grid items-center gap-4 rounded-lg bg-paper p-6 md:grid-cols-[1fr_auto]"
            >
              <div className="grid gap-2">
                <p className="font-medium text-wood">{chapter.era}</p>
                <h3 className="text-2xl font-bold">{chapter.title}</h3>
                <p className="max-w-prose">{chapter.description}</p>
                {statusReady && (
                  <p className="font-semibold" data-testid="chapter-status">
                    {STATUS[statusOf(chapter.chapterId)]}
                  </p>
                )}
              </div>
              <ChapterActions
                chapter={chapter}
                status={statusReady ? statusOf(chapter.chapterId) : undefined}
                onRestart={() => setRestarting(chapter)}
              />
            </li>
          ) : (
            <li key={chapter.chapterId}>
              <button
                type="button"
                onClick={() => setLockedTitle(chapter.title)}
                className="flex w-full items-center gap-4 rounded-lg border-2 border-dashed border-silt px-6 py-4 text-left hover:bg-paper/60"
              >
                <Lock aria-hidden className="size-5 shrink-0 text-wood" />
                <span className="grid flex-1">
                  <span className="text-lg font-bold">{chapter.title}</span>
                  <span>{chapter.era}</span>
                </span>
                <span className="font-semibold">Sắp ra mắt</span>
              </button>
            </li>
          ),
        )}
      </ul>

      <Dialog
        open={lockedTitle !== undefined}
        title="Chương này sắp ra mắt"
        description={`“${lockedTitle ?? ''}” đang được biên soạn nên chưa chơi được.`}
        onClose={() => setLockedTitle(undefined)}
      >
        <DialogActions>
          <Button onClick={() => setLockedTitle(undefined)}>Đã hiểu</Button>
        </DialogActions>
      </Dialog>
      <RestartDialog chapter={restarting} onClose={() => setRestarting(undefined)} />
    </div>
  );
}

function ChapterActions(props: {
  chapter: ChapterListItem;
  status: keyof typeof STATUS | undefined;
  onRestart: () => void;
}) {
  const label =
    props.status === 'playing'
      ? 'Tiếp tục'
      : props.status === 'completed'
        ? 'Xem tổng kết'
        : 'Bắt đầu';
  return (
    <div className="flex flex-wrap gap-3">
      {(props.status === 'playing' || props.status === 'completed') && (
        <Button variant="outline" onClick={props.onRestart}>
          Chơi lại
        </Button>
      )}
      <Button asChild variant="primary">
        <Link href={`/choi/${props.chapter.chapterId}`}>{label}</Link>
      </Button>
    </div>
  );
}

export function RestartDialog(props: {
  chapter: { chapterId: number; title: string } | undefined;
  onClose: () => void;
  /** Called after the reset; by default the game page opens. */
  onRestarted?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { chapter } = props;

  const close = () => {
    setError(undefined);
    props.onClose();
  };
  const restart = async () => {
    if (!chapter) return;
    setBusy(true);
    try {
      await api.post(`/chapters/${chapter.chapterId}/restart`);
      close();
      if (props.onRestarted) props.onRestarted();
      else router.push(`/choi/${chapter.chapterId}`);
    } catch (reason) {
      setError(toApiError(reason).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={chapter !== undefined}
      title="Chơi lại từ đầu?"
      description={`Tiến trình hiện tại của “${chapter?.title ?? ''}” sẽ được đặt lại về cảnh đầu tiên.`}
      onClose={busy ? undefined : close}
    >
      {error && <Notice kind="error">{error}</Notice>}
      <DialogActions>
        <Button variant="outline" onClick={close} disabled={busy}>
          Hủy
        </Button>
        <Button onClick={() => void restart()} disabled={busy}>
          Chơi lại
        </Button>
      </DialogActions>
    </Dialog>
  );
}
