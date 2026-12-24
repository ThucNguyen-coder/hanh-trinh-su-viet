'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { serverBackend } from './backend';
import { RequireUser, useSession } from '@/components/site/session';

// The game only exists in the browser: it needs WebGL, sound and saved settings.
const Game = dynamic(() => import('./game').then((m) => m.Game), {
  ssr: false,
  loading: () => <p className="p-6">Đang mở game…</p>,
});

function SignedInGame({ chapterId }: { chapterId: number }) {
  const { user } = useSession();
  const router = useRouter();
  const exit = useCallback(() => router.replace('/'), [router]);
  const userId = user!.userId;
  const backend = useMemo(() => serverBackend(chapterId, userId), [chapterId, userId]);
  return <Game backend={backend} email={user!.email} onExit={exit} />;
}

export function PlayPage({ chapterId }: { chapterId: number }) {
  return (
    <RequireUser>
      <SignedInGame chapterId={chapterId} />
    </RequireUser>
  );
}
