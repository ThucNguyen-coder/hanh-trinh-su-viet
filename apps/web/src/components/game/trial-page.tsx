'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { trialBackend } from './backend';
import { LazyGame } from './lazy-game';
import { ExitLabel, MessageScreen } from './screens';
import { Button } from '@/components/ui/button';

/** Invitation shown when the guest answered the trial scene (US-05). */
export function TrialEnd({ onExit }: { onExit: () => void }) {
  return (
    <MessageScreen
      title="Bạn đã chọn đúng"
      actions={
        <>
          <Button asChild variant="primary">
            <Link href="/dang-ky">Đăng ký để chơi tiếp</Link>
          </Button>
          <Button variant="ghost" className="text-white hover:bg-white/15" onClick={onExit}>
            <ExitLabel />
          </Button>
        </>
      }
    >
      <p>
        Phần chơi thử dừng ở đây và không được lưu. Tạo tài khoản miễn phí để chơi trọn chương, lưu
        tiến trình và xem lại những kết cục bạn đã gặp.
      </p>
    </MessageScreen>
  );
}

export function TrialPage() {
  const router = useRouter();
  const exit = useCallback(() => router.replace('/'), [router]);
  const [backend] = useState(trialBackend);
  return <LazyGame backend={backend} onExit={exit} trialEnd={<TrialEnd onExit={exit} />} />;
}
