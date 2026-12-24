'use client';

import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Modal box. Without `onClose` it can only be left through its own buttons. */
export function Dialog(props: {
  open: boolean;
  title: string;
  description?: ReactNode;
  onClose?: (() => void) | undefined;
  className?: string;
  children?: ReactNode;
}) {
  const locked = !props.onClose;
  const block = (event: Event) => {
    if (locked) event.preventDefault();
  };
  return (
    <Radix.Root open={props.open} onOpenChange={(open) => !open && props.onClose?.()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 bg-ink/70" />
        <Radix.Content
          onEscapeKeyDown={block}
          onPointerDownOutside={block}
          onInteractOutside={block}
          {...(props.description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 grid max-h-[90vh] w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg bg-paper p-6 text-ink',
            props.className,
          )}
        >
          <Radix.Title className="text-xl font-bold">{props.title}</Radix.Title>
          {props.description && (
            <Radix.Description asChild>
              <div>{props.description}</div>
            </Radix.Description>
          )}
          {props.children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

export const DialogActions = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-end gap-3">{children}</div>
);
