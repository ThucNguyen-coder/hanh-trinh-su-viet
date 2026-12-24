import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const kinds = {
  error: { Icon: CircleAlert, style: 'border-danger text-danger', role: 'alert' },
  success: { Icon: CircleCheck, style: 'border-ok text-ok', role: 'status' },
  info: { Icon: Info, style: 'border-river text-river', role: 'status' },
} as const;

/** The icon and wording carry the meaning, so colour is never the only signal (NFR-07). */
export function Notice(props: {
  kind?: keyof typeof kinds;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const { Icon, style, role } = kinds[props.kind ?? 'info'];
  return (
    <div
      role={role}
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-md border-l-4 bg-paper px-4 py-3',
        style,
        props.className,
      )}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <div className="min-w-0 flex-1 text-ink">{props.children}</div>
      {props.action}
    </div>
  );
}
