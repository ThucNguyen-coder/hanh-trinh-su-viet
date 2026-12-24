import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const styles = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 py-2 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-marigold text-ink hover:bg-[#ffc84d]',
        solid: 'bg-river text-white hover:bg-ink',
        outline: 'border-2 border-river text-river hover:bg-river hover:text-white',
        ghost: 'text-river hover:bg-river/10',
        danger: 'bg-danger text-white hover:bg-[#7f1c13]',
      },
      size: { default: '', small: 'min-h-9 px-3 py-1 text-sm' },
    },
    defaultVariants: { variant: 'solid', size: 'default' },
  },
);

type Props = ComponentProps<'button'> & VariantProps<typeof styles> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, type, ...props }: Props) {
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      className={cn(styles({ variant, size }), className)}
      {...(asChild ? {} : { type: type ?? 'button' })}
      {...props}
    />
  );
}
