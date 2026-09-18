import * as React from 'react';
import { cn } from '../../lib/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, ...props }, ref) => {
    return (
      <div className="w-full">
        {label && <label className="block text-sm text-neutral-400 mb-1.5 font-medium">{label}</label>}
        <textarea
          className={cn(
            'flex min-h-[80px] w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white',
            'placeholder:text-neutral-500 resize-none',
            'transition-[color,background-color,border-color,box-shadow] duration-150 ease-out',
            'hover:border-neutral-600',
            'focus:outline-none focus:border-blue-500 focus:bg-neutral-800/60 focus:ring-4 focus:ring-blue-500/20 focus:shadow-[0_0_16px_rgba(37,99,235,0.28)]',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error && 'border-red-600 focus:border-red-500 focus:ring-red-500/20 focus:shadow-[0_0_16px_rgba(220,38,38,0.28)]',
            className
          )}
          ref={ref}
          {...props}
        />
        {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';

export { Textarea };
