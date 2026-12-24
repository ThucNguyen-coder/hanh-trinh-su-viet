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
  /** Picture beside a line, by speaker name. */
  portraits?: Record<string, string>;
  onDone: () => void;
  /** Called for the first line and every following one. */
  onLine?: (index: number) => void;
}) {
  const { lines, paused, onDone, onLine } = props;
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

  useEffect(() => onLine?.(index), [index, onLine]);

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
  const portrait = line.speaker ? props.portraits?.[line.speaker] : undefined;
  return (
    <section
      aria-label="Lời thoại"
      className="relative mx-auto w-full max-w-4xl rounded-lg border-b-4 border-marigold bg-ink/90 text-white shadow-2xl"
    >
      {portrait && (
        // The figure stands behind the box and looks over its upper edge.
        <img
          key={portrait}
          src={portrait}
          alt=""
          className="enter-portrait pointer-events-none absolute bottom-0 left-2 hidden h-60 w-48 object-cover object-top sm:block"
        />
      )}
      <div className={`grid gap-3 p-5 ${portrait ? 'sm:pl-56' : 'sm:px-8'}`}>
        <div aria-live="polite" className="min-h-24 text-lg">
          {line.speaker ? (
            <p className="text-xl font-bold text-marigold">{line.speaker}</p>
          ) : (
            <p className="sr-only">Chú thích</p>
          )}
          <p key={index} className={`enter-line ${line.speaker ? '' : 'italic'}`}>
            {line.content}
          </p>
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
      </div>
    </section>
  );
}

/** Name of the scene in large letters, for a moment, like the start of a film chapter. */
export function SceneTitle({ title }: { title: string }) {
  const [part, name] = title.includes(' · ') ? title.split(' · ', 2) : [undefined, title];
  return (
    <div
      aria-hidden
      className="scene-title pointer-events-none absolute inset-x-0 top-[22%] text-center text-white"
    >
      {part && <p className="mb-3 text-xl font-semibold text-marigold">{part}</p>}
      <p className="text-4xl font-extrabold md:text-6xl">{name}</p>
    </div>
  );
}
