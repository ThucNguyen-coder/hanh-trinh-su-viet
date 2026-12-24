'use client';

import type { AssetRef, Moment } from '@su-viet/shared';
import { GAME_CONFIG } from '@su-viet/shared';
import { useEffect, useRef, useState } from 'react';
import type { AssetStore } from './asset-store';
import type { Quality } from './memory';
import type { World } from './world';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';

declare global {
  interface Window {
    /** Lets the browser tests read what the 3D scene is doing. */
    __svhWorld?: World | undefined;
  }
}

export interface SceneCanvasProps {
  asset: AssetRef;
  store: AssetStore;
  paused: boolean;
  quality: Quality;
  /** What is being said now; people and camera follow it. */
  moment: { at: Moment; speaker: string | null } | undefined;
  onReady: () => void;
  /** The frame rate stayed under the minimum for several seconds. */
  onSlow: () => void;
}

/** The 3D view of one scene: progress while loading, reload button on failure. */
export function SceneCanvas(props: SceneCanvasProps) {
  const { asset, store, paused, quality, moment } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | undefined>(undefined);
  const latest = useRef(props);
  const [progress, setProgress] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [near, setNear] = useState<string | null>(null);

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    let current = true;
    const build = async () => {
      setState('loading');
      setProgress(0);
      setNear(null);
      try {
        const [bundle, { World: WorldClass }] = await Promise.all([
          store.bundle(asset, (part) => current && setProgress(part)),
          import('./world'),
        ]);
        if (!current || !canvas.current) return;
        const created = await WorldClass.create(canvas.current, bundle, {
          quality: latest.current.quality,
          onNear: (label) => current && setNear(label),
        });
        if (!current) return created.dispose();
        const { moment: now } = latest.current;
        if (now) created.setMoment(now.at, now.speaker);
        created.setPaused(latest.current.paused);
        world.current = created;
        window.__svhWorld = created;
        setState('ready');
        latest.current.onReady();
      } catch (error) {
        console.error(error);
        if (current) setState('failed');
      }
    };
    void build();
    return () => {
      current = false;
      world.current?.dispose();
      world.current = undefined;
      window.__svhWorld = undefined;
    };
  }, [asset, store, attempt]);

  useEffect(() => world.current?.setPaused(paused), [paused]);
  useEffect(() => world.current?.setQuality(quality), [quality]);
  const at = moment?.at;
  const speaker = moment?.speaker ?? null;
  useEffect(() => {
    if (at !== undefined) world.current?.setMoment(at, speaker);
  }, [at, speaker]);

  useEffect(() => {
    if (state !== 'ready' || paused) return;
    let slow = 0;
    const timer = setInterval(() => {
      const fps = world.current?.fps ?? 60;
      slow = !document.hidden && fps < GAME_CONFIG.minFps ? slow + 1 : 0;
      if (slow >= GAME_CONFIG.lowFpsSeconds) {
        slow = 0;
        latest.current.onSlow();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [state, paused]);

  const percent = Math.round(progress * 100);
  return (
    <div className="absolute inset-0 bg-ink">
      {/* A new canvas per scene: a used one cannot start a second 3D engine. */}
      <canvas
        key={`${asset.assetId}:${attempt}`}
        ref={canvas}
        aria-label="Cảnh 3D. Dùng phím W, A, S, D để đi, kéo chuột để nhìn quanh."
        className="size-full touch-none outline-none"
        data-state={state}
      />
      {state === 'loading' && (
        <div className="absolute inset-0 grid place-content-center gap-3 bg-ink text-white">
          <label htmlFor="scene-progress" className="text-lg font-semibold">
            Đang dựng cảnh… {percent}%
          </label>
          <progress
            id="scene-progress"
            value={percent}
            max={100}
            className="h-3 w-72 accent-marigold"
          />
        </div>
      )}
      {state === 'failed' && (
        <div className="absolute inset-0 grid place-content-center bg-ink p-6">
          <Notice
            kind="error"
            action={<Button onClick={() => setAttempt((a) => a + 1)}>Tải lại cảnh</Button>}
          >
            Không tải được cảnh 3D. Vị trí chơi của bạn vẫn còn nguyên.
          </Notice>
        </div>
      )}
      {state === 'ready' && near && !paused && (
        <p className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 rounded-md bg-ink/85 px-4 py-2 text-white">
          <kbd className="mr-2 rounded bg-white px-2 font-bold text-ink">E</kbd>
          Quan sát {near}
        </p>
      )}
    </div>
  );
}
