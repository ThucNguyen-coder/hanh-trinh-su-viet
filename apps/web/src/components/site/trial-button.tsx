'use client';

import Link from 'next/link';
import { useSession } from './session';
import { Button } from '@/components/ui/button';

/** For guests only: signed-in players have the real chapters. */
export function TrialButton() {
  const { user } = useSession();
  if (user) return null;
  return (
    <Button
      asChild
      variant="outline"
      className="border-white text-white hover:bg-white hover:text-river"
    >
      <Link href="/choi-thu">Chơi thử không cần tài khoản</Link>
    </Button>
  );
}
