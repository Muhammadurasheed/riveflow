import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[transform,opacity,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-river-500 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
  {
    variants: {
      variant: {
        primary:
          'bg-river-700 text-white dark:text-[#071317] shadow-[var(--shadow-1)] hover:opacity-92',
        secondary:
          'border border-line bg-surface text-ink-950 shadow-[var(--shadow-1)] hover:bg-surface-2',
        ghost: 'text-ink-600 hover:bg-surface-2 hover:text-ink-950',
        danger: 'bg-danger text-white shadow-[var(--shadow-1)] hover:opacity-92',
      },
      size: {
        sm: 'min-h-12 px-4 text-sm',
        md: 'min-h-12 px-6 text-sm',
        lg: 'min-h-13 px-7 text-base',
        icon: 'h-12 w-12 shrink-0 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{children}</span>
      </button>
    );
  },
);

Button.displayName = 'Button';
