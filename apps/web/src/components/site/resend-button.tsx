'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';

export function ResendButton({ email }: { email: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');
  const send = async () => {
    setState('busy');
    try {
      await api.post('/auth/resend-verification', { email });
      setState('sent');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="grid gap-3">
      {state === 'sent' && (
        <Notice kind="success">Nếu email này cần xác thực, liên kết mới đã được gửi.</Notice>
      )}
      {state === 'failed' && <Notice kind="error">Chưa gửi được. Bạn thử lại nhé.</Notice>}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={state === 'busy'}
        onClick={() => void send()}
      >
        Gửi lại email xác thực
      </Button>
    </div>
  );
}
