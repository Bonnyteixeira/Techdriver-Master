import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-blue-600/20 text-blue-400 border border-blue-600/30',
        secondary: 'bg-neutral-800 text-neutral-300 border border-neutral-700',
        destructive: 'bg-red-900/30 text-red-400 border border-red-800/40',
        success: 'bg-green-900/30 text-green-400 border border-green-800/40',
        warning: 'bg-yellow-900/30 text-yellow-400 border border-yellow-800/40',
        outline: 'border border-neutral-700 text-neutral-300',
      },
    },
    defaultVariants: { variant: 'default' },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
