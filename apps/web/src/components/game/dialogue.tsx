'use client';

import type { SceneView } from '@su-viet/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

/** One line at a time; only the player moves it on. `onDone` is called exactly once. */
export function Dialogue(props: {
  lines: SceneView['lines'];
  paused: boolean;
  /** Seen in an earlier run: offer to skip (US-13 AC3). */
  canSkip: boolean;
  onDone: () => void;
}) {
  const { lines, paused, onDone } = props;
  const [index, setIndex] = useState(0);
  const position = useRef(0);
  const done = useRef(false);

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onDone();
  }, [onDone]);

  const next = useCallback(() => {
    // A ref, not the state: several clicks can arrive before React draws again.
    if (position.current + 1 >= lines.length) return finish();
    position.current += 1;
    setIndex(position.current);
  }, [lines.length, finish]);

  useEffect(() => {
    if (!lines.length) finish();
  }, [lines.length, finish]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (paused || event.repeat || (event.code !== 'Space' && event.code !== 'Enter')) return;
      // A focused button already reacts to these keys by itself.
      if ((event.target as HTMLElement | null)?.closest?.('button, a, input, textarea')) return;
      event.preventDefault();
      next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, paused]);

  const line = lines[index];
  if (!line) return null;
  return (
    <section
      aria-label="Lời thoại"
      className="mx-auto grid w-full max-w-3xl gap-3 rounded-lg bg-ink/90 p-5 text-white"
    >
      <div aria-live="polite" className="min-h-20 text-lg">
        {line.speaker ? (
          <p className="font-bold text-marigold">{line.speaker}</p>
        ) : (
          <p className="sr-only">Chú thích</p>
        )}
        <p className={line.speaker ? '' : 'italic'}>{line.content}</p>
      </div>
      <div className="flex items-center justify-end gap-3">
        <span className="mr-auto text-sm">
          {index + 1}/{lines.length}
        </span>
        {props.canSkip && (
          <Button variant="ghost" className="text-white hover:bg-white/15" onClick={finish}>
            Bỏ qua
          </Button>
        )}
        <Button variant="primary" onClick={next}>
          Tiếp
        </Button>
      </div>
    </section>
  );
}
