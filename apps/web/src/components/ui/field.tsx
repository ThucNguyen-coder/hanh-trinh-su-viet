'use client';

import { Slot } from 'radix-ui';
import { useId, type ComponentProps, type ReactElement } from 'react';
import { cn } from '@/lib/utils';

const control =
  'w-full rounded-md border border-silt bg-paper px-3 py-2 text-base text-ink placeholder:text-silt aria-invalid:border-2 aria-invalid:border-danger disabled:bg-mist';

export const Input = ({ className, ...props }: ComponentProps<'input'>) => (
  <input className={cn(control, 'min-h-11', className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => (
  <textarea className={cn(control, 'min-h-24', className)} {...props} />
);
export const Select = ({ className, ...props }: ComponentProps<'select'>) => (
  <select className={cn(control, 'min-h-11', className)} {...props} />
);

/** A label, one control, and the error that belongs to it. */
export function Field(props: {
  label: string;
  error?: string | undefined;
  hint?: string;
  className?: string;
  children: ReactElement;
}) {
  const id = useId();
  const described = props.error ? `${id}-error` : props.hint ? `${id}-hint` : undefined;
  return (
    <div className={cn('grid gap-1', props.className)}>
      <label htmlFor={id} className="font-medium">
        {props.label}
      </label>
      <Slot.Root id={id} aria-invalid={props.error ? true : undefined} aria-describedby={described}>
        {props.children}
      </Slot.Root>
      {props.error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {props.error}
        </p>
      ) : (
        props.hint && (
          <p id={`${id}-hint`} className="text-sm text-ink/75">
            {props.hint}
          </p>
        )
      )}
    </div>
  );
}
