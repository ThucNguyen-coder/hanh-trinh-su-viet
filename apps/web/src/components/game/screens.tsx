import type { ChapterIntro, ChapterSummary, EndingView } from '@su-viet/shared';
import { createContext, useContext, type ReactNode } from 'react';
import { Paragraphs, SourceDetails } from './sources';
import { Button } from '@/components/ui/button';

/** Where the exit buttons lead; the editor preview returns somewhere else. */
export const ExitLabelContext = createContext('Về danh sách chương');
export const ExitLabel = () => useContext(ExitLabelContext);

/** Full-page text screens shown around and over the 3D scene. */
export function GamePage({
  children,
  over,
  cover,
}: {
  children: ReactNode;
  over?: boolean;
  /** A picture behind the text. */
  cover?: string | undefined;
}) {
  return (
    <main
      className={`absolute inset-0 z-20 overflow-y-auto bg-cover bg-center text-white ${over ? 'bg-ink/80 backdrop-blur-sm' : 'bg-river'}`}
      // The dark layer keeps the text readable on any picture.
      style={
        cover
          ? {
              backgroundImage: `linear-gradient(rgb(14 44 46 / 0.78), rgb(14 44 46 / 0.9)), url(${cover})`,
            }
          : undefined
      }
    >
      <div className="mx-auto grid min-h-full max-w-2xl content-center gap-5 px-5 py-10">
        {children}
      </div>
    </main>
  );
}

export function LoadingScreen({ progress }: { progress: number }) {
  const percent = Math.round(progress * 100);
  return (
    <GamePage>
      <label htmlFor="chapter-progress" className="text-xl font-semibold">
        Đang tải chương… {percent}%
      </label>
      <progress
        id="chapter-progress"
        value={percent}
        max={100}
        className="h-3 w-full accent-marigold"
      />
    </GamePage>
  );
}

export function IntroScreen(props: {
  chapter: ChapterIntro;
  cover?: string | undefined;
  busy: boolean;
  onStart: () => void;
  onExit: () => void;
}) {
  return (
    <GamePage cover={props.cover}>
      <h1 className="text-4xl font-extrabold">{props.chapter.title}</h1>
      <Paragraphs text={props.chapter.intro ?? ''} />
      {props.chapter.sources.length > 0 && <SourceDetails sources={props.chapter.sources} />}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" disabled={props.busy} onClick={props.onStart}>
          Vào cảnh đầu tiên
        </Button>
        <Button variant="ghost" className="text-white hover:bg-white/15" onClick={props.onExit}>
          <ExitLabel />
        </Button>
      </div>
    </GamePage>
  );
}

export function EndingScreen(props: {
  ending: EndingView;
  onRetry: () => void;
  extra?: ReactNode;
}) {
  const { ending } = props;
  return (
    <GamePage over>
      <h1 className="text-3xl font-extrabold">{ending.title}</h1>
      <section className="grid gap-2">
        <h2 className="text-lg font-bold text-marigold">Hệ quả lựa chọn của bạn</h2>
        <Paragraphs text={ending.consequence} />
      </section>
      <section className="grid gap-2">
        <h2 className="text-lg font-bold text-marigold">Lịch sử đã diễn ra thế nào</h2>
        <Paragraphs text={ending.explanation} />
      </section>
      <SourceDetails sources={ending.sources} />
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={props.onRetry}>
          Thử lại
        </Button>
        {props.extra}
      </div>
    </GamePage>
  );
}

export function SummaryScreen(props: {
  summary: ChapterSummary;
  onRestart: () => void;
  onExit: () => void;
}) {
  const { summary } = props;
  return (
    <GamePage>
      <h1 className="text-3xl font-extrabold">Hoàn thành: {summary.title}</h1>
      <p className="text-lg">
        {summary.wrongCount === 0
          ? 'Bạn không chọn sai lần nào.'
          : `Số lần chọn sai: ${summary.wrongCount}. Số lần thử lại: ${summary.retryCount}.`}
      </p>
      {summary.endings.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lg font-bold text-marigold">Kết cục bạn đã gặp</h2>
          <ul className="list-disc pl-5">
            {summary.endings.map((ending) => (
              <li key={ending.endingId}>
                {ending.title}
                {ending.times > 1 && ` (${ending.times} lần)`}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="grid gap-2">
        <h2 className="text-lg font-bold text-marigold">Diễn biến thật</h2>
        <Paragraphs text={summary.summary} />
      </section>
      <SourceDetails sources={summary.sources} />
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={props.onExit}>
          <ExitLabel />
        </Button>
        <Button
          variant="outline"
          className="border-white text-white hover:bg-white hover:text-river"
          onClick={props.onRestart}
        >
          Chơi lại
        </Button>
      </div>
    </GamePage>
  );
}

export function MessageScreen(props: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <GamePage>
      <h1 className="text-3xl font-extrabold">{props.title}</h1>
      <div className="grid gap-3">{props.children}</div>
      <div className="flex flex-wrap gap-3">{props.actions}</div>
    </GamePage>
  );
}

export function NoWebGLScreen({ onExit }: { onExit: () => void }) {
  return (
    <MessageScreen
      title="Trình duyệt chưa chạy được cảnh 3D"
      actions={
        <Button variant="primary" onClick={onExit}>
          <ExitLabel />
        </Button>
      }
    >
      <p>
        Game cần WebGL để dựng cảnh 3D, nhưng trình duyệt này không hỗ trợ hoặc đang tắt tính năng
        đó. Bạn thử lần lượt:
      </p>
      <ol className="list-decimal pl-5">
        <li>Bật “Tăng tốc phần cứng” (Hardware acceleration) trong cài đặt trình duyệt.</li>
        <li>Cập nhật trình duyệt, hoặc mở bằng Chrome hay Edge bản mới trên máy tính.</li>
        <li>Cập nhật driver card đồ họa rồi khởi động lại máy.</li>
      </ol>
    </MessageScreen>
  );
}
