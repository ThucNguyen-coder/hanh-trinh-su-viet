'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { serverBackend } from './backend';
import { LazyGame } from './lazy-game';
import { RequireUser, useSession } from '@/components/site/session';

function SignedInGame({ chapterId }: { chapterId: number }) {
  const { user } = useSession();
  const router = useRouter();
  const exit = useCallback(() => router.replace('/'), [router]);
  const userId = user!.userId;
  const backend = useMemo(() => serverBackend(chapterId, userId), [chapterId, userId]);
  return <LazyGame backend={backend} email={user!.email} onExit={exit} />;
}

export function PlayPage({ chapterId }: { chapterId: number }) {
  return (
    <RequireUser>
      <SignedInGame chapterId={chapterId} />
    </RequireUser>
  );
}
