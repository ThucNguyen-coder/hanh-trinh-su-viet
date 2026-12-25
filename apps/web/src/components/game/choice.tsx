'use client';

import type { SceneView } from '@su-viet/shared';
import { useEffect, useRef } from 'react';

/** Clicks in the first moment were meant for the "Tiếp" button that was here before. */
const SETTLE_MS = 400;

export function ChoicePanel(props: {
  point: SceneView['choicePoint'];
  /** The option being sent; nothing else can be picked meanwhile. */
  chosenId: number | undefined;
  onChoose: (optionId: number) => void;
}) {
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  return (
    <section
      aria-label="Điểm chọn"
      className="mx-auto grid max-h-[60vh] w-full max-w-3xl gap-4 overflow-y-auto rounded-lg bg-paper p-5"
    >
      <h2 className="text-xl font-bold">{props.point.question}</h2>
      <ul className="grid gap-3">
        {props.point.options.map((option) => (
          <li key={option.optionId}>
            <button
              type="button"
              disabled={props.chosenId !== undefined}
              onClick={() => {
                if (performance.now() - shownAt.current >= SETTLE_MS) {
                  props.onChoose(option.optionId);
                }
              }}
              className="w-full rounded-md border-2 border-river px-4 py-3 text-left font-medium enabled:hover:bg-mist disabled:opacity-60"
            >
              {option.content}
              {props.chosenId === option.optionId && (
                <span role="status" className="block text-sm font-normal">
                  Đang gửi lựa chọn…
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
