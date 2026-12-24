'use client';

import dynamic from 'next/dynamic';

/** The game only exists in the browser: it needs WebGL, sound and saved settings. */
export const LazyGame = dynamic(() => import('./game').then((m) => m.Game), {
  ssr: false,
  loading: () => <p className="p-6">Đang mở game…</p>,
});
